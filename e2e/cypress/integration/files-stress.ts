/// <reference types="cypress" />

// Cycle-2 adversarial suite for the Files desk: large collections, deep
// pagination, tree listing past one backend page, broken/erroring wire
// responses and a seeded random UI walk. SEED is logged so any failure
// reproduces exactly.
//
// Deliberately NOT covered here (documented limitation): the mock uploads
// finish within milliseconds, so a >4-file upload batch can never be observed
// mid-flight through the real network path; the parallel pool and the
// cancel-frees-a-slot rule are pinned in the unit stress suite instead.

const SEED = 0xc1c2;

// mulberry32: tiny deterministic PRNG, identical walks on every run.
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const stamp = 'stress-' + Date.now().toString(36);
const api = '/rest/v1/files';
const post = (action: string, body: object) =>
    cy.request({ method: 'POST', url: `${api}/${action}`, body, failOnStatusCode: false });
// Uploads must split folder and filename exactly like the real client does
// (path=<target folder>); a full path in `path` means "that folder", not the
// new file. Status is asserted so a broken seed fails loudly, never silently.
const uploadString = (path: string) => {
    const folder = path.slice(0, path.lastIndexOf('/')) || '/';
    const name = path.slice(path.lastIndexOf('/') + 1);
    return cy.request({
        method: 'POST',
        url: `${api}/upload?path=${encodeURIComponent(folder)}&filename=${encodeURIComponent(name)}`,
        body: 'payload',
    }).its('status').should('eq', 200);
};

// Chain N API calls sequentially; a 600-request chain must not race.
const chainAll = (ops: (() => Cypress.Chainable)[]) =>
    ops.reduce((chain, op) => chain.then(op), cy.wrap(null, { log: false }));

const gotoFiles = () => {
    cy.visit('/files');
    cy.get('files-desk', { timeout: 20000 });
    cy.get('body').then(($body) => {
        if ($body.find('confirm-dialog').length) {
            cy.closeWelcomeDialog();
        }
    });
};

const rowName = (name: string) => cy.get('#filesTable .fileName').contains(name).closest('tr');

const menuAction = (name: string, action: string) => {
    rowName(name).find('.rowMenuButton').click();
    cy.get('button[data-action="' + action + '"]').click();
};

