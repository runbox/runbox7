/// <reference types="cypress" />

// End-to-end tests for the native Files app (issue #1359).
// The mockserver serves the /rest/v1/files/* contract with a stateful
// in-memory tree, seeded with Documents/, Photos/, empty/, many/ (60 files),
// welcome.txt and a few files inside Documents/.
// The mock keeps its state between tests, so every name this spec uploads is
// cleaned up first (the mock answers 409 on duplicates, like a real backend).
// Folder names use a per-run unique suffix instead, since folders are cheap.

const uid = Date.now().toString(36);

// every file this spec creates (path = breadcrumb clicks from root),
// removed up-front so the spec survives re-runs against a warm mock
const ownedFiles: Array<[string[], string]> = [
    [[], 'upload-alpha.txt'],
    [[], 'upload-beta.txt'],
    [[], 'upload-gamma.txt'],
    [[], 'move-src.txt'],
    // leftovers of a previous successful move/copy run
    [['Documents'], 'move-src.txt'],
    [['Photos'], 'move-src.txt'],
];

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

const uploadFixtures = (paths: string[]) => {
    cy.get('#filesUploadInput').selectFile(
        paths.map((p) => 'e2e/cypress/fixtures/files/' + p),
        { force: true });
};

const deleteIfPresent = (entries: Array<[string[], string]>) => {
    entries.forEach(([nav, name]) => {
        gotoFiles();
        nav.forEach((segment) => rowName(segment).click());
        cy.get('#filesTable .fileName').then(($names) => {
            if ($names.filter(':contains("' + name + '")').length) {
                menuAction(name, 'delete');
                cy.get('mat-dialog-container button mat-icon[svgIcon="check"]').click();
                cy.get('#filesTable').should('not.contain', name);
            }
        });
    });
};

