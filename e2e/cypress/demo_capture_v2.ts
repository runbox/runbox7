/// <reference types="cypress" />

// Demo asset capture for the #1359 remediation round (not part of the test
// suite; copied into e2e/cypress/integration/ as zz_demo_capture.ts only for
// the capture run, then deleted). Run with CYPRESS_VIDEO=true.
describe('demo capture v2', () => {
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

    it('desktop: root, navigation, preview, upload queue to terminal state', () => {
        cy.viewport(1280, 800);
        cy.visit('/files');
        closeWelcome();
        cy.get('#filesTable', { timeout: 10000 });
        cy.wait(1200);
        cy.screenshot('media/screenshots/desktop-root', { capture: 'viewport' });

        cy.contains('#filesTable .fileName', 'Documents').click();
        cy.get('#breadcrumbs').should('contain', 'Documents');
        cy.wait(900);
        cy.screenshot('media/screenshots/desktop-documents', { capture: 'viewport' });

        cy.contains('#filesTable .fileName', 'todo.md').click();
        cy.get('mat-dialog-container', { timeout: 8000 });
        cy.wait(900);
        cy.screenshot('media/screenshots/desktop-preview', { capture: 'viewport' });
        cy.get('mat-dialog-container button[aria-label="Close preview"], mat-dialog-container #previewCloseButton')
            .first().click();
        cy.wait(500);

        // Create a folder and show that both the table and the folder tree
        // refresh (finding: folder tree consistency after mutations).
        cy.get('#newFolderButton').click();
        cy.get('mat-dialog-container input').type('audit-demo-folder');
        cy.get('mat-dialog-container #doneButton').click();
        cy.get('#filesTable .fileName').should('contain', 'audit-demo-folder');
        cy.wait(1200);
        cy.screenshot('media/screenshots/desktop-new-folder', { capture: 'viewport' });
        cy.wait(400);

        // Upload three files in one batch and show the queue draining to
        // terminal states (finding: every task must reach a terminal state).
        cy.get('#filesUploadInput').selectFile([
            'e2e/cypress/fixtures/files/upload-alpha.txt',
            'e2e/cypress/fixtures/files/upload-beta.txt',
            'e2e/cypress/fixtures/files/upload-gamma.txt',
        ], { force: true });
        cy.get('#uploadQueue', { timeout: 8000 });
        cy.get('.uploadTask').should('have.length.at.least', 3);
        cy.wait(1500);
        cy.screenshot('media/screenshots/desktop-upload-queue', { capture: 'viewport' });
        cy.get('#filesTable').should('contain', 'upload-alpha.txt');
        cy.get('#filesTable').should('contain', 'upload-gamma.txt');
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

    it('composer desktop: attach-from-Files dialog with selection count', () => {
        cy.viewport(1280, 900);
        cy.intercept('/mail/download_xapian_index?*folder=Drafts*').as('listDrafts');
        cy.visit('/compose?new=true');
        cy.wait('@listDrafts', { timeout: 10000 });
        cy.get('#attachFromFilesButton').click();
        cy.get('#filesAttachTable', { timeout: 8000 });
        cy.contains('#filesAttachTable tr.fileRow', 'Documents').click();
        cy.get('#filesAttachTable', { timeout: 8000 });
        cy.contains('#filesAttachTable tr.fileRow', 'notes.txt').click();
        cy.get('#attachSelectedCount').should('contain', '1 selected');
        cy.wait(600);
        cy.screenshot('media/screenshots/compose-attach', { capture: 'viewport' });
    });

    it('composer mobile: mobile attach control opens the same dialog', () => {
        cy.viewport(390, 844);
        cy.intercept('/mail/download_xapian_index?*folder=Drafts*').as('listDrafts');
        cy.visit('/compose?new=true');
        cy.wait('@listDrafts', { timeout: 10000 });
        cy.get('#attachFromFilesButtonMobile', { timeout: 8000 }).click();
        cy.get('#filesAttachTable', { timeout: 8000 });
        cy.wait(700);
        cy.screenshot('media/screenshots/mobile-compose-attach', { capture: 'viewport' });
    });

    it('capability gate: unsupported backend keeps the legacy Files link', () => {
        cy.viewport(1280, 800);
        cy.intercept({ method: 'GET', pathname: '/rest/v1/files/quota' },
            { statusCode: 404, body: {} }).as('quotaUnavailable');
        cy.intercept('/mail/download_xapian_index?*folder=Drafts*').as('listDrafts');
        cy.visit('/compose?new=true');
        cy.wait('@quotaUnavailable');
        cy.wait('@listDrafts', { timeout: 10000 });
        cy.get('#filesLegacyLink', { timeout: 8000 })
            .should('have.attr', 'href', '/files')
            .and('have.attr', 'target', 'rmm6');
        cy.get('#filesNativeLink').should('not.exist');
        cy.get('#attachFromFilesButton').should('not.exist');
        cy.wait(600);
        cy.screenshot('media/screenshots/capability-legacy-link', { capture: 'viewport' });
        cy.get('#mainMenuContainer').screenshot('media/screenshots/capability-header', {
            caption: 'Native backend unavailable (quota probe 404): the header keeps the '
                + 'legacy Runbox 6 Files link (href="/files", target="rmm6") and renders no native link.',
        });
    });
});
