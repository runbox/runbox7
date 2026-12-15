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

import {
    Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild,
} from '@angular/core';
import { MatLegacyDialog as MatDialog } from '@angular/material/legacy-dialog';
import { MatLegacyPaginator as MatPaginator } from '@angular/material/legacy-paginator';
import { MatLegacySnackBar as MatSnackBar } from '@angular/material/legacy-snack-bar';
import { MatSort } from '@angular/material/sort';
import { HttpEventType } from '@angular/common/http';
import { Subscription, Subject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';

import { ConfirmDialog } from '../dialog/confirmdialog.component';
import { SimpleInputDialog, SimpleInputDialogParams } from '../dialog/simpleinput.dialog';
import { FileStorageService } from './files-storage.service';
import { FilePreviewDialogComponent } from './file-preview-dialog.component';
import { FilesMoveDialogComponent } from './files-move-dialog.component';
import { FilesChangesService } from './files-changes.service';
import {
    FileEntry, FileQuota, FileStorageError, baseNameOf, formatBytes, joinPath, previewKindFor,
} from './files.model';

export interface UploadTask {
    id: number;
    file: File;
    name: string;
    size: number;
    // Directory this upload was queued for, captured immutably at creation so
    // navigating away cannot redirect a still-queued task to the new folder.
    destination: string;
    state: 'queued' | 'uploading' | 'done' | 'error' | 'cancelled';
    progress: number;
    message?: string;
    sub?: Subscription;
}

export interface Crumb {
    name: string;
    path: string;
}

const MAX_PARALLEL_UPLOADS = 4;

@Component({
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'files-desk',
    templateUrl: 'files-desk.component.html',
    styleUrls: ['files-desk.component.scss'],
})
export class FilesDeskComponent implements OnChanges, OnDestroy {
    @Input() path = '/';
    @Output() pathChange = new EventEmitter<string>();

    @ViewChild(MatSort, { static: false }) set sort(sort: MatSort) {
        if (sort) {
            this.subscriptions.add(sort.sortChange.subscribe(() => {
                this.sortField = sort.active === 'size' ? 'size' : sort.active === 'modified' ? 'mtime' : 'name';
                this.sortOrder = sort.direction === 'desc' ? 'desc' : 'asc';
                this.page = 0;
                this.reload();
            }));
        }
    }
    // Exposed read-only so tests (and callers) can reach the widget instance.
    get paginatorWidget(): MatPaginator { return this._paginator; }
    private _paginator: MatPaginator = null;
    @ViewChild(MatPaginator, { static: false }) set paginator(paginator: MatPaginator) {
        this._paginator = paginator;
        if (this.paginatorSubscription) {
            this.paginatorSubscription.unsubscribe();
        }
        if (paginator) {
            // The legacy paginator exposes its clicks as an EventEmitter<PageEvent>;
            // subscribing directly avoids binding a DOM handler in the template.
            // A PageEvent carries BOTH pageIndex and pageSize. Ignoring the
            // pageSize (the previous behaviour) left the component querying
            // with the old limit, so switching 25 -> 100 visibly did nothing.
            this.paginatorSubscription = paginator.page.subscribe((pageEvent) => {
                if (typeof pageEvent.pageSize === 'number' && pageEvent.pageSize > 0
                    && pageEvent.pageSize !== this.pageSize) {
                    this.pageSize = pageEvent.pageSize;
                }
                if (typeof pageEvent.pageIndex === 'number') {
                    this.page = pageEvent.pageIndex;
                }
                // With a coarser page size the old page index may point past the
                // end of the collection (page 9 at 25 rows is page 2 at 100 rows
                // on 225 rows). Clamp before computing the offset.
                this.page = FilesDeskComponent.clampPage(this.page, this.total, this.pageSize);
                // Keep the widget showing the page and size we actually
                // requested with, even after a clamp.
                if (paginator.pageIndex !== this.page) {
                    paginator.pageIndex = this.page;
                }
                if (paginator.pageSize !== this.pageSize) {
                    paginator.pageSize = this.pageSize;
                }
                this.reload();
            });
        }
    }
    /** Largest valid 0-based page index for `total` rows at `pageSize`. */
    static clampPage(page: number, total: number, pageSize: number): number {
        if (total <= 0) {
            return 0;
        }
        const last = Math.floor((total - 1) / pageSize);
        return Math.max(0, Math.min(page, last));
    }
    private paginatorSubscription: Subscription = null;

    // True while a folder/page listing request is in flight: rows currently on
    // screen belong to the PREVIOUS request and must not stay interactive, or a
    // click would act on state the pending response is about to replace.
    pendingNavigation = false;
    entries: FileEntry[] = [];
    total = 0;
    page = 0;
    pageSize = 25;
    loading = false;
    error: string = null;
    search = '';
    searchInput = new Subject<string>();
    selection = new Set<string>();
    uploads: UploadTask[] = [];
    dragging = false;
    quota: FileQuota = null;
    displayedColumns = ['select', 'name', 'size', 'modified', 'actions'];
    sortField: 'name' | 'size' | 'mtime' = 'name';
    sortOrder: 'asc' | 'desc' = 'asc';
    fmt = formatBytes;

    private uploadCounter = 0;
    private reloadTimer: ReturnType<typeof setTimeout> = null;
    private subscriptions = new Subscription();
    // Tracked so a new request cancels the previous in-flight one: without this,
    // a slow response for an old folder could land after a newer one and clobber
    // it during rapid navigation / search / sorting.
    private listSubscription: Subscription = null;
    private quotaSubscription: Subscription = null;
    private destroyed = false;

    constructor(
        private files: FileStorageService,
        private dialog: MatDialog,
        private snackbar: MatSnackBar,
        private changes: FilesChangesService,
    ) {
        this.subscriptions.add(
            this.searchInput.pipe(debounceTime(400)).subscribe((value: string) => {
                this.search = value;
                this.page = 0;
                this.reload();
            }),
        );
    }

    ngOnChanges(changes: SimpleChanges): void {
        if (changes.path) {
            this.selection.clear();
            this.page = 0;
            this.reload();
        }
    }

    ngOnDestroy(): void {
        this.destroyed = true;
        this.uploads.forEach((task) => task.sub?.unsubscribe());
        this.listSubscription?.unsubscribe();
        this.quotaSubscription?.unsubscribe();
        this.subscriptions.unsubscribe();
        if (this.reloadTimer) {
            clearTimeout(this.reloadTimer);
            this.reloadTimer = null;
        }
    }

    get pathSegments(): Crumb[] {
        const segments: Crumb[] = [];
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
        // Cancel any earlier in-flight listing before starting a new one so an
        // out-of-order response can never overwrite the current folder.
        this.listSubscription?.unsubscribe();
        // A delete (or an external change) can empty the tail of the last page
        // while the user stands on it; re-clamp before building the offset so
        // the desk never requests an offset beyond what is left.
        this.page = FilesDeskComponent.clampPage(this.page, this.total, this.pageSize);
        this.pendingNavigation = true;
        this.listSubscription = this.files.list(this.path, {
            offset: this.page * this.pageSize,
            limit: this.pageSize,
            search: this.search || undefined,
            sort: this.sortField,
            order: this.sortOrder,
        }).subscribe({
            next: (result) => {
                if (this.destroyed) {
                    return;
                }
                // The response carries the CURRENT total: if the collection
                // shrank (a delete elsewhere, on the last page) while this
                // request was in flight, clamp our page to what still exists
                // before committing it, and refetch if the offset is gone.
                const clamped = FilesDeskComponent.clampPage(this.page, result.total, this.pageSize);
                if (clamped !== this.page) {
                    this.page = clamped;
                    if (this._paginator && this._paginator.pageIndex !== clamped) {
                        this._paginator.pageIndex = clamped;
                    }
                    this.pendingNavigation = false;
                    this.reload();
                    return;
                }
                this.entries = result.entries;
                this.total = result.total;
                this.loading = false;
                this.pendingNavigation = false;
            },
            error: (err: FileStorageError) => {
                if (this.destroyed) {
                    return;
                }
                this.entries = [];
                this.total = 0;
                this.error = err.userMessage;
                this.pendingNavigation = false;
                this.loading = false;
            },
        });
        this.quotaSubscription?.unsubscribe();
        this.quotaSubscription = this.files.quota().subscribe({
            next: (quota) => this.quota = quota,
            error: () => this.quota = null,
        });
    }

    navigate(path: string): void {
        this.search = '';
        this.searchInput.next('');
        if (path !== this.path) {
            this.pathChange.emit(path);
        } else {
            this.reload();
        }
    }

    clearSearch(): void {
        this.search = '';
        this.searchInput.next('');
    }

    isDirectory(entry: FileEntry): boolean {
        return entry.type === 'directory';
    }

    trackByPath(index: number, entry: FileEntry): string {
        return entry.path;
    }

    formatSize(entry: FileEntry): string {
        return this.isDirectory(entry) ? '-' : formatBytes(entry.size);
    }

    rowClick(entry: FileEntry): void {
        // While a listing request is in flight the visible rows are from the
        // PREVIOUS response; navigating/opening them would race the pending
        // update (audit F2: stale rows must not stay interactive).
        if (this.pendingNavigation) {
            return;
        }
        if (this.isDirectory(entry)) {
            this.navigate(entry.path);
        } else {
            this.openFile(entry);
        }
    }

    openFile(entry: FileEntry): void {
        if (previewKindFor(entry.name) !== 'none') {
            this.preview(entry);
        } else {
            this.download(entry);
        }
    }

    toggleSelected(entry: FileEntry, checked: boolean): void {
        if (this.pendingNavigation) {
            return;
        }
        if (checked) {
            this.selection.add(entry.path);
        } else {
            this.selection.delete(entry.path);
        }
    }

    toggleAllSelected(checked: boolean): void {
        for (const entry of this.entries) {
            if (checked) {
                this.selection.add(entry.path);
            } else {
                this.selection.delete(entry.path);
            }
        }
    }

    allSelected(): boolean {
        return this.entries.length > 0 && this.entries.every((entry) => this.selection.has(entry.path));
    }

    selectedPaths(): string[] {
        return Array.from(this.selection);
    }

    clearSelection(): void {
        this.selection.clear();
    }

    download(entry: FileEntry): void {
        const anchor = document.createElement('a');
        anchor.href = this.files.downloadUrl(entry.path);
        anchor.download = entry.name;
        anchor.click();
    }

    preview(entry: FileEntry): void {
        this.dialog.open(FilePreviewDialogComponent, {
            data: entry,
            width: 'min(90vw, 900px)',
            maxHeight: '90vh',
        });
    }

    createFolder(): void {
        const ref = this.dialog.open(SimpleInputDialog, {
            data: new SimpleInputDialogParams(
                'New folder', 'Folder name:', 'My Documents',
                (value) => !!value && this.isValidName(value),
            ),
        });
        ref.afterClosed().subscribe((name: string) => {
            if (!name) {
                return;
            }
            this.files.mkdir(joinPath(this.path, name)).subscribe({
                next: () => {
                    this.reload();
                    this.changes.notifyChange();
                },
                error: (err: FileStorageError) => this.reportError(err.userMessage),
            });
        });
    }

    rename(entry: FileEntry): void {
        const ref = this.dialog.open(SimpleInputDialog, {
            data: new SimpleInputDialogParams(
                'Rename "' + entry.name + '"', 'New name:', entry.name,
                (value) => !!value && value !== entry.name && this.isValidName(value),
            ),
        });
        ref.afterClosed().subscribe((name: string) => {
            if (!name) {
                return;
            }
            this.files.rename(entry.path, name).subscribe({
                next: () => {
                    this.reload();
                    this.changes.notifyChange();
                },
                error: (err: FileStorageError) => this.reportError(err.userMessage),
            });
        });
    }

    moveSelectionTo(destination: string): void {
        this.files.move(this.selectedPaths(), destination).subscribe({
            next: () => {
                this.selection.clear();
                this.reload();
                this.changes.notifyChange();
            },
            error: (err: FileStorageError) => this.reportError(err.userMessage),
        });
    }

    copySelectionTo(destination: string): void {
        this.files.copy(this.selectedPaths(), destination).subscribe({
            next: () => {
                this.reload();
                this.changes.notifyChange();
            },
            error: (err: FileStorageError) => this.reportError(err.userMessage),
        });
    }

    openMoveDialog(copy: boolean): void {
        const ref = this.dialog.open(FilesMoveDialogComponent, {
            data: { currentPath: this.path, action: copy ? 'copy' : 'move', count: this.selection.size },
            width: 'min(90vw, 450px)',
        });
        ref.afterClosed().subscribe((destination: string) => {
            if (!destination) {
                return;
            }
            if (copy) {
                this.copySelectionTo(destination);
            } else {
                this.moveSelectionTo(destination);
            }
        });
    }

    // Batch delete acts on the entire persisted selection (across pages), the
    // same set Move/Copy operate on, so the three bulk actions are consistent.
    deleteSelected(): void {
        this.removePaths(this.selectedPaths());
    }

    confirmDelete(entries: FileEntry[]): void {
        this.removePaths(entries.map((entry) => entry.path));
    }

    private removePaths(paths: string[]): void {
        if (paths.length === 0) {
            return;
        }
        const ref = this.dialog.open(ConfirmDialog);
        ref.componentInstance.title = paths.length === 1
            ? 'Delete "' + baseNameOf(paths[0]) + '"?' : 'Delete ' + paths.length + ' items?';
        ref.componentInstance.question = 'Deleted files cannot be recovered.';
        ref.componentInstance.yesOptionTitle = 'Delete';
        ref.componentInstance.noOptionTitle = 'Cancel';
        ref.afterClosed().subscribe((confirmed: boolean) => {
            if (!confirmed) {
                return;
            }
            this.files.remove(paths).subscribe({
                next: () => {
                    for (const path of paths) {
                        this.selection.delete(path);
                    }
                    this.reload();
                    this.changes.notifyChange();
                },
                error: (err: FileStorageError) => this.reportError(err.userMessage),
            });
        });
    }

    moveOne(entry: FileEntry): void {
        this.selection.clear();
        this.selection.add(entry.path);
        this.openMoveDialog(false);
    }

    copyOne(entry: FileEntry): void {
        this.selection.clear();
        this.selection.add(entry.path);
        this.openMoveDialog(true);
    }

    uploadClicked(): void {
        document.getElementById('filesUploadInput')?.click();
    }

    onFilesUploaded(event: Event): void {
        const input = event.target as HTMLInputElement;
        this.uploadFiles(Array.from(input.files));
        input.value = '';
    }

    uploadFiles(files: File[]): void {
        if (files.length === 0) {
            return;
        }
        // Snapshot the destination once, so every file in this batch lands in
        // the folder the user was looking at even if they navigate away while
        // earlier files in the batch are still queued.
        const destination = this.path;
        for (const file of files) {
            this.uploads.push({
                id: this.uploadCounter++,
                file,
                name: file.name,
                size: file.size,
                destination,
                state: 'queued',
                progress: 0,
            });
        }
        this.pumpUploadQueue();
    }

    private pumpUploadQueue(): void {
        if (this.destroyed) {
            return;
        }
        while (this.uploads.filter((task) => task.state === 'uploading').length < MAX_PARALLEL_UPLOADS) {
            const next = this.uploads.find((task) => task.state === 'queued');
            if (!next) {
                break;
            }
            this.startUpload(next);
        }
    }

    private startUpload(task: UploadTask): void {
        task.state = 'uploading';
        task.sub = this.files.upload(task.destination, task.file).subscribe({
            next: (event) => {
                if (event.type === HttpEventType.UploadProgress && event.total) {
                    task.progress = Math.round(100 * event.loaded / event.total);
                }
            },
            error: (err: FileStorageError) => {
                task.state = 'error';
                task.message = err.userMessage;
                // A slot just freed up: start the next queued upload, and only
                // then refresh the folder listing.
                this.pumpUploadQueue();
                this.scheduleReload();
            },
            complete: () => {
                task.state = 'done';
                task.progress = 100;
                this.pumpUploadQueue();
                this.scheduleReload();
                this.changes.notifyChange();
            },
        });
    }

    cancelUpload(task: UploadTask): void {
        task.sub?.unsubscribe();
        task.state = 'cancelled';
        task.message = 'Cancelled';
        // The slot is free NOW: start the next queued upload immediately
        // instead of idling until the cancelled row is dropped below.
        this.pumpUploadQueue();
        this.dropTaskLater(task);
    }

    private dropTaskLater(task: UploadTask): void {
        setTimeout(() => {
            if (this.destroyed) {
                return;
            }
            const idx = this.uploads.indexOf(task);
            if (idx >= 0) {
                this.uploads.splice(idx, 1);
            }
            this.pumpUploadQueue();
        }, 2000);
    }

    private scheduleReload(): void {
        if (this.destroyed) {
            return;
        }
        if (this.reloadTimer) {
            clearTimeout(this.reloadTimer);
        }
        this.reloadTimer = setTimeout(() => this.reload(), 500);
    }

    onDragOver(event: DragEvent): void {
        event.preventDefault();
        this.dragging = true;
    }

    onDragLeave(event: DragEvent): void {
        const to = event.relatedTarget as Node;
        if (!(event.currentTarget as Node).contains(to)) {
            this.dragging = false;
        }
    }

    onDrop(event: DragEvent): void {
        event.preventDefault();
        this.dragging = false;
        this.uploadFiles(Array.from(event.dataTransfer.files));
    }

    isValidName(name: string): boolean {
        return name.indexOf('/') < 0 && name !== '.' && name !== '..' && name.length < 200;
    }

    reportError(message: string): void {
        this.snackbar.open(message, 'Dismiss', { duration: 8000 });
    }
}
