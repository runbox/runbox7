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

import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import { MatLegacyButtonModule as MatButtonModule } from '@angular/material/legacy-button';
import { MatLegacyCheckboxModule as MatCheckboxModule } from '@angular/material/legacy-checkbox';
import { MatLegacyDialogModule as MatDialogModule } from '@angular/material/legacy-dialog';
import { MatLegacyDialogRef as MatDialogRef } from '@angular/material/legacy-dialog';
import { MatLegacyPaginatorModule as MatPaginatorModule, LegacyPageEvent as PageEvent } from '@angular/material/legacy-paginator';
import { MatLegacyProgressBarModule as MatProgressBarModule } from '@angular/material/legacy-progress-bar';
import { MatLegacyTableModule as MatTableModule } from '@angular/material/legacy-table';

import { FileStorageService } from './files-storage.service';
import { FileEntry, formatBytes } from './files.model';

// Dialog reused by the composer to pick existing Files storage entries
// and attach them to a draft without downloading them first.
@Component({
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'files-attach-dialog',
    templateUrl: 'files-attach-dialog.component.html',
    styleUrls: ['files-attach-dialog.component.scss'],
    // Standalone so the composer can lazily open it without importing the
    // whole Files feature module (and its routing) into the compose chunk.
    standalone: true,
    imports: [
        CommonModule,
        MatIconModule,
        MatButtonModule,
        MatCheckboxModule,
        MatDialogModule,
        MatPaginatorModule,
        MatProgressBarModule,
        MatTableModule,
    ],
})
// eslint-disable-next-line @angular-eslint/component-class-suffix
export class FilesAttachDialogComponent implements OnInit, OnDestroy {
    path = '/';
    entries: FileEntry[] = [];
    total = 0;
    page = 0;
    pageSize = 25;
    loading = false;
    error: string = null;
    search = '';
    // Keep the actual FileEntry objects (keyed by path) rather than bare paths,
    // so a selection made in one folder or on one page survives navigating away
    // and can still be attached later. The count shown and the entries returned
    // to the composer are therefore always the same set.
    selection = new Map<string, FileEntry>();
    fmt = formatBytes;

    private listSubscription: Subscription = null;
    private destroyed = false;

    constructor(
        public dialogRef: MatDialogRef<FilesAttachDialogComponent>,
        private files: FileStorageService,
    ) { }

    ngOnInit(): void {
        this.reload();
    }

    ngOnDestroy(): void {
        this.destroyed = true;
        this.listSubscription?.unsubscribe();
    }

    get pathSegments(): { name: string, path: string }[] {
        const segments: { name: string, path: string }[] = [];
        let current = '';
        for (const part of this.path.split('/')) {
            if (!part) {
                continue;
            }
            current += '/' + part;
            segments.push({ name: part, path: current });
        }
        return segments;
    }

    reload(): void {
        if (this.destroyed) {
            return;
        }
        this.loading = true;
        this.error = null;
        // Cancel the previous listing so a late response for an old folder or
        // page cannot overwrite the one the user is now looking at.
        this.listSubscription?.unsubscribe();
        this.listSubscription = this.files.list(this.path, {
            offset: this.page * this.pageSize,
            limit: this.pageSize,
            search: this.search || undefined,
        }).subscribe({
            next: (result) => {
                if (this.destroyed) {
                    return;
                }
                this.entries = result.entries;
                this.total = result.total;
                this.loading = false;
            },
            error: (err) => {
                if (this.destroyed) {
                    return;
                }
                this.entries = [];
                this.error = err.userMessage;
                this.loading = false;
            },
        });
    }

    navigate(path: string): void {
        this.path = path;
        this.page = 0;
        this.reload();
    }

    // Audit finding 2 (attach picker variant): the paginator PageEvent also
    // carries pageSize -- it used to be discarded, so switching 25/50/100 kept
    // requesting 25 rows. Apply the size, re-clamp the page against the
    // current total, and refuse to overlap folder requests in flight.
    onPage(pageEvent: PageEvent): void {
        if (typeof pageEvent.pageSize === 'number' && pageEvent.pageSize > 0
            && pageEvent.pageSize !== this.pageSize) {
            this.pageSize = pageEvent.pageSize;
        }
        if (typeof pageEvent.pageIndex === 'number') {
            this.page = pageEvent.pageIndex;
        }
        const last = this.total > 0 ? Math.floor((this.total - 1) / this.pageSize) : 0;
        this.page = Math.max(0, Math.min(this.page, last));
        if (this.loading) {
            return;
        }
        this.reload();
    }

    isDirectory(entry: FileEntry): boolean {
        return entry.type === 'directory';
    }

    rowClick(entry: FileEntry): void {
        if (this.isDirectory(entry)) {
            this.navigate(entry.path);
        } else {
            this.toggleSelected(entry, !this.selection.has(entry.path));
        }
    }

    toggleSelected(entry: FileEntry, checked: boolean): void {
        if (checked) {
            this.selection.set(entry.path, entry);
        } else {
            this.selection.delete(entry.path);
        }
    }

    selectedEntries(): FileEntry[] {
        return Array.from(this.selection.values());
    }

    attach(): void {
        this.dialogRef.close(this.selectedEntries());
    }

    cancel(): void {
        this.dialogRef.close();
    }
}
