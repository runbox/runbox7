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
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Runbox 7. If not, see <https://www.gnu.org/licenses/>.
// ---------- END RUNBOX LICENSE ----------

/// <reference types="cypress" />

// Audit finding 7 regression: the mock backend used to ADVERTISE a 10 MiB
// quota while ACCEPTING uploads up to 25 MiB, and deletes never freed any
// usage -- so the desk's quota footer could not be trusted. The mock now
// enforces exactly what it advertises; this spec pins the wire contract:
// advertise == enforce == freed on delete.
//
// The scenario fills the account to its last megabyte with individually
// acceptable chunks (every request body stays small), then attempts one
// tiny upload that no longer fits: it must be refused with 413 without
// storing anything, while a chunk that DOES fit must be accepted byte for
// byte and must free exactly those bytes again when deleted.
//
// File names carry a timestamp so the spec is independent of any other
// spec's leftovers; the mock state is shared across the whole e2e run.

describe('files e2e: quota advertised, enforced and freed consistently', () => {

    const QUOTA = 10485760; // 10 MiB, the number /rest/v1/files/quota advertises

    const usage = () => cy.request('GET', '/rest/v1/files/quota').then((r) => {
        expect(r.body.status).to.equal('success');
        expect(r.body.result.quota).to.equal(QUOTA,
            'the advertised quota must be exactly the enforced limit');
        expect(r.body.result.used, 'usage must never exceed the advertised quota')
            .to.be.at.most(QUOTA);
        return r.body.result.used as number;
    });

    // REST upload: raw octet-stream body + filename query param, matching
    // what files-storage.service actually sends. The body is a plain
    // string of exactly `size` characters: a Cypress.Buffer would be
    // JSON-serialized on the wire ({"type":"Buffer","data":[...]}), which
    // would silently change the byte count the server sees.
    const put = (name: string, size: number) => cy.request({
        method: 'POST',
        url: '/rest/v1/files/upload?path=%2F&filename=' + name,
        headers: { 'content-type': 'application/octet-stream' },
        body: 'x'.repeat(size),
        failOnStatusCode: false, // 413 is the EXPECTED answer once full
    });

    const rm = (name: string) => cy.request('POST', '/rest/v1/files/delete',
        { paths: ['/' + name] });

    it('refuses what does not fit the advertised quota and frees the room again on delete', () => {
        const stamp = Date.now();
        const filler = (i: number) => 'fill' + stamp + '_' + i + '.bin';
        const overName = 'toobig' + stamp + '.bin';
        const chunkName = 'chunk' + stamp + '.bin';

        const fill = (i: number): Cypress.Chainable<number> =>
            usage().then((used) => {
                const room = QUOTA - used;
                if (room <= 1048576) {
                    return cy.wrap(used);
                }
                const size = Math.min(2097152, room - 1048576);
                return put(filler(i), size).then((rf) => {
                    expect(rf.status, 'each filling chunk must be accepted').to.equal(200);
                    return fill(i + 1);
                });
            });

        fill(0).then((used) => {
            const room = QUOTA - used;
            expect(room, 'account must sit in the last megabyte').to.be.at.most(1048576);
            expect(room, 'room must remain for the in-quota chunk').to.be.at.least(102400);

            put(overName, room + 1024).then((r) => {
                expect(r.status, 'one KiB over the remaining quota must be refused')
                    .to.equal(413);
                expect(r.body.status).to.equal('error');
                expect(r.body.msg).to.match(/quota|disk space/i);

                // The refused upload must not have stored anything.
                return usage().then((usedSame) => {
                    expect(usedSame, 'refused upload stores nothing').to.equal(used);

                    // A chunk that DOES fit must be accepted byte for byte.
                    return put(chunkName, room - 1024).then((r2) => {
                        expect(r2.status, 'in-quota upload must succeed').to.equal(200);
                        return usage().then((used3) => {
                            expect(used3, 'usage grew by exactly the stored bytes')
                                .to.equal(used + room - 1024);

                            // Deleting the file must give the bytes back.
                            return rm(chunkName).then(() => usage().then((used4) => {
                                    expect(used4, 'delete freed exactly the stored bytes')
                                        .to.equal(used);
                                }));
                        });
                    });
                });
            });
        });
    });
});
