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

// Audit round 5, cycle 1: the mock's name validation accepted control
// characters, and a stored name containing CR/LF makes the download
// endpoint hand a CR into an HTTP header. Node rejects that value
// (ERR_INVALID_CHAR) from inside the request handler -- with no
// uncaughtException handler this takes down the ENTIRE mock server,
// i.e. every concurrent e2e spec. Names must therefore be refused at
// WRITE time (upload/mkdir/rename), and the download header must be
// built defensively so no stored name can ever break the response.
//
// The spec drives the REST wire contract directly (the defect is a
// contract/robustness issue, not UI). It never downloads a file whose
// name contains control characters -- before the fix that would crash
// the server mid-suite -- it only asserts the write attempts are
// refused. Quote characters stay legal in names (filesystems allow
// them); only the header representation is neutralized.
//
// A single per-spec-file stamp names everything (failed Cypress
// retries must be able to purge their leftovers), and each test
// deletes exactly what it created -- the mock's delete 404s the whole
// batch when one path is missing, so cleanup is one path per request.

describe('files e2e: stored names must never break response headers', () => {

    const stamp = Date.now();

    const newlineName = 'evil\nname' + stamp + '.txt';
    const crName = 'evil\rname' + stamp + '.txt';
    const delName = 'evil\x7f' + stamp;
    const quoteBase = 'quo"te\\' + stamp;
    const unicodeBase = '\u2713 \u00fcn\u00efc\u00f8d\u00e9-' + stamp;

    const put = (dir: string, name: string) => cy.request({
        method: 'POST',
        url: '/rest/v1/files/upload?path=' + encodeURIComponent(dir)
            + '&filename=' + encodeURIComponent(name),
        headers: { 'content-type': 'application/octet-stream' },
        body: 'zz', // tiny: quota is shared across the whole suite
        failOnStatusCode: false,
    });

    const mkdir = (path: string) => cy.request({
        method: 'POST', url: '/rest/v1/files/mkdir',
        body: { path }, failOnStatusCode: false,
    });

    const rename = (path: string, newName: string) => cy.request({
        method: 'POST', url: '/rest/v1/files/rename',
        body: { path, newName }, failOnStatusCode: false,
    });

    const del = (path: string) => cy.request({
        method: 'POST', url: '/rest/v1/files/delete',
        body: { paths: [path] }, failOnStatusCode: false,
    });

    afterEach(() => {
        // One path per request: partial purges must not 404-block the rest.
        del('/' + newlineName);
        del('/' + crName);
        del('/' + delName);
        del('/' + quoteBase + '.txt');
        del('/' + unicodeBase + '.txt');
        del('/' + 'renameme' + stamp + '.txt');
    });

    it('refuses uploads whose name contains control characters', () => {
        put('/', newlineName).then((r) => {
            expect(r.status, 'newline name').to.equal(400);
        });
        put('/', crName).then((r) => {
            expect(r.status, 'carriage-return name').to.equal(400);
        });
        // And refuses to store it: the tree must not gain the name.
        cy.request('GET', '/rest/v1/files/list?path=%2F').then((r) => {
            const names = (r.body.result.entries as { name: string; }[]).map((e) => e.name);
            expect(names).not.to.include(newlineName);
            expect(names).not.to.include(crName);
        });
    });

    it('refuses mkdir and rename names containing control characters', () => {
        mkdir('/' + delName).then((r) => {
            expect(r.status, 'mkdir DEL name').to.equal(400);
        });
        put('/', 'renameme' + stamp + '.txt').then((r) => {
            expect(r.status, 'setup upload').to.equal(200);
        });
        rename('/renameme' + stamp + '.txt', crName).then((r) => {
            expect(r.status, 'rename to CR name').to.equal(400);
        });
        // The rename was refused: the original is still there and served.
        cy.request('GET', '/rest/v1/files/list?path=%2F').then((r) => {
            const names = (r.body.result.entries as { name: string; }[]).map((e) => e.name);
            expect(names).to.include('renameme' + stamp + '.txt');
        });
    });

    it('serves downloads of quote-bearing names with a well-formed header', () => {
        put('/', quoteBase + '.txt').then((r) => {
            expect(r.status, 'quote/backslash name is legal').to.equal(200);
        });
        // The header must be a valid quoted-string: the " and \ are
        // neutralized in the header even though the stored name keeps them,
        // and the exact name still travels RFC 6266 style via filename*.
        cy.request('GET', '/rest/v1/files/download?path=' + encodeURIComponent('/' + quoteBase + '.txt'))
            .then((r) => {
                expect(r.status).to.equal(200);
                const cd = r.headers['content-disposition'];
                expect(cd).to.be.a('string');
                expect(cd).to.match(/^attachment; filename="[^"\r\n]*"(; filename\*=UTF-8''\S*)?$/);
                // Stripping the " and \ from quo"te\<stamp> leaves quote<stamp>
                expect(cd).to.contain('filename="quote' + stamp + '.txt"');
                expect(cd).to.contain("filename*=UTF-8''" + encodeURIComponent(quoteBase + '.txt'));
            });
    });

    it('serves unicode names without crashing the server', () => {
        // A non-latin1 character in a raw header value is invalid at the
        // HTTP level: the UNFIXED mock dies here (ERR_INVALID_CHAR with no
        // uncaughtException handler), taking down every other spec. The
        // fixed server must answer 200 with an ASCII-safe fallback plus the
        // percent-encoded RFC 6266 filename*.
        put('/', unicodeBase + '.txt').then((r) => {
            expect(r.status).to.equal(200);
        });
        cy.request('GET', '/rest/v1/files/download?path=' + encodeURIComponent('/' + unicodeBase + '.txt'))
            .then((r) => {
                expect(r.status).to.equal(200);
                const cd = r.headers['content-disposition'];
                expect(cd).to.contain("filename*=UTF-8''" + encodeURIComponent(unicodeBase + '.txt'));
            });
    });
});
