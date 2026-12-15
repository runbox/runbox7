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
import { Subscription } from 'rxjs';
import { MatLegacyDialogRef as MatDialogRef,
    MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA } from '@angular/material/legacy-dialog';

import { FileStorageService } from './files-storage.service';
import { FileEntry, formatBytes, previewKindFor } from './files.model';
import { SNIFF_SAMPLE_BYTES, validatePreviewContent } from './files-content-validation';

// Hard caps applied *before* fetching, so a preview never pulls down an entire
// arbitrarily-large file just to render a thumbnail or a text snippet.
const MAX_INLINE_PREVIEW_BYTES = 5 * 1024 * 1024;
const MAX_TEXT_PREVIEW_BYTES = 300000;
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
    tooLarge = false;
    safeUrl: SafeResourceUrl = null;
    textContent: string = null;
    truncated = false;
    // Audit finding 4: the response arrived within the documented limits but
    // its BYTES do not match what the file claims (e.g. a `x.txt` holding
    // arbitrary binary). Rendering is refused; download stays offered.
    contentMismatch = false;

    private objectUrl: string = null;
    private subscription: Subscription = null;
    private destroyed = false;

    constructor(
        @Inject(MAT_DIALOG_DATA) public entry: FileEntry,
        public dialogRef: MatDialogRef<FilePreviewDialogComponent>,
        private files: FileStorageService,
        private sanitizer: DomSanitizer,
        private cdr: ChangeDetectorRef,
    ) {
        this.kind = previewKindFor(entry.name);
    }

    private byteCap(): number {
        return this.kind === 'text' ? MAX_TEXT_PREVIEW_BYTES : MAX_INLINE_PREVIEW_BYTES;
    }

    ngOnInit(): void {
        if (this.kind === 'none') {
            return;
        }
        // Oversized files fall back to download without any transfer at all.
        if (this.entry.size > this.byteCap()) {
            this.tooLarge = true;
            return;
        }
        this.loading = true;
        this.subscription = this.files.previewBlob(this.entry.path, this.byteCap()).subscribe({
            next: (blob) => {
                if (this.destroyed) {
                    return;
                }
                this.loading = false;
                if (blob.size > this.byteCap()) {
                    // A compliant (or Range-capable) backend stops at the
                    // cap. If it sent MORE than the documented preview
                    // budget, refuse to render the oversized response rather
                    // than trusting it into the view.
                    this.tooLarge = true;
                    return;
                }
                const hitCap = blob.size >= this.byteCap();
                // Audit finding 4: never trust the filename or the response
                // status alone -- sniff the leading bytes before drawing
                // anything. blob.type is only what the server CLAIMED; the
                // verdict is decided by the bytes themselves.
                blob.slice(0, SNIFF_SAMPLE_BYTES).arrayBuffer().then((buffer) => {
                    if (this.destroyed) {
                        return;
                    }
                    // kind === 'none' never reaches validation (no fetch),
                    // so the cast to the validated-kind union is safe here.
                    const verdict = validatePreviewContent(
                        this.kind as 'text' | 'image' | 'pdf',
                        blob.type || null, new Uint8Array(buffer));
                    if (verdict === null) {
                        this.contentMismatch = true;
                        this.cdr.detectChanges();
                        return;
                    }
                    this.render(blob, hitCap);
                }, () => {
                    if (this.destroyed) {
                        return;
                    }
                    this.contentMismatch = true;
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                if (this.destroyed) {
                    return;
                }
                this.loading = false;
                this.error = 'Could not load the file for preview';
            },
        });
    }

    private render(blob: Blob, hitCap: boolean): void {
        if (this.kind === 'text') {
            blob.text().then((text) => {
                if (this.destroyed) {
                    return;
                }
                this.truncated = hitCap || text.length > MAX_TEXT_PREVIEW_CHARS;
                this.textContent = text.substring(0, MAX_TEXT_PREVIEW_CHARS);
                // Blob.text() resolves outside Angular's zone, so trigger
                // change detection manually once the contents arrive.
                this.cdr.detectChanges();
            }, () => {
                if (this.destroyed) {
                    return;
                }
                this.error = 'Could not read the file contents';
                this.cdr.detectChanges();
            });
        } else {
            // previewed content is never executed: images render through
            // an <img> element and PDFs through a fully sandboxed frame
            this.objectUrl = URL.createObjectURL(blob);
            this.safeUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl);
        }
    }

    ngOnDestroy(): void {
        this.destroyed = true;
        this.subscription?.unsubscribe();
        if (this.objectUrl) {
            URL.revokeObjectURL(this.objectUrl);
            this.objectUrl = null;
        }
    }

    downloadUrl(): string {
        return this.files.downloadUrl(this.entry.path);
    }

    formatSize(): string {
        return formatBytes(this.entry.size);
    }
}
