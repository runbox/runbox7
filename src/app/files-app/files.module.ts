// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2018 Runbox Solutions AS (runbox.com).
//
// This file is part of Runbox 7.
//
// Runbox 7 is free software: You can redistribute it and/or modify it
// under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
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
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

import { MatIconModule } from '@angular/material/icon';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatSortModule } from '@angular/material/sort';
import { MatTreeModule } from '@angular/material/tree';

import { MatLegacyButtonModule as MatButtonModule } from '@angular/material/legacy-button';
import { MatLegacyCheckboxModule as MatCheckboxModule } from '@angular/material/legacy-checkbox';
import { MatLegacyDialogModule as MatDialogModule } from '@angular/material/legacy-dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatLegacyFormFieldModule as MatFormFieldModule } from '@angular/material/legacy-form-field';
import { MatLegacyInputModule as MatInputModule } from '@angular/material/legacy-input';
import { MatLegacyListModule as MatListModule } from '@angular/material/legacy-list';
import { MatLegacyMenuModule as MatMenuModule } from '@angular/material/legacy-menu';
import { MatLegacyPaginatorModule as MatPaginatorModule } from '@angular/material/legacy-paginator';
import { MatLegacyProgressBarModule as MatProgressBarModule } from '@angular/material/legacy-progress-bar';
import { MatLegacySnackBarModule as MatSnackBarModule } from '@angular/material/legacy-snack-bar';
import { MatLegacyTableModule as MatTableModule } from '@angular/material/legacy-table';
import { MatLegacyTooltipModule as MatTooltipModule } from '@angular/material/legacy-tooltip';

import { MenuModule } from '../menu/menu.module';
import { DialogModule } from '../dialog/dialog.module';

import { FilesAppComponent } from './files-app.component';
import { FilesAvailabilityGuard } from './files-availability.guard';
import { FilesLegacyLandingComponent } from './files-legacy-landing.component';
import { FilesDeskComponent } from './files-desk.component';
import { FolderTreeComponent } from './folder-tree.component';
import { FilePreviewDialogComponent } from './file-preview-dialog.component';
import { FilesMoveDialogComponent } from './files-move-dialog.component';

@NgModule({
    declarations: [
        FilesAppComponent,
        FilesLegacyLandingComponent,
        FilesDeskComponent,
        FolderTreeComponent,
        FilePreviewDialogComponent,
        FilesMoveDialogComponent,
    ],
    imports: [
        CommonModule,
        FormsModule,
        MatIconModule,
        MatSidenavModule,
        MatSortModule,
        MatTreeModule,
        MatButtonModule,
        MatCheckboxModule,
        MatDialogModule,
        MatDividerModule,
        MatFormFieldModule,
        MatInputModule,
        MatListModule,
        MatMenuModule,
        MatPaginatorModule,
        MatProgressBarModule,
        MatSnackBarModule,
        MatTableModule,
        MatTooltipModule,
        MenuModule,
        DialogModule,
        RouterModule.forChild([
            {
                // Capability gate (audit finding 3): direct navigation to
                // /files must not activate the native module unless the
                // backend serves the Files REST contract. The guard covers
                // ONLY this native child, and redirects once to the sibling
                // 'legacy' landing below (never guarded) -> no loop.
                path: '',
                component: FilesAppComponent,
                canActivate: [FilesAvailabilityGuard],
            },
            {
                path: 'legacy',
                component: FilesLegacyLandingComponent,
            },
        ]),
    ],
    exports: [],
    providers: [],
    bootstrap: []
})
export class FilesModule { }
