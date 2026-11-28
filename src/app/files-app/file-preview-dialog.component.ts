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

import { ChangeDetectorRef, Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { MatLegacyDialogRef as MatDialogRef,
    MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA } from '@angular/material/legacy-dialog';

import { FileStorageService } from './files-storage.service';
import { FileEntry, formatBytes, previewKindFor } from './files.model';

const MAX_TEXT_PREVIEW_CHARS = 200000;

@Component({
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'file-preview-dialog',
    templateUrl: 'file-preview-dialog.component.html',
    styleUrls: ['file-preview-dialog.component.scss'],
})
// eslint-disable-next-line @angular-eslint/component-class-suffix
export class FilePreviewDialogComponent implements OnInit, OnDestroy {
    kind: 'image' | 'pdf' | 'text' | 'none';
    loading = false;
    error: string = null;
    safeUrl: SafeResourceUrl = null;
    textContent: string = null;
    truncated = false;

    private objectUrl: string = null;

    constructor(
        @Inject(MAT_DIALOG_DATA) public entry: FileEntry,
        public dialogRef: MatDialogRef<FilePreviewDialogComponent>,
        private files: FileStorageService,
        private sanitizer: DomSanitizer,
        private cdr: ChangeDetectorRef,
    ) {
        this.kind = previewKindFor(entry.name);
    }

    ngOnInit(): void {
        if (this.kind === 'none') {
            return;
        }
        this.loading = true;
        this.files.blob(this.entry.path).subscribe({
            next: (blob) => {
                this.loading = false;
                if (this.kind === 'text') {
                    blob.text().then((text) => {
                        this.truncated = text.length > MAX_TEXT_PREVIEW_CHARS;
                        this.textContent = text.substring(0, MAX_TEXT_PREVIEW_CHARS);
                        // Blob.text() resolves outside Angular's zone, so trigger
                        // change detection manually once the contents arrive
                        this.cdr.detectChanges();
                    }, () => {
                        this.error = 'Could not read the file contents';
                        this.cdr.detectChanges();
                    });
                } else {
                    // previewed content is never executed: images render through
                    // an <img> element and PDFs through a fully sandboxed frame
                    this.objectUrl = URL.createObjectURL(blob);
                    this.safeUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl);
                }
            },
            error: () => {
                this.loading = false;
                this.error = 'Could not load the file for preview';
            },
        });
    }

    ngOnDestroy(): void {
        if (this.objectUrl) {
            URL.revokeObjectURL(this.objectUrl);
        }
    }

    downloadUrl(): string {
        return this.files.downloadUrl(this.entry.path);
    }

    formatSize(): string {
        return formatBytes(this.entry.size);
    }
}
