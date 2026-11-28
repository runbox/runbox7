// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2024 Runbox Solutions AS (runbox.com).
//
// This file is part of Runbox 7.
//
// Runbox 7 is free software: You can redistribute it and/or modify it
// under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Runbox 7 is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
// General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Runbox 7. If not, see <https://www.gnu.org/licenses/>.
// ---------- END RUNBOX LICENSE ----------

/// <reference types="cypress" />

// Audit round 4, finding F1: the mock ENFORCED the advertised quota on
// upload but never charged COPY for it -- copying a 6 MiB tree into a
// nearly full account answered 200 and pushed usage past the quota.
// A copy allocates new bytes, so the whole batch (nested folders
// included) must be charged against the advertised quota BEFORE the
// tree is touched: an over-quota copy answers 413 and changes nothing.
// A move allocates nothing new and must never be quota-blocked.
//
// This spec drives the REST endpoints directly (the defect is a wire
// contract, not UI). All file names share one stamp for the whole spec
// file (a per-attempt stamp would leak: Cypress retries a failed test
// without re-evaluating the spec, so each attempt must be able to
// purge its predecessor's leftovers), and afterEach() purges every
// name this spec uses -- so even a mid-test failure leaves the shared
// mock state exactly as it found it, keeping the next test's and the
// next attempt's free-space guard meaningful.