describe('files stress (seed 0x' + SEED.toString(16) + ')', () => {
    const root = '/' + stamp;
    const big = root + '/big';       // 350 files: multi-page desk listing
    const wide = root + '/wide';     // 300 subfolders: tree past page one

    before(function () {
        // 650 sequential seeding requests: raise this hook over the default
        // 60s exec timeout.
        this.timeout(180000);
        console.log('files-stress seed 0x' + SEED.toString(16));
        post('delete', { paths: [root] }); // leftovers of an earlier run
        post('mkdir', { path: root }).its('status').should('eq', 200);
        post('mkdir', { path: big }).its('status').should('eq', 200);
        post('mkdir', { path: wide }).its('status').should('eq', 200);
        const bigFiles = [];
        for (let i = 0; i < 350; i++) {
            bigFiles.push(big + '/f' + String(i).padStart(3, '0') + '.txt');
        }
        const subDirs = [];
        for (let i = 0; i < 300; i++) {
            subDirs.push(wide + '/s' + String(i).padStart(3, '0'));
        }
        // The hook must RETURN the chain or Cypress would let the tests race
        // the seeding requests instead of waiting for them.
        return chainAll([
            ...bigFiles.map((p) => () => uploadString(p)),
            ...subDirs.map((p) => () =>
                post('mkdir', { path: p }).its('status').should('eq', 200)),
            () => uploadString(root + '/marker.txt'),
        ]);
    });

    after(() => {
        post('delete', { paths: [root] });
    });

    it('paginates a 350-entry folder with no lost or duplicated rows', function () {
        this.timeout(120000); // 14 page sweep plus selection round trip
        const names: string[] = []; // per-attempt: retries must not double-count
        gotoFiles();
        rowName(stamp).click();
        rowName('big').click();
        cy.get('#filesPaginator').should('contain', '350');
        for (let page = 0; page < 14; page++) {
            cy.get('#filesTable .fileName').each(($el) => names.push($el.text()));
            if (page < 13) {
                cy.get('#filesPaginator button[aria-label="Next page"]').click();
            }
        }
        cy.wrap(null).then(() => {
            expect(names.length).to.eq(350);
            expect(new Set(names).size).to.eq(350);
            expect(names).to.include.members(['f000.txt', 'f174.txt', 'f349.txt']);
        });
        // Walk back to page 1 (the sweep left us on the last page) before the
        // selection round trip.
        for (let page = 0; page < 13; page++) {
            cy.get('#filesPaginator button[aria-label="Previous page"]').click();
        }
        // Material's default range separator is an EN DASH, not a hyphen.
        cy.get('#filesPaginator').invoke('text')
            .should('match', /1\s*[\u2013-]\s*25 of 350/);
        // Selection must survive walking pages away and back (the desk keeps
        // selections for entries that are not on the current page).
        rowName('f005.txt').find('mat-checkbox').click();
        cy.get('#selectionBar').should('contain', '1 selected');
        cy.get('#filesPaginator button[aria-label="Next page"]').click();
        cy.get('#filesPaginator button[aria-label="Next page"]').click();
        cy.get('#filesPaginator button[aria-label="Previous page"]').click();
        cy.get('#filesPaginator button[aria-label="Previous page"]').click();
        rowName('f005.txt').find('mat-checkbox').should('have.class', 'mat-checkbox-checked');
        cy.get('#selectionBar').should('contain', '1 selected');
        cy.get('#selectionClearButton').click();
    });

    it('expands a tree node whose children span more than one backend page', () => {
        gotoFiles();
        rowName(stamp).click();
        menuAction('marker.txt', 'move');
        cy.get('mat-dialog-container folder-tree').should('exist');
        // The desk's sidebar also renders a folder-tree: scope every toggle
        // click to the dialog's tree or cy.click() hits two elements.
        cy.get('mat-dialog-container folder-tree button[aria-label="Toggle folder ' + stamp + '"]').click();
        cy.get('mat-dialog-container folder-tree .treeFolder').should('contain', 'wide');
        cy.get('mat-dialog-container folder-tree .treeFolder').contains('wide')
            .closest('mat-tree-node')
            .find('button[aria-label="Toggle folder wide"]')
            .click();
        // 300 children > the 200-per-page listAll window: s299 only shows if
        // the tree asked for (and appended) the second page.
        cy.get('mat-dialog-container folder-tree .treeFolder').should('contain', 's299');
        cy.get('mat-dialog-container folder-tree .treeFolder').then(($buttons) => {
            const seen = $buttons.toArray()
                .map((b) => b.textContent.trim())
                .filter((t) => /^s\d{3}$/.test(t));
            expect(seen.length).to.eq(300);
            expect(new Set(seen).size).to.eq(300);
        });
        cy.get('#moveCancelButton').click();
    });

    it('shows a real error state for a 200 whose body breaks the contract, and recovers', () => {
        gotoFiles();
        // Object matcher (method + pathname) exactly like the repo's working
        // specs do it; cy.wait pins that the response really was intercepted.
        cy.intercept(
            { method: 'GET', pathname: '/rest/v1/files/list' },
            { statusCode: 200, body: { status: 'success' } },
        ).as('badList');
        rowName('Documents').click();
        cy.wait('@badList');
        cy.get('#filesErrorState').should('contain', 'Unexpected response from storage server');
        cy.get('#retryButton').should('exist');
        // A later intercept wins, so retry now travels the healthy path.
        cy.intercept({ method: 'GET', pathname: '/rest/v1/files/list' }, (req) => req.continue());
        cy.get('#retryButton').click();
        cy.get('#filesTable').should('contain', 'notes.txt');
    });

    it('shows a network error when the listing request dies, and recovers on retry', () => {
        gotoFiles();
        cy.intercept(
            { method: 'GET', pathname: '/rest/v1/files/list' },
            { forceNetworkError: true },
        ).as('deadList');
        rowName('Photos').click();
        cy.wait('@deadList');
        cy.get('#filesErrorState').should('contain', 'Network error');
        cy.intercept({ method: 'GET', pathname: '/rest/v1/files/list' }, (req) => req.continue());
        cy.get('#retryButton').click();
        cy.get('#filesTable').should('contain', '.jpg');
    });

    it('settles on the last target when navigation is fired rapidly with no waits', () => {
        gotoFiles();
        // Back-to-back navigations with no render or settle waits in between:
        // older listings may be cancelled mid-flight, but the desk must end
        // on the LAST target. Every click targets a control present at that
        // moment (folder rows before navigating, breadcrumbs afterwards).
        rowName('Documents').click();
        cy.get('#crumbRoot').click();
        rowName('Photos').click();
        cy.get('#crumbRoot').click();
        rowName(stamp).click();
        rowName('big').click();
        cy.get('#breadcrumbs button').contains(stamp).click();
        cy.get('#filesTable').should('contain', 'marker.txt');
        cy.get('#filesTable').should('not.contain', 'f000.txt');
        cy.get('#filesErrorState').should('not.exist');
    });

    it('survives a seeded random walk of navigation, paging, selection and search', function () {
        this.timeout(120000); // 30 walked actions need more than the default
        const rand = mulberry32(SEED ^ 0x1234);
        const picks = [];
        for (let i = 0; i < 30; i++) {
            picks.push(Math.floor(rand() * 8));
        }
        console.log('files-stress walk picks: ' + picks.join(','));
        gotoFiles();
        let expected = '/';
        picks.forEach((pick) => {
            if (pick === 0) {
                cy.get('#crumbRoot').click();
                expected = '/';
            } else if (pick === 1 && expected === '/') {
                rowName('Documents').click();
                expected = '/Documents';
            } else if (pick === 2 && expected === '/') {
                rowName(stamp).click();
                expected = root;
            } else if (pick === 3 && expected === root) {
                rowName('big').click();
                expected = big;
            } else if (pick === 4) {
                // next/prev only when the buttons are actually enabled
                cy.get('body').then(($b) => {
                    const next = $b.find('#filesPaginator button[aria-label="Next page"]:not([disabled])');
                    if (next.length) {
                        cy.wrap(next[0]).click();
                    }
                });
            } else if (pick === 5) {
                cy.get('body').then(($b) => {
                    const prev = $b.find('#filesPaginator button[aria-label="Previous page"]:not([disabled])');
                    if (prev.length) {
                        cy.wrap(prev[0]).click();
                    }
                });
            } else if (pick === 6) {
                // toggle whatever row is visible right now (first row)
                cy.get('body').then(($b) => {
                    if ($b.find('#filesTable mat-checkbox').length) {
                        cy.get('#filesTable mat-checkbox').first().click();
                    }
                });
            } else {
                cy.get('#filesSearch').type('no');
                cy.get('#filesSearchClear').click();
            }
        });
        // Whatever order these landed in, the desk must be consistent: no
        // error state, and the table still shows the expected folder.
        cy.get('#filesErrorState').should('not.exist');
        if (expected === '/Documents') {
            cy.get('#filesTable').should('contain', 'notes.txt');
        } else if (expected === root) {
            cy.get('#filesTable').should('contain', 'marker.txt');
        } else if (expected === big) {
            cy.get('#filesPaginator').should('contain', '350');
            cy.get('#filesTable .fileName').should('exist');
        } else {
            cy.get('#filesTable').should('contain', 'welcome.txt');
        }
    });
});
