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

import { UntypedFormArray, UntypedFormBuilder } from '@angular/forms';
import { of, ReplaySubject } from 'rxjs';
import { Contact } from './contact';
import { ContactsService } from './contacts.service';
import { ContactDetailsComponent } from './contact-details/contact-details.component';

describe('ContactDetailsComponent ADR parameters', () => {
    let component: ContactDetailsComponent;
    let contactsService: any;

    const VCF = [
        'BEGIN:VCARD',
        'VERSION:4.0',
        'FN:Sample Person',
        'ADR;TYPE=home;PREF=1;LABEL="Front office":;;1 A St;Town;;10001;US',
        'ADR;TYPE=work:;;2 B St;Town;;20002;US',
        'END:VCARD',
    ].join('\r\n');

    beforeEach(() => {
        contactsService = {
            contactsSubject: new ReplaySubject<Contact[]>(1),
            contactCategories: new ReplaySubject<string[]>(1),
            saveContact: jasmine.createSpy('saveContact').and.returnValue(Promise.resolve('some-uid')),
            lookupByUUID: jasmine.createSpy('lookupByUUID').and.returnValue(Promise.resolve(null)),
        };
        component = new ContactDetailsComponent(
            {} as any,                                  // dialog
            {} as any,                                  // mobileQuery
            { preferences: of(new Map()) } as any,      // preferenceService
            new UntypedFormBuilder(),
            {} as any,                                  // rmmapi
            { navigateByUrl: jasmine.createSpy('navigateByUrl') } as any,
            { params: of({}), queryParams: of({}) } as any,
            { open: jasmine.createSpy('open') } as any,
            contactsService as ContactsService,
            {} as any,                                  // draftDeskService
            {} as any,                                  // location
        );
        component.contact = Contact.fromVcard('/local.vcf', VCF);
        component.loadContactForm();
    });

    function addresses(): UntypedFormArray {
        return component.contactForm.get('addresses') as UntypedFormArray;
    }

    it('includes PREF and LABEL in toDict() for each address', () => {
        const rows = component.contact.toDict().addresses;
        expect(rows[0].parameters).toEqual({ pref: '1', label: 'Front office' });
        expect(rows[1].parameters).toEqual({});
    });

    it('keeps PREF and LABEL on the home address when editing only the work post code', async () => {
        addresses().at(1).get('value.post_code').setValue('20003');
        addresses().markAsDirty();

        component.save();
        await Promise.resolve();

        const saved: Contact = contactsService.saveContact.calls.mostRecent().args[0];
        expect(saved.vcard()).toContain('ADR;TYPE=home;PREF=1;LABEL=Front office:;;1 A St;Town;;10001;US');
        expect(saved.vcard()).toContain('ADR;TYPE=work:;;2 B St;Town;;20003;US');
    });

    it('keeps PREF and LABEL when the home address itself is edited', async () => {
        addresses().at(0).get('value.post_code').setValue('10002');
        addresses().markAsDirty();

        component.save();
        await Promise.resolve();

        const saved: Contact = contactsService.saveContact.calls.mostRecent().args[0];
        expect(saved.vcard()).toContain('ADR;TYPE=home;PREF=1;LABEL=Front office:;;1 A St;Town;;10002;US');
    });

    it('does not transfer PREF and LABEL to a sibling when the home address is removed', async () => {
        addresses().removeAt(0);
        addresses().markAsDirty();

        component.save();
        await Promise.resolve();

        const saved: Contact = contactsService.saveContact.calls.mostRecent().args[0];
        expect(saved.vcard()).not.toContain('PREF');
        expect(saved.vcard()).not.toContain('LABEL');
        expect(saved.vcard()).toContain('ADR;TYPE=work:;;2 B St;Town;;20002;US');
    });
});
