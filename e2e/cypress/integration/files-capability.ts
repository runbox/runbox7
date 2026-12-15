/// <reference types="cypress" />

// Capability-gate end-to-end tests for the native Files app (issue #1359).
//
// The native Files route, the composer "Attach from Files" button and the
// mailviewer "Save to Files" button must only be offered when the native
// backend is actually reachable. The app probes /rest/v1/files/quota once at
// startup (FilesAvailabilityService); the mock server answers 200 so the
// native surface is shown. The negative scenario intercepts that probe with a
// 404 to emulate a deployment without the native backend, and asserts the app
// falls back to the legacy Runbox6 Files link and hides the composer wiring.
//
// These assertions are DOM-presence checks: the *ngIf removes the native
// element entirely when the capability is false.

const HOST = '/compose?new=true';

const openHostPage = () => {
    cy.intercept('/mail/download_xapian_index?*folder=Drafts*').as('listDrafts');
    cy.visit(HOST);
    cy.wait('@listDrafts', { timeout: 10000 });
};

describe('Files capability gate', () => {
    beforeEach(() => {
        localStorage.setItem('221:localSearchPromptDisplayed', JSON.stringify('true'));
    });

    it('offers the native Files link and composer button when the backend responds', () => {
        openHostPage();
        cy.get('#filesNativeLink', { timeout: 20000 }).should('exist');
        cy.get('#filesNativeLink').should('have.attr', 'routerlink', '/files');
        cy.get('#filesLegacyLink').should('not.exist');
        cy.get('#attachFromFilesButton', { timeout: 10000 }).should('exist');
    });

    it('falls back to the legacy Runbox6 link and hides the composer wiring when the probe 404s', () => {
        cy.intercept(
            { method: 'GET', pathname: '/rest/v1/files/quota' },
            { statusCode: 404, body: {} },
        ).as('quotaUnavailable');
        openHostPage();
        cy.wait('@quotaUnavailable');

        // Legacy link restored, exactly as on a deployment without the native backend.
        cy.get('#filesLegacyLink', { timeout: 20000 })
            .should('have.attr', 'href', '/files')
            .and('have.attr', 'target', 'rmm6');
        cy.get('#filesNativeLink').should('not.exist');

        // Composer integration hidden.
        cy.get('#attachFromFilesButton').should('not.exist');
        cy.get('#attachFromFilesButtonMobile').should('not.exist');
    });
});