describe('files e2e: copy batches are charged against the quota atomically', () => {

    const QUOTA = 10485760; // 10 MiB advertised by /rest/v1/files/quota
    const MiB = 1048576;
    const stamp = Date.now();

    // Test 1 names (src copied into tgt; full account; refused -> over):
    const src = '/cq1src' + stamp;           // 2 MiB nested subtree
    const fitName = 'fit' + stamp + '.bin';  // positions the copy boundary
    const tgt = '/cq1tgt' + stamp;
    const over = '/cq1over' + stamp;
    // Test 2 names (batch atomicity):
    const small = '/cq2small' + stamp;       // holds a 1 MiB file
    const big = '/cq2big' + stamp;           // 2 MiB nested (big/sub/n.bin)
    const fillName = 'xfill' + stamp + '.bin';
    const tgt2 = '/cq2tgt' + stamp;
    // Test 3 names (move vs quota):
    const movedName = 'c' + stamp + '.bin';
    const fillerName = 'f' + stamp + '.bin';
    const tgt3 = '/cq3tgt' + stamp;

    const allNames = [src, '/' + fitName, tgt, over,
        small, big, '/' + fillName, tgt2,
        '/' + movedName, '/' + fillerName, tgt3,
        '/' + 'small' + stamp + '.bin'];

    // The mock's delete endpoint 404s the ENTIRE batch when any one path
    // is missing (all-or-nothing semantics, tested by the batch specs),
    // so cleanup must send one path per request -- a multi-name purge
    // that includes a not-yet-created name would silently delete nothing.
    const purgeAll = (paths: string[]) => paths.forEach((p) => cy.request({
        method: 'POST', url: '/rest/v1/files/delete',
        body: { paths: [p] }, failOnStatusCode: false,
    }));

    afterEach(() => {
        // Runs after EVERY test AND after every failed retry attempt:
        // this spec must always leave the shared mock tree clean.
        purgeAll(allNames);
    });

    const usage = () => cy.request('GET', '/rest/v1/files/quota').then((r) => {
        expect(r.body.status).to.equal('success');
        expect(r.body.result.quota).to.equal(QUOTA);
        return r.body.result.used as number;
    });

    // Plain string bodies: a Cypress.Buffer would be JSON-serialized on
    // the wire and silently change the byte count the server sees.
    const put = (dir: string, name: string, size: number) => cy.request({
        method: 'POST',
        url: '/rest/v1/files/upload?path=' + encodeURIComponent(dir) + '&filename=' + name,
        headers: { 'content-type': 'application/octet-stream' },
        body: 'x'.repeat(size),
        failOnStatusCode: false,
    });

    const mkdir = (path: string) => cy.request({
        method: 'POST', url: '/rest/v1/files/mkdir',
        body: { path }, failOnStatusCode: false,
    }).then((r) => {
        expect(r.status, 'mkdir ' + path).to.be.oneOf([200, 409]); // retry-safe
    });

    const copy = (paths: string[], destination: string) => cy.request({
        method: 'POST', url: '/rest/v1/files/copy',
        body: { paths, destination }, failOnStatusCode: false,
    });

    const move = (paths: string[], destination: string) => cy.request({
        method: 'POST', url: '/rest/v1/files/move',
        body: { paths, destination }, failOnStatusCode: false,
    });

    const listing = (path: string) => cy.request(
        'GET', '/rest/v1/files/list?path=' + encodeURIComponent(path),
    ).then((r) => (r.body.result.entries as { name: string; }[]).map((e) => e.name));

    it('refuses copies that exceed the quota and accepts the exact boundary', () => {
        usage().then((u0) => {
            expect(QUOTA - u0, 'spec needs >=4MiB free; earlier specs must clean up')
                .to.be.at.least(4 * MiB + 1024);
        });
        mkdir(src);
        mkdir(src + '/sub');
        mkdir(tgt);
        mkdir(over);
        put(src, 'a.bin', 1 * MiB).then((r) =>
            expect(r.status, 'first subtree file must be accepted').to.equal(200));
        put(src + '/sub', 'deep.bin', 1 * MiB).then((r) => expect(r.status).to.equal(200));
        // A root file sized so that copying src EXACTLY fills the quota:
        usage().then((uBase) =>
            put('/', fitName, QUOTA - uBase - 2 * MiB).then((r) =>
                expect(r.status, 'boundary filler must be accepted').to.equal(200)));
        usage().then((u1) => {
            expect(u1, 'usage sits 2MiB under the quota before the copy')
                .to.equal(QUOTA - 2 * MiB);
            // A fitting RECURSIVE copy -- this very request lands the
            // account exactly full, proving usage+size == quota is ACCEPTED
            // (the same boundary rule the upload endpoint enforces):
            copy([src], tgt).then((rc) =>
                expect(rc.status, 'a fitting recursive copy must succeed').to.equal(200));
            usage().then((u2) => {
                expect(u2, 'a recursive copy charges ALL nested bytes and the ' +
                    'account is exactly full at the boundary').to.equal(QUOTA);
                // Full account: a 1KiB upload is refused (pins that the
                // boundary rule is usage+size>quota for uploads too):
                put('/', 'small' + stamp + '.bin', 1024).then((r) =>
                    expect(r.status, 'no bytes left: even 1KiB upload refused')
                        .to.equal(413));
                // Over-quota COPY must be refused (collision-free fresh
                // destination, so this is 413 -- not 409 -- under test):
                copy([tgt + src], over).then((ro) => {
                    expect(ro.status, 'over-quota copy must be refused').to.equal(413);
                    expect(String(ro.body && ro.body.msg), 'with the quota message')
                        .to.contain('quota');
                });
                listing(over).then((overNames) =>
                    expect(overNames, 'refused copy applied nothing').to.deep.equal([]));
                usage().then((u3) =>
                    expect(u3, 'refused copy changed no bytes').to.equal(QUOTA));
            });
        });
    });

    it('charges multi-item batches as a whole, applied atomically or not at all', () => {
        usage().then((u0) => {
            expect(QUOTA - u0, 'spec needs >=5MiB free; earlier specs must clean up')
                .to.be.at.least(5 * MiB + 1024);
        });
        mkdir(small);
        mkdir(big);
        mkdir(big + '/sub');
        mkdir(tgt2);
        put(small, 's.bin', 1 * MiB).then((r) => expect(r.status).to.equal(200));
        put(big + '/sub', 'n.bin', 2 * MiB).then((r) => expect(r.status).to.equal(200));
        // Shrink the free room to exactly 2 MiB (small+big took 3 MiB):
        usage().then((uBase) =>
            put('/', fillName, QUOTA - uBase - 2 * MiB).then((r) =>
                expect(r.status, 'filler upload must be accepted').to.equal(200)));
        usage().then((u1) => {
            expect(u1, 'filler positions the free room at 2 MiB').to.equal(QUOTA - 2 * MiB);
            // The batch needs 3 MiB total -- refused as a WHOLE:
            copy([small, big], tgt2).then((rb) => {
                expect(rb.status, 'a 3MiB batch into 2MiB of room is refused').to.equal(413);
            });
            listing(tgt2).then((names) =>
                expect(names, 'atomic: neither batch item was copied').to.deep.equal([]));
        });
        usage().then((u1b) => {
            expect(u1b, 'batch refusal charged nothing').to.equal(QUOTA - 2 * MiB);
            // The batch alone was too big; the nested item ALONE fits exactly:
            copy([big], tgt2).then((rf) =>
                expect(rf.status, 'exact fit of the nested item must succeed').to.equal(200));
            listing(tgt2 + big).then((inner) =>
                expect(inner, 'the nested folder was copied whole').to.deep.equal(['sub']));
            usage().then((u2) =>
                expect(u2, 'after the exact-fit copy the account is full').to.equal(QUOTA));
        });
    });

    it('never quota-blocks a move: moving allocates no new bytes', () => {
        usage().then((u0) => {
            expect(QUOTA - u0, 'spec needs >=4MiB free; earlier specs must clean up')
                .to.be.at.least(4 * MiB + 1024);
        });
        mkdir(tgt3);
        put('/', movedName, 1 * MiB).then((r) => expect(r.status).to.equal(200));
        usage().then((uBase) =>
            put('/', fillerName, QUOTA - uBase).then((r) =>
                expect(r.status, 'filler upload must be accepted').to.equal(200)));
        usage().then((u1) => {
            expect(u1, 'the account is now exactly full').to.equal(QUOTA);
            // Moving allocates no new bytes -> never quota-blocked:
            move(['/' + movedName], tgt3).then((rm) => {
                expect(rm.status, 'a move on a FULL account must not be quota-blocked')
                    .to.equal(200);
            });
            usage().then((u2) =>
                expect(u2, 'move changes no usage').to.equal(QUOTA));
            // The SAME bytes duplicated by a copy WOULD be refused:
            copy([tgt3 + '/' + movedName], '/').then((rc) =>
                expect(rc.status, 'but copying on a full account is refused').to.equal(413));
        });
    });
});
