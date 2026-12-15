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
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with Runbox 7. If not, see <https://www.gnu.org/licenses/>.
// ---------- END RUNBOX LICENSE ----------

/// <reference types="cypress" />

// Audit finding 1 regression suite: attaching MULTIPLE files from the native
// Files app into the message composer.
//
// The historical defects this pins down:
//   - the mock backend's upload handler echoed back only the FIRST multipart
//     part, so every attachment after the first silently vanished;
//   - the attach picker could not carry a selection across folders or paginator
//     pages, so a multi-file selection was impossible in the first place.
//
// The mock is stateful and seeded with 60 files under /many (deeper than one
// picker page), so folder AND page boundaries are exercised.

describe('files e2e: multiple attachments from Files into the composer', () => {

    const openComposer = () => {
        cy.intercept('/mail/download_xapian_index?*folder=Drafts*').as('listDrafts');
        cy.visit('/compose?new=true');
        cy.wait('@listDrafts', { timeout: 10000 });
        cy.get('mat-card-actions div', { timeout: 10000 }).should('contain', 'New message');
        // Draft saving goes through the legacy /ajax endpoint the mock does
        // not implement: stub it so the editor stays open and the test only
        // observes what the ATTACH step handed to the composer.
        cy.intercept({ method: 'POST', pathname: '/ajax' }, { statusCode: 504 });
    };

    const openPicker = () => {
        cy.get('#attachFromFilesButton').click();
        cy.get('#filesAttachTable').should('contain', 'welcome.txt');
    };

    // The row itself toggles selection (the checkbox input is visually hidden,
    // exactly like upstream's MessageList rows); folders navigate instead.
    const pickRow = (name: string) => {
        cy.contains('#filesAttachTable tr.fileRow', name).click();
    };

    const assertSelectedCount = (n: number) => {
        cy.get('#attachSelectedCount').should('contain', `${n} selected`);
    };

    it('selects files across TWO FOLDERS and attaches every one', () => {
        openComposer();
        openPicker();

        pickRow('welcome.txt');
        assertSelectedCount(1);
        pickRow('welcome.txt');            // toggle off again
        assertSelectedCount(0);
        pickRow('welcome.txt');            // and back on

        // Into a folder: the selection must survive navigation.
        cy.contains('#filesAttachTable tr.fileRow', 'Documents').click();
        cy.get('#filesAttachTable').should('contain', 'todo.md');
        pickRow('todo.md');
        pickRow('report.pdf');
        assertSelectedCount(3);

        // Back to the root: the earlier pick is still set.
        cy.get('#attachCrumbRoot').click();
        cy.get('#filesAttachTable').should('contain', 'welcome.txt');
        assertSelectedCount(3);

        cy.get('#attachDoneButton').click();

        // Every picked file must end up as its own attachment in the composer.
        cy.get('#attachments').should('contain', 'welcome.txt');
        cy.get('#attachments').should('contain', 'todo.md');
        cy.get('#attachments').should('contain', 'report.pdf');
    });

    it('selects files across PAGES and attaches every one', () => {
        openComposer();
        openPicker();

        // /many holds 60 files: deeper than any single page of the picker.
        cy.contains('#filesAttachTable tr.fileRow', 'many').click();
        cy.get('#filesAttachTable').should('contain', 'file01.txt');
        pickRow('file01.txt');

        // Page 2 (rows 26-50 at the picker's 25-per-page): the page-1
        // selection must persist.
        cy.get('mat-paginator button[aria-label="Next page"]').click();
        cy.get('#filesAttachTable').should('contain', 'file26.txt');
        pickRow('file26.txt');
        assertSelectedCount(2);

        // And page 3 (rows 51-60) for good measure.
        cy.get('mat-paginator button[aria-label="Next page"]').click();
        cy.get('#filesAttachTable').should('contain', 'file51.txt');
        pickRow('file51.txt');
        assertSelectedCount(3);

        cy.get('#attachDoneButton').click();
        cy.get('#attachments').should('contain', 'file01.txt');
        cy.get('#attachments').should('contain', 'file26.txt');
        cy.get('#attachments').should('contain', 'file51.txt');
    });

    it('attaches from a second picker session without losing the first batch', () => {
        openComposer();
        openPicker();
        pickRow('welcome.txt');
        cy.get('#attachDoneButton').click();
        cy.get('#attachments').should('contain', 'welcome.txt');

        // Second picker session while the first batch is already in the
        // composer: picks must ADD, not replace, and every file still lands.
        cy.get('#attachFromFilesButton').click();
        cy.get('#filesAttachTable').should('contain', 'welcome.txt');
        cy.contains('#filesAttachTable tr.fileRow', 'Photos').click();
        cy.get('#filesAttachTable').should('contain', 'vacation.jpg');
        pickRow('vacation.jpg');
        assertSelectedCount(1);
        cy.get('#attachDoneButton').click();

        cy.get('#attachments').should('contain', 'welcome.txt');
        cy.get('#attachments').should('contain', 'vacation.jpg');

        // Rapid reopen/cancel cycles must not wedge the dialog.
        cy.get('#attachFromFilesButton').click();
        cy.get('#filesAttachTable').should('exist');
        cy.get('#attachCancelButton').click();
        cy.get('#filesAttachTable').should('not.exist');
        cy.get('#attachFromFilesButton').click();
        cy.get('#filesAttachTable').should('exist');
        cy.get('#attachCancelButton').click();
        cy.get('#filesAttachTable').should('not.exist');
    });
});
