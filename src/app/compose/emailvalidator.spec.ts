// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2019 Runbox Solutions AS (runbox.com).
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

import { isValidEmail, isValidEmailList } from './emailvalidator';

describe('EmailValidator', () => {
    it('Validate emails', () => {
        expect(isValidEmail('example<<test@example.com>')).toBeFalsy();
        expect(isValidEmail('example<test@example.com>')).toBeTruthy();
        expect(isValidEmail('<test@testing.com> example<<test@example.com>')).toBeFalsy();
        expect(isValidEmail('Test example<test@example.>')).toBeFalsy();
        expect(isValidEmail('Test example<test@example.no>')).toBeTruthy();
        expect(isValidEmail('test@example.no')).toBeTruthy();
        expect(isValidEmail('<test@example.no>')).toBeTruthy();
    });

    it('Accept quoted display names containing a comma', () => {
        // "Last, First" is a common display-name format; the comma is inside
        // quotes, so this is a single valid address, not a list.
        expect(isValidEmail('"Doe, John" <john@example.com>')).toBeTruthy();
        expect(isValidEmail('"Doe, \\"Johnny\\" John" <john@example.com>')).toBeTruthy();
        // A comma outside quotes still means a list, which isValidEmail rejects.
        expect(isValidEmail('"Doe, John" <john@example.com>, jane@example.com')).toBeFalsy();
        expect(isValidEmailList('"Doe, John" <john@example.com>, jane@example.com')).toBeTruthy();
    });
});