describe('Files app', () => {
    before(() => {
        localStorage.setItem('221:localSearchPromptDisplayed', JSON.stringify('true'));
        deleteIfPresent(ownedFiles);
    });

    after(() => {
        // remove this run's renamed folder (its name is unique per run)
        deleteIfPresent([[[], 'e2e-renamed-' + uid], [[], 'e2e folder ' + uid]]);
    });

    beforeEach(() => {
        localStorage.setItem('221:localSearchPromptDisplayed', JSON.stringify('true'));
    });

    it('lists the seeded root folder with quota information', () => {
        gotoFiles();
        cy.get('#filesTable').should('contain', 'Documents');
        cy.get('#filesTable').should('contain', 'Photos');
        cy.get('#filesTable').should('contain', 'welcome.txt');
        cy.get('#quotaFooter').should('contain', 'used');
    });

    it('navigates into folders and back through the breadcrumbs', () => {
        gotoFiles();
        rowName('Documents').click();
        cy.get('#breadcrumbs').should('contain', 'Documents');
        cy.get('#filesTable').should('contain', 'notes.txt');
        cy.get('#crumbRoot').click();
        cy.get('#filesTable').should('contain', 'welcome.txt');
    });

    it('creates a folder, then renames it through the row menu', () => {
        gotoFiles();
        const folder = 'e2e folder ' + uid;
        // the renamed name must not contain the original name as a substring,
        // so the post-rename not.contain assertion below is meaningful
        const renamed = 'e2e-renamed-' + uid;
        cy.get('#newFolderButton').click();
        cy.get('mat-dialog-container input').type(folder);
        cy.get('mat-dialog-container #doneButton').click();
        cy.get('#filesTable').should('contain', folder);

        menuAction(folder, 'rename');
        cy.get('mat-dialog-container input').clear().type(renamed);
        cy.get('mat-dialog-container #doneButton').click();
        cy.get('#filesTable').should('contain', renamed);
        cy.get('#filesTable').should('not.contain', folder);
    });

    it('uploads multiple files with the file input and shows them afterwards', () => {
        gotoFiles();
        uploadFixtures(['upload-alpha.txt', 'upload-beta.txt']);
        cy.get('#uploadQueue').should('exist');
        cy.get('#filesTable').should('contain', 'upload-alpha.txt');
        cy.get('#filesTable').should('contain', 'upload-beta.txt');
    });

    it('uploads via drag and drop onto the files desk', () => {
        gotoFiles();
        cy.fixture('files/upload-gamma.txt').then((contents) => {
            cy.get('#filesDesk').then(($el) => {
                cy.window().then((win) => {
                    const file = new win.File([contents], 'upload-gamma.txt', { type: 'text/plain' });
                    const dataTransfer = new win.DataTransfer();
                    dataTransfer.items.add(file);
                    const dropEvent = new win.DragEvent('drop', {
                        bubbles: true,
                        cancelable: true,
                        dataTransfer: dataTransfer,
                    });
                    $el[0].dispatchEvent(dropEvent);
                });
            });
        });
        cy.get('#filesTable').should('contain', 'upload-gamma.txt');
    });

    it('deletes a file: cancel keeps it, confirm removes it', () => {
        gotoFiles();
        menuAction('upload-beta.txt', 'delete');
        cy.get('mat-dialog-container button mat-icon[svgIcon="cancel"]').click();
        cy.get('#filesTable').should('contain', 'upload-beta.txt');

        menuAction('upload-beta.txt', 'delete');
        cy.get('mat-dialog-container button mat-icon[svgIcon="check"]').click();
        cy.get('#filesTable').should('not.contain', 'upload-beta.txt');
    });

    it('searches within the current folder and clears again', () => {
        gotoFiles();
        rowName('Documents').click();
        cy.get('#filesSearch').type('todo');
        cy.get('#filesTable .fileName').should('have.length', 1);
        cy.get('#filesTable').should('contain', 'todo.md');
        cy.get('#filesSearchClear').click();
        cy.get('#filesTable').should('contain', 'notes.txt');
    });

    it('sorts by size with folders listed first', () => {
        gotoFiles();
        rowName('Documents').click();
        // mock seed sizes: todo.md 27 B < report.pdf 35 B < notes.txt 48 B,
        // while alphabetical order would be notes, report, todo — so the
        // expected order below can only come from the size sort.
        // Folder rows stay on top regardless of sort direction.
        cy.get('th[mat-sort-header]').contains('Size').click();
        cy.get('#filesTable .fileName').eq(0).should('contain', 'todo.md');
        cy.get('#filesTable .fileName').eq(1).should('contain', 'report.pdf');
        cy.get('#filesTable .fileName').eq(2).should('contain', 'notes.txt');
        cy.get('th[mat-sort-header]').contains('Size').click();
        cy.get('#filesTable .fileName').eq(0).should('contain', 'notes.txt');
    });

    it('paginates through folders with more than one page of entries', () => {
        gotoFiles();
        rowName('many').click();
        // MatPaginator's range label uses a locale-dependent dash; assert the
        // stable part of the label
        cy.get('#filesPaginator').should('contain', '25 of 60');
        cy.get('#filesPaginator button[aria-label="Next page"]').click();
        cy.get('#filesPaginator').should('contain', '50 of 60');
        cy.get('#filesTable .fileName').should('contain', 'file26.txt');
    });

    it('previews text files as plain text', () => {
        gotoFiles();
        rowName('Documents').click();
        rowName('notes.txt').click();
        cy.get('mat-dialog-container pre.previewText').should('contain', 'Hello from the Runbox mock server');
        cy.get('#previewCloseButton').click();
        cy.get('mat-dialog-container').should('not.exist');
    });

    it('downloads a file through the row menu', () => {
        gotoFiles();
        cy.intercept('/rest/v1/files/download*').as('download');
        menuAction('welcome.txt', 'download');
        cy.wait('@download').its('response.statusCode').should('eq', 200);
    });

    it('moves and copies files between folders', () => {
        // self-cleaning at the start of the test itself: Cypress retries this
        // test after a partial attempt WITHOUT re-running before(), so a move
        // that already landed would make the retry 409. Clear every copy first.
        deleteIfPresent([
            [[], 'move-src.txt'],
            [['Documents'], 'move-src.txt'],
            [['Photos'], 'move-src.txt'],
        ]);
        gotoFiles();
        uploadFixtures(['move-src.txt']);

        menuAction('move-src.txt', 'move');
        cy.get('mat-dialog-container folder-tree button').contains('Documents').click();
        cy.get('mat-dialog-container #moveDestinationLabel').should('contain.text', '/Documents');
        cy.get('mat-dialog-container #moveConfirmButton').click();
        // the view stays at root, which no longer holds the file
        cy.get('#filesTable').should('not.contain', 'move-src.txt');

        rowName('Documents').click();
        cy.get('#filesTable').should('contain', 'move-src.txt');

        menuAction('move-src.txt', 'copy');
        cy.get('mat-dialog-container folder-tree button').contains('Photos').click();
        cy.get('mat-dialog-container #moveDestinationLabel').should('contain.text', '/Photos');
        cy.get('mat-dialog-container #moveConfirmButton').click();

        cy.get('#crumbRoot').click();
        rowName('Photos').click();
        cy.get('#filesTable').should('contain', 'move-src.txt');

        // the moved original is still in Documents (the copy did not touch it)
        cy.get('#crumbRoot').click();
        rowName('Documents').click();
        cy.get('#filesTable').should('contain', 'move-src.txt');
    });

    it('shows the empty state for folders without contents', () => {
        gotoFiles();
        rowName('empty').click();
        cy.get('#filesEmptyState').should('be.visible');
    });

    it('cancels an in-progress upload from the upload queue', () => {
        gotoFiles();
        // Keep the upload in flight long enough to press Cancel
        cy.intercept('/rest/v1/files/upload*', async () => {
            await new Promise((resolve) => setTimeout(resolve, 2500));
        });
        cy.get('#filesUploadInput').selectFile('e2e/cypress/fixtures/files/upload-cancelled.txt',
            { force: true });
        cy.get('#uploadQueue .cancelUploadButton').click();
        cy.get('#filesTable').should('not.contain', 'upload-cancelled.txt');
    });

    it('works on mobile viewports with the folder tree in a drawer', () => {
        cy.viewport(390, 844);
        gotoFiles();
        cy.get('#filesMenuToggle').should('be.visible').click();
        cy.get('#sideMenu').should('be.visible');
        cy.get('#sideMenu folder-tree button').contains('Photos').click();
        cy.get('#breadcrumbs').should('contain', 'Photos');
        // metadata columns are hidden on phones
        cy.get('#filesTable th').contains('Size').should('not.be.visible');
        cy.get('#filesSearch').should('be.visible');
    });
});
