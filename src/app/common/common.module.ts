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

import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatLegacyProgressSpinnerModule as MatProgressSpinnerModule } from '@angular/material/legacy-progress-spinner';
import { RouterModule } from '@angular/router';

import { RunboxContactSupportComponent } from './contact-support.component';
import { RunboxContactSupportSnackBar, RunboxContactSupportSnackBarContent } from './contact-support-snackbar.component';
import { RunboxLoadingComponent } from './loading.component';
import { BackgroundActivityIndicatorComponent } from './background-activity-indicator.component';
import { UsageReportsService } from './usage-reports.service';
import {
    MAT_LEGACY_SNACK_BAR_DEFAULT_OPTIONS as MAT_SNACK_BAR_DEFAULT_OPTIONS,
} from '@angular/material/legacy-snack-bar';

@NgModule({
    imports: [
        CommonModule,
        RouterModule.forChild([]),
        MatProgressSpinnerModule,
    ],
    declarations: [
        BackgroundActivityIndicatorComponent,
        RunboxContactSupportComponent,
        RunboxContactSupportSnackBarContent,
        RunboxLoadingComponent,
    ],
    exports: [
        BackgroundActivityIndicatorComponent,
        RunboxContactSupportComponent,
        RunboxLoadingComponent,
    ],
    providers: [
        UsageReportsService,
        RunboxContactSupportSnackBar,
        // Action messages auto-dismiss by default; explicit durations
        // at call sites still override this (#2032).
        { provide: MAT_SNACK_BAR_DEFAULT_OPTIONS, useValue: { duration: 5000 } },
    ],
})
export class RunboxCommonModule {

}
