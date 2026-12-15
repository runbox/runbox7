/// <reference types="cypress" />

// Audit finding 3 (direct navigation): typing the native Files URL into the
// address bar must never activate the native module against a backend that
// does not serve the Files REST contract, and the fallback must not loop.
//
// Scenario 1: with the mock backend serving the contract, a direct visit to
// /files renders the native desk (guard confirms capability, single pass).
//
// Scenario 2: the capability probe is intercepted with a 503 (a realistic
// deployment failure). A direct visit must land on the dedicated
// /files/legacy landing -- NOT on the native desk -- the untouched Runbox 6
// Files link (href /files, target rmm6) stays available there, and the URL
// remains stable (the guard's one allowed redirect terminates; no cycle).

describe('Files direct-navigation capability guard', () => {
    beforeEach(() => {
        localStorage.setItem('221:localSearchPromptDisplayed', JSON.stringify('true'));
    });

    it('renders the native desk on a direct /files visit when the backend serves the contract', () => {
        cy.visit('/files');
        cy.get('#filesTable', { timeout: 20000 }).should('be.visible');
        cy.location('pathname').should('not.contain', 'legacy');
        cy.get('#filesLegacyLanding').should('not.exist');
    });

    it('redirects a direct /files visit to the legacy landing when the probe fails, without looping', () => {
        cy.intercept(
            { method: 'GET', pathname: '/rest/v1/files/quota' },
            { statusCode: 503, body: {} },
        ).as('quotaUnavailable');
        cy.visit('/files');
        cy.wait('@quotaUnavailable');

        cy.location('pathname', { timeout: 20000 }).should('equal', '/files/legacy');
        cy.get('#filesLegacyLanding').should('be.visible');
        cy.get('#filesLegacyLandingMessage').should('contain', 'not available');
        cy.get('#filesLegacyLandingLink')
            .should('have.attr', 'href', '/files')
            .and('have.attr', 'target', 'rmm6');
        // The native module must NOT be rendered behind the landing.
        cy.get('#filesTable').should('not.exist');

        // Stability check: the URL must not move again (no redirect cycle).
        cy.wait(1000);
        cy.location('pathname').should('equal', '/files/legacy');
    });

    it('treats an HTTP 200 error envelope as unavailable (the exact audit case)', () => {
        // The old client counted any HTTP success as "capability present", so
        // a backend answering 200 {status:"error"} still activated the native
        // module and every call then failed. The strict validator must treat
        // this exactly like a 503: legacy landing, no native desk.
        cy.intercept(
            { method: 'GET', pathname: '/rest/v1/files/quota' },
            { statusCode: 200, body: { status: 'error', msg: 'Not supported' } },
        ).as('quotaErrorEnvelope');
        cy.visit('/files');
        cy.wait('@quotaErrorEnvelope');

        cy.location('pathname', { timeout: 20000 }).should('equal', '/files/legacy');
        cy.get('#filesLegacyLanding').should('be.visible');
        cy.get('#filesTable').should('not.exist');
    });

    it('treats a malformed quota body as unavailable instead of guessing', () => {
        cy.intercept(
            { method: 'GET', pathname: '/rest/v1/files/quota' },
            { statusCode: 200, body: { status: 'success', result: { used: 'lots', quota: 'some' } } },
        ).as('quotaGarbage');
        cy.visit('/files');
        cy.wait('@quotaGarbage');

        cy.location('pathname', { timeout: 20000 }).should('equal', '/files/legacy');
        cy.get('#filesTable').should('not.exist');
    });
});
