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

import { UntypedFormBuilder } from '@angular/forms';
import { of, ReplaySubject } from 'rxjs';
import { Contact } from '../contact';
import { ContactsService } from '../contacts.service';
import { ContactDetailsComponent } from './contact-details.component';

describe('ContactDetailsComponent addresses', () => {
    let component: ContactDetailsComponent;
    let contactsService: any;
    let router: any;

    const VCF = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'FN:Addressman',
        'ADR;TYPE=home:PO Box 12;Apt 4B;1 A St;Town;;10001;US',
        'END:VCARD',
    ].join('\r\n');

    beforeEach(() => {
        contactsService = {
            contactsSubject: new ReplaySubject<Contact[]>(1),
            contactCategories: new ReplaySubject<string[]>(1),
            saveContact: jasmine.createSpy('saveContact').and.returnValue(Promise.resolve('some-uid')),
            lookupByUUID: jasmine.createSpy('lookupByUUID').and.returnValue(Promise.resolve(null)),
        };
        router = { navigateByUrl: jasmine.createSpy('navigateByUrl') };
        component = new ContactDetailsComponent(
            {} as any,                                  // dialog
            {} as any,                                  // mobileQuery
            { preferences: of(new Map()) } as any,      // preferenceService
            new UntypedFormBuilder(),
            {} as any,                                  // rmmapi
            router,
            { params: of({}), queryParams: of({}) } as any, // route
            { open: jasmine.createSpy('open') } as any, // snackBar
            contactsService as ContactsService,
            {} as any,                                  // draftDeskService
            {} as any,                                  // location
        );
    });

    it('creates form controls for all seven ADR fields', () => {
        const adrGroup = component.createAdrFG().get('value');
        expect(Object.keys((adrGroup as any).controls)).toEqual(
            jasmine.arrayWithExactContents([
                'pobox', 'extended', 'street', 'city', 'region', 'post_code', 'country'
            ])
        );
    });

    it('preserves PO box and extended address when editing only the post code', async () => {
        component.contact = Contact.fromVcard('/local.vcf', VCF);
        component.loadContactForm();

        const addresses = component.contactForm.get('addresses') as any;
        expect(addresses.at(0).get('value.pobox').value).toBe('PO Box 12');
        expect(addresses.at(0).get('value.extended').value).toBe('Apt 4B');

        addresses.at(0).get('value.post_code').setValue('10002');
        addresses.at(0).get('value.post_code').markAsDirty();
        addresses.markAsDirty();

        component.save();
        await Promise.resolve();

        const saved: Contact = contactsService.saveContact.calls.mostRecent().args[0];
        expect(saved.addresses.length).toBe(1);
        expect(saved.addresses[0].value.pobox).toBe('PO Box 12');
        expect(saved.addresses[0].value.extended).toBe('Apt 4B');
        expect(saved.addresses[0].value.street).toBe('1 A St');
        expect(saved.addresses[0].value.post_code).toBe('10002');
        expect(saved.vcard()).toContain('ADR;TYPE=home:PO Box 12;Apt 4B;1 A St;Town;;10002;US');
    });

    it('allows editing PO box and extended address without losing other fields', async () => {
        component.contact = Contact.fromVcard('/local.vcf', VCF);
        component.loadContactForm();

        const addresses = component.contactForm.get('addresses') as any;
        addresses.at(0).get('value.pobox').setValue('PO Box 99');
        addresses.at(0).get('value.extended').setValue('Suite 7');
        addresses.markAsDirty();

        component.save();
        await Promise.resolve();

        const saved: Contact = contactsService.saveContact.calls.mostRecent().args[0];
        expect(saved.addresses[0].value.pobox).toBe('PO Box 99');
        expect(saved.addresses[0].value.extended).toBe('Suite 7');
        expect(saved.addresses[0].value.city).toBe('Town');
        expect(saved.addresses[0].value.country).toBe('US');
    });
});
