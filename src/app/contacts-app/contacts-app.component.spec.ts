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

import { HttpClient } from '@angular/common/http';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { MatLegacyDialog as MatDialog } from '@angular/material/legacy-dialog';
import { MatLegacySnackBar as MatSnackBar } from '@angular/material/legacy-snack-bar';
import { ActivatedRoute, Router } from '@angular/router';
import { of, ReplaySubject, Subject } from 'rxjs';
import { UsageReportsService } from '../common/usage-reports.service';
import { MobileQueryService } from '../mobile-query.service';
import { ContactsAppComponent } from './contacts-app.component';
import { Contact } from './contact';
import { ContactsService } from './contacts.service';
import { VcfImportDialogComponent, VcfImportDialogResult } from './vcf-import-dialog.component';

describe('ContactsAppComponent VCF import', () => {
    let component: ContactsAppComponent;
    let contactsService: any;
    let dialogSpy: any;
    let dialogResult: VcfImportDialogResult;

    const EXISTING_UID = '11111111-1111-1111-1111-111111111111';
    const NEW_UID = '22222222-2222-2222-2222-222222222222';

    function makeContact(uid?: string): Contact {
        const contact = new Contact({});
        contact.full_name = 'Test Contact';
        if (uid) {
            contact.id = uid;
        }
        return contact;
    }

    function makeVcf(uids: string[]): string {
        return uids.map(uid => {
            const lines = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:Test Contact'];
            if (uid) {
                lines.push('UID:' + uid);
            }
            lines.push('END:VCARD');
            return lines.join('\r\n');
        }).join('\r\n') + '\r\n';
    }

    beforeEach(() => {
        dialogResult = null;
        contactsService = {
            contactsSubject: new ReplaySubject<Contact[]>(1),
            contactCategories: new ReplaySubject<string[]>(1),
            informationLog: new Subject<string>(),
            errorLog: new Subject<any>(),
            saveContact: jasmine.createSpy('saveContact').and.returnValue(Promise.resolve()),
            reload: jasmine.createSpy('reload'),
        };
        dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);
        dialogSpy.open.and.callFake(() => ({
            afterClosed: () => of(dialogResult),
        }));

        TestBed.configureTestingModule({
            declarations: [ContactsAppComponent],
            schemas: [NO_ERRORS_SCHEMA],
            providers: [
                { provide: ContactsService, useValue: contactsService },
                { provide: MatDialog, useValue: dialogSpy },
                { provide: HttpClient, useValue: {} },
                { provide: MobileQueryService, useValue: { matches: false, changed: new Subject<boolean>() } },
                { provide: ActivatedRoute, useValue: { queryParams: of({}) } },
                { provide: Router, useValue: { events: new Subject<any>(), navigate: jasmine.createSpy('navigate') } },
                { provide: MatSnackBar, useValue: { open: jasmine.createSpy('open') } },
                { provide: UsageReportsService, useValue: { report: jasmine.createSpy('report') } },
            ],
        });
        const fixture = TestBed.createComponent(ContactsAppComponent);
        component = fixture.componentInstance;
        contactsService.contactsSubject.next([makeContact(EXISTING_UID)]);
        contactsService.contactCategories.next([]);
    });

    it('provides the loaded contacts to the import dialog and writes nothing on cancel', fakeAsync(() => {
        const vcf = makeVcf([EXISTING_UID, NEW_UID, null]);
        component.processVcfImport(vcf, false);
        flushMicrotasks();

        expect(dialogSpy.open).toHaveBeenCalled();
        const args = dialogSpy.open.calls.mostRecent().args;
        expect(args[0]).toBe(VcfImportDialogComponent);
        expect(args[1].data.contacts.length).toBe(3);
        expect(args[1].data.existingContacts.length).toBe(1);
        expect(args[1].data.existingContacts[0].id).toBe(EXISTING_UID);
        // The preview must not assign UIDs to cards that lack one.
        expect(args[1].data.contacts[2].id).toBeNull();
        expect(contactsService.saveContact).not.toHaveBeenCalled();
        expect(contactsService.reload).not.toHaveBeenCalled();
    }));

    it('retains the save-time duplicate check when the import is confirmed', fakeAsync(() => {
        dialogResult = { stripCategories: false, newCategory: null, addToGroup: null };
        const vcf = makeVcf([EXISTING_UID, NEW_UID, null]);
        component.processVcfImport(vcf, false);
        flushMicrotasks();

        expect(contactsService.saveContact).toHaveBeenCalledTimes(2);
        expect(contactsService.saveContact.calls.allArgs().map(args => args[0].id)).toEqual([NEW_UID, jasmine.any(String)]);
        expect(contactsService.reload).toHaveBeenCalled();
    }));
});
