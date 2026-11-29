/// <reference types="cypress" />

// Composer integration: attach files from the Files storage (issue #1359).

describe('Attaching files from Files to the composer', () => {
    beforeEach(() => {
        localStorage.setItem('221:localSearchPromptDisplayed', JSON.stringify('true'));
    });

    it('opens a picker listing Files entries and attaches the selection', () => {
        cy.intercept('/mail/download_xapian_index?*folder=Drafts*').as('listDrafts');
        cy.visit('/compose?new=true');
        cy.wait('@listDrafts', { timeout: 10000 });
        cy.get('mat-card-actions div', { timeout: 10000 }).should('contain', 'New message');

        cy.get('#attachFromFilesButton').click();
        cy.get('#filesAttachTable').should('contain', 'welcome.txt');
        cy.get('#filesAttachTable').should('contain', 'Documents');

        // folders navigate, files toggle selection
        cy.contains('#filesAttachTable tr.fileRow', 'Documents').click();
        cy.get('#filesAttachTable').should('contain', 'todo.md');
        cy.contains('#filesAttachTable tr.fileRow', 'todo.md').click();
        cy.get('#attachSelectedCount').should('contain', '1 selected');

        // Attaching a file saves the draft through the legacy /ajax endpoint,
        // which the mock server intentionally does not implement; stub it so
        // the draft editor stays open and we can inspect the attachment tile.
        cy.intercept({ method: 'POST', pathname: '/ajax' }, { statusCode: 504 });
        cy.get('#attachDoneButton').click();
        cy.get('#attachments').should('contain', 'todo.md');
    });

    it('can cancel the picker without adding attachments', () => {
        cy.intercept('/mail/download_xapian_index?*folder=Drafts*').as('listDrafts');
        cy.visit('/compose?new=true');
        cy.wait('@listDrafts', { timeout: 10000 });

        cy.get('#attachFromFilesButton').click();
        cy.contains('#filesAttachTable tr.fileRow', 'welcome.txt').click();
        cy.get('#attachCancelButton').click();
        // A fresh draft with no attachments renders no attachment container at all
        cy.get('#attachments').should('not.exist');
    });
});
