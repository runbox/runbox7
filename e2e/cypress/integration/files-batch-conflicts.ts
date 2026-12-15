/// <reference types="cypress" />

// Batch-operation integrity + HTTP Range checks against the Files mock
// backend (issue #1359 audit follow-up). These drive the REST endpoints
// directly through the dev-server proxy so the backend's own guarantees are
// observable: a rejected batch must not touch the tree (no silent overwrites),
// and /view must honour Range so bounded previews never download whole files.
describe('files batch conflict handling', () => {
    const api = '/rest/v1/files';
    const post = (action: string, body: object) =>
        cy.request({ method: 'POST', url: `${api}/${action}`, body, failOnStatusCode: false });
    const get = (action: string, query: string) =>
        cy.request({ method: 'GET', url: `${api}/${action}?${query}`, failOnStatusCode: false });

    beforeEach(() => {
        // Two same-named files in different folders, so a batch move of both
        // into one folder is a genuine name collision.
        post('copy', { paths: ['/Documents/notes.txt'], destination: '/Photos' })
            .its('status').should('eq', 200);
        post('copy', { paths: ['/Documents/notes.txt'], destination: '/empty' })
            .its('status').should('eq', 200);
    });

    afterEach(() => {
        post('delete', { paths: ['/Photos/notes.txt', '/empty/notes.txt'] });
    });

    it('refuses a batch that would move a folder onto its own descendant', () => {
        post('move', { paths: ['/Documents', '/Documents/notes.txt'], destination: '/' })
            .then((res) => {
                expect(res.status).to.eq(400);
                expect(res.body.msg).to.contain('subfolders');
            });
        // Nothing may have changed.
        get('list', 'path=/Documents').then((res) => {
            const names = res.body.result.entries.map((e: any) => e.name);
            expect(names).to.include.members(['notes.txt', 'todo.md', 'report.pdf']);
        });
        get('list', 'path=/').then((res) => {
            const names = res.body.result.entries.map((e: any) => e.name);
            expect(names).to.not.include('notes.txt');
            expect(names).to.include('Documents');
        });
    });

    it('refuses two batch entries colliding on the same destination name', () => {
        post('move', { paths: ['/Photos/notes.txt', '/empty/notes.txt'], destination: '/' })
            .then((res) => {
                expect(res.status).to.eq(409);
            });
        // Atomic: neither entry moved, no overwrite happened.
        get('list', 'path=/').then((res) => {
            const names = res.body.result.entries.map((e: any) => e.name);
            expect(names).to.not.include('notes.txt');
        });
        get('list', 'path=/Photos').then((res) => {
            expect(res.body.result.entries.map((e: any) => e.name)).to.include('notes.txt');
        });
        get('list', 'path=/empty').then((res) => {
            expect(res.body.result.entries.map((e: any) => e.name)).to.include('notes.txt');
        });
    });

    it('serves a byte slice of a file when Range is requested', () => {
        cy.request({
            method: 'GET', url: `${api}/view`,
            qs: { path: '/Documents/notes.txt' },
            headers: { Range: 'bytes=0-4' },
        }).then((res) => {
            expect(res.status).to.eq(206);
            expect(res.headers['content-range']).to.contain('bytes 0-4/');
            expect(String(res.body)).to.have.length(5);
        });
    });
});
