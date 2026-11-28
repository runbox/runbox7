/// <reference types="cypress" />

// Mailviewer integration: saving an email attachment into Files (issue #1359).

describe('Saving email attachments to Files', () => {
    beforeEach(() => {
        localStorage.setItem('221:localSearchPromptDisplayed', JSON.stringify('true'));
        localStorage.setItem('221:Global:messageSubjectDragTipShown', JSON.stringify('true'));
        localStorage.setItem('221:Desktop:mailViewerOnRightSide', JSON.stringify('true'));
        localStorage.setItem('221:preference_keys',
            '["Global:messageSubjectDragTipShown", "Desktop:mailViewerOnRightSide"]');
    });

    const closeWelcome = () => {
        cy.get('body').then(($body) => {
            if ($body.find('confirm-dialog').length) {
                cy.closeWelcomeDialog();
            }
        });
    };

    it('stores the attachment in the Files root and confirms with a snackbar', () => {
        // Idempotence: a previous run against the same mock server may already
        // have saved this attachment, and duplicate uploads answer 409.
        // Remove any leftover copy through the UI first (also exercises delete).
        cy.visit('/files');
        cy.get('files-desk', { timeout: 20000 });
        closeWelcome();
        cy.get('#filesTable .fileName').then(($names) => {
            if ($names.filter(':contains("mock-attachment.txt")').length) {
                cy.get('#filesTable .fileName').contains('mock-attachment.txt')
                    .closest('tr').find('.rowMenuButton').click();
                cy.get('button[data-action="delete"]').click();
                cy.get('mat-dialog-container button mat-icon[svgIcon="check"]').click();
                cy.get('#filesTable').should('not.contain', 'mock-attachment.txt');
            }
        });

        cy.intercept('/rest/v1/email/download/*').as('getMail');
        cy.visit('/#Inbox:15');
        cy.wait('@getMail', { timeout: 10000 });

        cy.get('mat-grid-tile').should('contain', 'mock-attachment.txt');
        cy.intercept('/rest/v1/files/upload*').as('upload');
        cy.get('.saveToFilesButton').first().click();
        cy.wait('@upload').its('response.statusCode').should('eq', 200);
        cy.get('snack-bar-container').should('contain', 'Saved "mock-attachment.txt"');

        cy.visit('/files');
        cy.get('files-desk', { timeout: 20000 });
        cy.get('body').then(($body) => {
            if ($body.find('confirm-dialog').length) {
                cy.closeWelcomeDialog();
            }
        });
        cy.get('#filesTable').should('contain', 'mock-attachment.txt');
    });
});
