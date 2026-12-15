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

import { Component, Inject } from '@angular/core';
import { MatLegacyDialogRef as MatDialogRef,
    MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA } from '@angular/material/legacy-dialog';

export interface FilesMoveDialogParams {
    currentPath: string;
    action: 'move' | 'copy';
    count: number;
}

@Component({
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'files-move-dialog',
    templateUrl: 'files-move-dialog.component.html',
    styleUrls: ['files-move-dialog.component.scss'],
})
// eslint-disable-next-line @angular-eslint/component-class-suffix
export class FilesMoveDialogComponent {
    // no default destination: the user must pick one explicitly
    destination: string = null;

    constructor(
        @Inject(MAT_DIALOG_DATA) public params: FilesMoveDialogParams,
        public dialogRef: MatDialogRef<FilesMoveDialogComponent>,
    ) { }

    isValidDestination(): boolean {
        return !!this.destination && this.destination !== this.params.currentPath;
    }

    navigate(path: string): void {
        this.destination = path;
    }

    cancel(): void {
        this.dialogRef.close();
    }

    confirmSelection(): void {
        if (!this.isValidDestination()) {
            return;
        }
        this.dialogRef.close(this.destination);
    }
}
