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

import { TestBed } from '@angular/core/testing';
import {
    MatLegacySnackBarModule as MatSnackBarModule,
    MAT_LEGACY_SNACK_BAR_DEFAULT_OPTIONS as MAT_SNACK_BAR_DEFAULT_OPTIONS,
    MatLegacySnackBarConfig as MatSnackBarConfig,
} from '@angular/material/legacy-snack-bar';
import { RunboxCommonModule } from './common.module';

// Issue #2032: action messages (snackbars) that pass no explicit duration
// never auto-close. A shared default duration must dismiss them, while
// call sites that pass their own duration keep overriding it.
describe('Snackbar defaults (#2032)', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [MatSnackBarModule, RunboxCommonModule],
        });
    });

    it('provides a default auto-dismiss duration for snackbars', () => {
        const defaults: MatSnackBarConfig = TestBed.inject(MAT_SNACK_BAR_DEFAULT_OPTIONS);
        expect(defaults).toBeTruthy();
        expect(defaults.duration).toBe(5000);
    });
});
