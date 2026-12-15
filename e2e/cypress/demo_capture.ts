/// <reference types="cypress" />

// Demo asset capture (not part of the test suite; run manually with --video when
// collecting audit media). Takes clean screenshots of the Files app.
describe('demo capture', () => {
    beforeEach(() => {
        localStorage.setItem('221:localSearchPromptDisplayed', JSON.stringify('true'));
    });

    const closeWelcome = () => {
        cy.get('body').then(($b) => {
            if ($b.find('confirm-dialog').length) {
                cy.get('confirm-dialog button:contains("Yes")').first().click();
            }
        });
    };

    it('desktop: root, folder navigation, preview, row menu', () => {
        cy.viewport(1280, 800);
        cy.visit('/files');
        closeWelcome();
        cy.get('#filesTable', { timeout: 10000 });
        cy.wait(1200);
        cy.screenshot('media/screenshots/desktop-root', { capture: 'viewport' });

        cy.contains('#filesTable .fileName', 'Documents').click();
        cy.get('#crumbDocuments, #breadcrumbs').should('contain', 'Documents');
        cy.wait(900);
        cy.screenshot('media/screenshots/desktop-documents', { capture: 'viewport' });

        cy.contains('#filesTable .fileName', 'todo.md').click();
        cy.get('mat-dialog-container', { timeout: 8000 });
        cy.wait(900);
        cy.screenshot('media/screenshots/desktop-preview', { capture: 'viewport' });
        cy.get('mat-dialog-container button[aria-label="Close preview"], mat-dialog-container #previewCloseButton').first().click();
        cy.wait(500);

        cy.get('#newFolderButton').click();
        cy.get('mat-dialog-container input').type('Quarterly Report');
        cy.screenshot('media/screenshots/desktop-newfolder', { capture: 'viewport' });
    });

    it('mobile: drawer with folder tree', () => {
        cy.viewport(390, 844);
        cy.visit('/files');
        closeWelcome();
        cy.get('#filesTable', { timeout: 10000 });
        cy.wait(1000);
        cy.screenshot('media/screenshots/mobile-root', { capture: 'viewport' });
        cy.get('#filesMenuToggle').click();
        cy.get('#sideMenu', { timeout: 5000 });
        cy.wait(800);
        cy.screenshot('media/screenshots/mobile-drawer', { capture: 'viewport' });
    });

    it('composer: attach-from-Files dialog', () => {
        cy.viewport(1280, 900);
        cy.intercept('/mail/download_xapian_index?*folder=Drafts*').as('listDrafts');
        cy.visit('/compose?new=true');
        cy.wait('@listDrafts', { timeout: 10000 });
        cy.get('#attachFromFilesButton').click();
        cy.get('#filesAttachTable', { timeout: 8000 });
        cy.contains('#filesAttachTable tr.fileRow', 'Documents').click();
        cy.contains('#filesAttachTable tr.fileRow', 'report.pdf').click();
        cy.wait(800);
        cy.screenshot('media/screenshots/compose-attach', { capture: 'viewport' });
    });
});
