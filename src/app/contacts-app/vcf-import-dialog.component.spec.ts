// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2026 Runbox Solutions AS (runbox.com).
//
// This file is part of Runbox 7.
//
// Runbox 7 is free software: You can redistribute it and/or modify it
// under the terms of the GNU General Public License as published by the
// Free Software Foundation, either version 3 of the License, or (at your
// option) any later version.
//
// Runbox 7 is distributed in the hope that it will be useful, but
// WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
// General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Runbox 7. If not, see <https://www.gnu.org/licenses/>.
// ---------- END RUNBOX LICENSE ----------

import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { MatLegacyButtonModule as MatButtonModule } from '@angular/material/legacy-button';
import { MatLegacyDialog as MatDialog, MatLegacyDialogRef as MatDialogRef,
         MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA } from '@angular/material/legacy-dialog';
import { MatLegacyInputModule as MatInputModule } from '@angular/material/legacy-input';
import { MatLegacyRadioModule as MatRadioModule } from '@angular/material/legacy-radio';
import { MatLegacySelectModule as MatSelectModule } from '@angular/material/legacy-select';
import { MatIconModule } from '@angular/material/icon';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { Contact } from './contact';
import { VcfImportDialogComponent } from './vcf-import-dialog.component';

describe('VcfImportDialogComponent', () => {
    let fixture: ComponentFixture<VcfImportDialogComponent>;
    let component: VcfImportDialogComponent;
    let dialogRefSpy: any;

    function makeContact(uid?: string): Contact {
        const contact = new Contact({});
        contact.full_name = 'Test Contact';
        if (uid) {
            contact.id = uid;
        }
        return contact;
    }

    function configure(data: any): void {
        dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
        TestBed.configureTestingModule({
            imports: [
                CommonModule,
                FormsModule,
                MatButtonModule,
                MatIconModule,
                MatInputModule,
                MatRadioModule,
                MatSelectModule,
                NoopAnimationsModule,
            ],
            declarations: [VcfImportDialogComponent],
            providers: [
                { provide: MatDialog, useValue: jasmine.createSpyObj('MatDialog', ['open']) },
                { provide: MatDialogRef, useValue: dialogRefSpy },
                { provide: MAT_DIALOG_DATA, useValue: data },
            ],
        }).compileComponents();
        fixture = TestBed.createComponent(VcfImportDialogComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    }

    it('counts existing UID matches, ignoring cards without a UID', () => {
        const existing = [makeContact('11111111-1111-1111-1111-111111111111'),
                          makeContact('22222222-2222-2222-2222-222222222222'),
                          makeContact('33333333-3333-3333-3333-333333333333')];
        const imported = [makeContact('11111111-1111-1111-1111-111111111111'),
                          makeContact('22222222-2222-2222-2222-222222222222'),
                          makeContact('99999999-9999-9999-9999-999999999999'),
                          makeContact(),
                          makeContact('33333333-3333-3333-3333-333333333333')];

        configure({ contacts: imported, categories: [], groups: [], existingContacts: existing });

        expect(fixture.nativeElement.textContent).toContain(
            '3 of 5 cards already exist in your address book and will be skipped.');
    });

    it('matches UIDs case-insensitively', () => {
        const existing = [makeContact('AAAAAAAA-1111-1111-1111-111111111111')];
        const imported = [makeContact('aaaaaaaa-1111-1111-1111-111111111111'),
                          makeContact('BBBBBBBB-2222-2222-2222-222222222222')];

        configure({ contacts: imported, categories: [], groups: [], existingContacts: existing });

        expect(fixture.nativeElement.textContent).toContain(
            '1 of 2 cards already exist in your address book and will be skipped.');
    });

    it('reports zero when no imported UID matches an existing contact', () => {
        const existing = [makeContact('11111111-1111-1111-1111-111111111111')];
        const imported = [makeContact(), makeContact('99999999-9999-9999-9999-999999999999')];

        configure({ contacts: imported, categories: [], groups: [], existingContacts: existing });

        expect(fixture.nativeElement.textContent).toContain(
            '0 of 2 cards already exist in your address book and will be skipped.');
    });

    it('reports when all imported cards already exist', () => {
        const existing = [makeContact('11111111-1111-1111-1111-111111111111'),
                          makeContact('22222222-2222-2222-2222-222222222222')];
        const imported = [makeContact('11111111-1111-1111-1111-111111111111'),
                          makeContact('22222222-2222-2222-2222-222222222222')];

        configure({ contacts: imported, categories: [], groups: [], existingContacts: existing });

        expect(fixture.nativeElement.textContent).toContain(
            '2 of 2 cards already exist in your address book and will be skipped.');
    });

    it('cancels without assigning UIDs or writing to the address book', () => {
        const existing = [makeContact('11111111-1111-1111-1111-111111111111')];
        const imported = [makeContact(), makeContact('11111111-1111-1111-1111-111111111111')];

        configure({ contacts: imported, categories: [], groups: [], existingContacts: existing });
        component.onCancelClick();

        expect(dialogRefSpy.close).toHaveBeenCalledWith(null);
        expect(imported[0].id).toBeNull();
        expect(imported[1].id).toBe('11111111-1111-1111-1111-111111111111');
        expect(existing.length).toBe(1);
    });
});
