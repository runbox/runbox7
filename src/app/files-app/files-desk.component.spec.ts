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

import { STUB_MAT_ICON_REGISTRY } from './files-test-icon-registry';

import { TestBed, ComponentFixture, fakeAsync, tick } from '@angular/core/testing';
import { ApplicationRef } from '@angular/core';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { HttpEvent, HttpEventType } from '@angular/common/http';
import { Observable, Subject, of, throwError } from 'rxjs';

import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSortModule, MatSortHeader } from '@angular/material/sort';
import { MatLegacyButtonModule as MatButtonModule } from '@angular/material/legacy-button';
import { MatLegacyCheckboxModule as MatCheckboxModule } from '@angular/material/legacy-checkbox';
import { MatLegacyFormFieldModule as MatFormFieldModule } from '@angular/material/legacy-form-field';
import { MatLegacyInputModule as MatInputModule } from '@angular/material/legacy-input';
import { MatLegacyMenuModule as MatMenuModule } from '@angular/material/legacy-menu';
import { MatLegacyPaginatorModule as MatPaginatorModule } from '@angular/material/legacy-paginator';
import { MatLegacyProgressBarModule as MatProgressBarModule } from '@angular/material/legacy-progress-bar';
import { MatLegacySnackBarModule as MatSnackBarModule } from '@angular/material/legacy-snack-bar';
import { MatLegacyTableModule as MatTableModule } from '@angular/material/legacy-table';
import { MatLegacyTooltipModule as MatTooltipModule } from '@angular/material/legacy-tooltip';
import { MatLegacyDialog as MatDialog } from '@angular/material/legacy-dialog';

import { DialogModule } from '../dialog/dialog.module';
import { FilesDeskComponent } from './files-desk.component';
import { FileStorageService } from './files-storage.service';
import { FileEntry, FileListOptions, FileStorageError } from './files.model';

class MockFileStorageService {
    listCalls: { path: string, options: FileListOptions }[] = [];
    listSubjects: Subject<any>[] = [];
    listManual = false;
    entries: FileEntry[] = [];
    totalOverride: number = null;
    listError: string = null;
    quotaResult = { used: 1024, quota: 10485760 };
    uploadCalls: { path: string, file: File }[] = [];
    uploadSubjects: Subject<HttpEvent<unknown>>[] = [];
    removed: string[][] = [];
    renamed: { path: string, newName: string }[] = [];
    madeFolders: string[] = [];
    moved: { paths: string[], destination: string }[] = [];
    copied: { paths: string[], destination: string }[] = [];

    list(path: string, options: FileListOptions): Observable<any> {
        this.listCalls.push({ path, options });
        if (this.listManual) {
            const subject = new Subject<any>();
            this.listSubjects.push(subject);
            return subject;
        }
        if (this.listError) {
            return throwError(() => new FileStorageError(this.listError));
        }
        const total = this.totalOverride !== null ? this.totalOverride : this.entries.length;
        return of({ path, entries: this.entries, total, offset: options.offset, limit: options.limit });
    }

    quota(): Observable<any> {
        return of(this.quotaResult);
    }

    // Each upload gets its own stream, exactly like the real HttpClient request:
    // finishing one upload frees a slot and must let the next queued task start.
    upload(path: string, file: File): Observable<HttpEvent<unknown>> {
        this.uploadCalls.push({ path, file });
        const subject = new Subject<HttpEvent<unknown>>();
        this.uploadSubjects.push(subject);
        return subject;
    }

    progressUpload(i: number, loaded: number, total: number): void {
        this.uploadSubjects[i].next({ type: HttpEventType.UploadProgress, loaded, total });
    }
    completeUpload(i: number): void {
        this.uploadSubjects[i].complete();
    }
    errorUpload(i: number, message: string): void {
        this.uploadSubjects[i].error(new FileStorageError(message));
    }

    remove(paths: string[]): Observable<unknown> {
        this.removed.push(paths);
        return of({ status: 'success' });
    }

    rename(path: string, newName: string): Observable<unknown> {
        this.renamed.push({ path, newName });
        return of({ status: 'success' });
    }

    mkdir(path: string): Observable<unknown> {
        this.madeFolders.push(path);
        return of({ status: 'success' });
    }

    move(paths: string[], destination: string): Observable<unknown> {
        this.moved.push({ paths, destination });
        return of({ status: 'success' });
    }

    copy(paths: string[], destination: string): Observable<unknown> {
        this.copied.push({ paths, destination });
        return of({ status: 'success' });
    }

    downloadUrl(path: string): string {
        return '/rest/v1/files/download?path=' + encodeURIComponent(path);
    }
}

describe('FilesDeskComponent', () => {
    let component: FilesDeskComponent;
    let fixture: ComponentFixture<FilesDeskComponent>;
    let mock: MockFileStorageService;

    const fileEntry = (name: string, size = 10, dir = '/docs'): FileEntry => ({
        name,
        path: dir + '/' + name,
        type: 'file',
        size,
        mtime: 1600000000,
    });

    const dirEntry = (name: string): FileEntry => ({
        name,
        path: '/docs/' + name,
        type: 'directory',
        size: 0,
        mtime: 1600000000,
        has_children: true,
    });

    beforeEach(() => {
        mock = new MockFileStorageService();
        TestBed.configureTestingModule({
            declarations: [FilesDeskComponent],
            imports: [
                NoopAnimationsModule,
                FormsModule,
                DialogModule,
                MatIconModule,
                MatSortModule,
                MatButtonModule,
                MatCheckboxModule,
                MatFormFieldModule,
                MatInputModule,
                MatMenuModule,
                MatPaginatorModule,
                MatProgressBarModule,
                MatSnackBarModule,
                MatTableModule,
                MatTooltipModule,
            ],
            providers: [
            STUB_MAT_ICON_REGISTRY, { provide: FileStorageService, useValue: mock }],
        });
        fixture = TestBed.createComponent(FilesDeskComponent);
        component = fixture.componentInstance;
        // setInput (not direct assignment) so ngOnChanges fires and loads the folder
        fixture.componentRef.setInput('path', '/docs');
    });

    function text(): string {
        fixture.detectChanges();
        return (fixture.nativeElement as HTMLElement).textContent;
    }

    function byId(id: string): HTMLElement {
        return (fixture.nativeElement as HTMLElement).querySelector('#' + id);
    }

    // Dialog content lives in its own attached view: run change detection on
    // all views (not just this fixture) so dialog bindings update after clicks
    function cdAll(): void {
        fixture.detectChanges();
        TestBed.inject(ApplicationRef).tick();
    }

    it('lists folder and file entries with names', () => {
        mock.entries = [dirEntry('Sub'), fileEntry('a.txt')];
        expect(text()).toContain('Sub');
        expect(text()).toContain('a.txt');
        expect(mock.listCalls.length).toBeGreaterThan(0);
        expect(mock.listCalls[0].path).toBe('/docs');
        expect(mock.listCalls[0].options.sort).toBe('name');
        expect(mock.listCalls[0].options.order).toBe('asc');
    });

    it('shows the quota footer', () => {
        mock.entries = [fileEntry('a.txt')];
        expect(text()).toContain('used');
        expect(byId('quotaFooter')).not.toBeNull();
    });

    it('shows the empty state when the folder has no entries', () => {
        mock.entries = [];
        expect(text()).toContain('empty');
        expect(byId('filesEmptyState')).not.toBeNull();
        expect(byId('filesTable')).toBeNull();
    });

    it('shows the error state with the server message and a retry button', () => {
        mock.listError = 'Disk quota exceeded';
        fixture.detectChanges();
        const errorState = byId('filesErrorState');
        expect(errorState).not.toBeNull();
        expect(errorState.textContent).toContain('Disk quota exceeded');
        expect(byId('retryButton')).not.toBeNull();
    });

    it('debounces search input and passes it to the backend', fakeAsync(() => {
        mock.entries = [fileEntry('a.txt')];
        fixture.detectChanges();
        const input = byId('filesSearch') as HTMLInputElement;
        input.value = 'pdf';
        input.dispatchEvent(new Event('input'));
        tick(450);
        fixture.detectChanges();
        const last = mock.listCalls[mock.listCalls.length - 1];
        expect(last.options.search).toBe('pdf');
    }));

    it('sorts by size when the Size column header is clicked', () => {
        mock.entries = [fileEntry('a.txt', 5), fileEntry('b.txt', 50)];
        fixture.detectChanges();
        const headers = fixture.debugElement.queryAll(By.directive(MatSortHeader));
        headers[1].nativeElement.click();
        fixture.detectChanges();
        const last = mock.listCalls[mock.listCalls.length - 1];
        expect(component.sortField).toBe('size');
        expect(last.options.sort).toBe('size');
    });

    it('navigates into a folder when a directory row is clicked', () => {
        mock.entries = [dirEntry('Sub')];
        fixture.detectChanges();
        const emitted: string[] = [];
        component.pathChange.subscribe((p: string) => emitted.push(p));
        fixture.debugElement.queryAll(By.css('tr.fileRow'))[0].nativeElement.click();
        expect(emitted).toEqual(['/docs/Sub']);
    });

    // --- Audit F2 regression matrix -------------------------------------
    // The desk used to read ONLY pageIndex from the paginator's PageEvent and
    // ignored pageSize, so switching 25 -> 50 -> 100 kept requesting limit=25.
    // These tests pin the request (offset, limit) the desk must send for each
    // user-visible paging action, using manual list streams so every request
    // is flushed in lockstep (no race between widget and assertions).
    function manualDesk(total: number): void {
        mock.entries = [fileEntry('row.txt')];
        mock.totalOverride = total;
        mock.listManual = false;
        fixture.detectChanges();
        tick();
        fixture.detectChanges();
    }

    function flushDesk(): void {
        const sub = mock.listSubjects[mock.listSubjects.length - 1];
        sub.next({
            path: '/docs', entries: mock.entries, total: mock.totalOverride,
            offset: 0, limit: 25,
        });
        tick(20);
        fixture.detectChanges();
    }

    it('pages through large folders via the paginator', fakeAsync(() => {
        manualDesk(60);
        const paginator = byId('filesPaginator');
        expect(paginator).not.toBeNull();
        expect(paginator.textContent).toContain('25 of 60');

        // Arrow paging: page 2 must request offset 25 at the same limit.
        mock.listManual = true;
        (paginator.querySelector('button[aria-label="Next page"]') as HTMLElement).click();
        tick(20);
        const last = mock.listCalls[mock.listCalls.length - 1];
        expect(last.options.offset).toBe(25);
        expect(last.options.limit).toBe(25);
        expect(component.page).toBe(1);
        flushDesk();

        // And back: page 1 again at offset 0.
        (paginator.querySelector('button[aria-label="Previous page"]') as HTMLElement).click();
        tick(20);
        const back = mock.listCalls[mock.listCalls.length - 1];
        expect(back.options.offset).toBe(0);
        expect(component.page).toBe(0);
        flushDesk();
    }));

    it('applies the selected page size to the next request', fakeAsync(() => {
        manualDesk(225);
        const paginator = byId('filesPaginator');
        // Stand on page 2 (offset 25) at 25 rows first.
        mock.listManual = true;
        (paginator.querySelector('button[aria-label="Next page"]') as HTMLElement).click();
        tick(20);
        flushDesk();
        expect(component.page).toBe(1);

        // Switch 25 -> 100 through the paginator page stream, exactly what the
        // legacy widget's page-size select emits via _changePageSize (the old
        // component THREW AWAY the pageSize field of this event).
        mock.listManual = true;
        component.paginatorWidget.page.emit({
            length: 225, pageIndex: 0, pageSize: 100, previousPageIndex: 1,
        });
        tick(20);
        const last = mock.listCalls[mock.listCalls.length - 1];
        expect(component.pageSize).toBe(100);
        // The event carried pageIndex 0: the request must use offset 0/limit 100.
        expect(last.options.offset).toBe(0);
        expect(last.options.limit).toBe(100);
        expect(component.page).toBe(0);
        flushDesk();

        // Now page forward at the new size: offset advances by pageSize.
        (paginator.querySelector('button[aria-label="Next page"]') as HTMLElement).click();
        tick(20);
        const last2 = mock.listCalls[mock.listCalls.length - 1];
        expect(last2.options.limit).toBe(100);
        expect(last2.options.offset).toBe(100);
        expect(component.page).toBe(1);
        flushDesk();

        // 225 rows at 100/page -> last page index is 2 (offset 200); the Last
        // page click must land there and never request beyond (total - 1).
        (paginator.querySelector('button[aria-label="Last page"]') as HTMLElement).click();
        tick(20);
        const last3 = mock.listCalls[mock.listCalls.length - 1];
        expect(last3.options.offset).toBe(200);
        expect(component.page).toBe(2);
        flushDesk();
    }));

    it('clamps the page when the last entry of the final page is deleted', fakeAsync(() => {
        manualDesk(101);
        const paginator = byId('filesPaginator');
        // Jump to the last page: 101 rows at 25/page -> page 4, offset 100.
        mock.listManual = true;
        (paginator.querySelector('button[aria-label="Last page"]') as HTMLElement).click();
        tick(20);
        expect(component.page).toBe(4);
        flushDesk();

        // Deleting the only row on that page leaves 100 rows: page 4 no longer
        // exists, so the desk must clamp back to page 3 (offset 75).
        component.confirmDelete([fileEntry('lastrow.txt')]);
        tick();
        cdAll();
        const yes = (document.querySelector('mat-dialog-container button mat-icon[svgIcon="check"]')
            .closest('button')) as HTMLButtonElement;
        yes.click();
        tick();
        cdAll();
        // The delete reload went out with the OLD page (the collection has not
        // been re-read yet — exactly what a real backend does). The RESPONSE,
        // carrying the shrunk total (100 rows), must clamp the page before the
        // desk commits it: page 4 -> 3.
        mock.totalOverride = 100;
        const reloadCall = mock.listCalls[mock.listCalls.length - 1];
        flushDesk();
        expect(component.page).toBe(3);
        // A subsequent paging action therefore starts from the clamped page.
        (paginator.querySelector('button[aria-label="Previous page"]') as HTMLElement).click();
        tick(20);
        const back = mock.listCalls[mock.listCalls.length - 1];
        expect(back.options.offset).toBe(50);
        expect(component.page).toBe(2);
        expect(reloadCall.options.offset).toBeLessThanOrEqual(100);
    }));

    it('keeps stale rows inert while a navigation request is pending', fakeAsync(() => {
        manualDesk(60);
        // Page to page 2 with the listing held open: the rows on screen are
        // still from page 1 while the request is in flight.
        mock.listManual = true;
        const paginator = byId('filesPaginator');
        (paginator.querySelector('button[aria-label="Next page"]') as HTMLElement).click();
        tick(20);
        expect(component.pendingNavigation).toBeTrue();

        const table = byId('filesTable');
        expect(table).not.toBeNull();
        const row = (fixture.nativeElement as HTMLElement).querySelector('.fileRow') as HTMLElement;
        expect(row).not.toBeNull();
        // A click on the (previous-request) row while the next listing is in
        // flight must not navigate into stale state.
        row.click();
        tick(50);
        expect(component.path).toBe('/docs');

        // Finish the pending request: rows become live again.
        flushDesk();
        expect(component.pendingNavigation).toBeFalse();
    }));

    it('creates a folder through the input dialog', fakeAsync(() => {
        fixture.detectChanges();
        byId('newFolderButton').click();
        tick();
        cdAll();
        const dialogInput = document.querySelector('mat-dialog-container input') as HTMLInputElement;
        expect(dialogInput).not.toBeNull();
        dialogInput.value = 'New Folder';
        dialogInput.dispatchEvent(new Event('input'));
        cdAll();
        const doneButton = document.querySelector('mat-dialog-container #doneButton') as HTMLButtonElement;
        expect(doneButton.disabled).toBe(false);
        doneButton.click();
        tick(600);
        expect(mock.madeFolders).toEqual(['/docs/New Folder']);
    }));

    it('renames through the input dialog', fakeAsync(() => {
        mock.entries = [fileEntry('old.txt')];
        fixture.detectChanges();
        tick();
        fixture.detectChanges();
        fixture.debugElement.queryAll(By.css('.rowMenuButton'))[0].nativeElement.click();
        tick();
        cdAll();
        const renameItem = document.querySelector('button[data-action="rename"]') as HTMLButtonElement;
        expect(renameItem).not.toBeNull();
        renameItem.click();
        tick();
        cdAll();
        const dialogInput = document.querySelector('mat-dialog-container input') as HTMLInputElement;
        expect(dialogInput).not.toBeNull();
        dialogInput.value = 'new.txt';
        dialogInput.dispatchEvent(new Event('input'));
        cdAll();
        const doneButton = document.querySelector('mat-dialog-container #doneButton') as HTMLButtonElement;
        expect(doneButton.disabled).toBe(false);
        doneButton.click();
        tick(600);
        expect(mock.renamed).toEqual([{ path: '/docs/old.txt', newName: 'new.txt' }]);
    }));

    it('deletes after confirmation only', fakeAsync(() => {
        mock.entries = [fileEntry('gone.txt')];
        fixture.detectChanges();
        component.confirmDelete([fileEntry('gone.txt')]);
        tick();
        cdAll();
        const cancel = (document.querySelector('mat-dialog-container button mat-icon[svgIcon="cancel"]')
            .closest('button')) as HTMLButtonElement;
        cancel.click();
        tick(1000);
        expect(mock.removed.length).toBe(0);

        component.confirmDelete([fileEntry('gone.txt')]);
        tick();
        cdAll();
        const yes = (document.querySelector('mat-dialog-container button mat-icon[svgIcon="check"]')
            .closest('button')) as HTMLButtonElement;
        yes.click();
        tick(1000);
        expect(mock.removed).toEqual([['/docs/gone.txt']]);
    }));

    it('uploads files with progress and marks them done on completion', fakeAsync(() => {
        fixture.detectChanges();
        const file = new File(['x'], 'up.txt', { type: 'text/plain' });
        component.uploadFiles([file]);
        expect(mock.uploadCalls).toEqual([{ path: '/docs', file }]);
        expect(component.uploads[0].state).toBe('uploading');
        mock.progressUpload(0, 5, 10);
        expect(component.uploads[0].progress).toBe(50);
        mock.completeUpload(0);
        tick(600);
        expect(component.uploads[0].state).toBe('done');
        expect(mock.listCalls.length).toBeGreaterThan(1);
    }));

    it('cancels an in-progress upload', fakeAsync(() => {
        fixture.detectChanges();
        const file = new File(['x'], 'cancelled.txt', { type: 'text/plain' });
        component.uploadFiles([file]);
        const task = component.uploads[0];
        component.cancelUpload(task);
        expect(task.state).toBe('cancelled');
        // The upload subject was unsubscribed: further events must not reach the task
        mock.progressUpload(0, 9, 10);
        expect(task.progress).toBe(0);
        tick(2100);
        expect(component.uploads).not.toContain(task);
    }));

    it('limits concurrent uploads to four at a time', fakeAsync(() => {
        fixture.detectChanges();
        const files = [1, 2, 3, 4, 5, 6].map((i) => new File(['x'], 'f' + i + '.txt'));
        component.uploadFiles(files);
        expect(mock.uploadCalls.length).toBe(4);
        expect(component.uploads.filter((t) => t.state === 'uploading').length).toBe(4);
        expect(component.uploads.filter((t) => t.state === 'queued').length).toBe(2);
    }));

    // --- Regression: upload queue must drain to terminal states (audit finding 2) ---

    it('drives a 5-file batch so every upload eventually starts and finishes', fakeAsync(() => {
        fixture.detectChanges();
        component.uploadFiles([1, 2, 3, 4, 5].map((i) => new File(['x'], 'f' + i + '.txt')));
        expect(mock.uploadCalls.length).toBe(4);
        expect(component.uploads.filter((t) => t.state === 'queued').length).toBe(1);
        // Completing one frees a slot and must immediately start the 5th.
        mock.completeUpload(0);
        expect(mock.uploadCalls.length).toBe(5);
        for (let i = 1; i < 5; i++) {
            mock.completeUpload(i);
        }
        tick(600);
        expect(component.uploads.every((t) => t.state === 'done')).toBe(true);
        expect(component.uploads.filter((t) => t.state === 'queued').length).toBe(0);
        expect(component.uploads.filter((t) => t.state === 'uploading').length).toBe(0);
    }));

    it('drives a 25-file batch with mixed success and failure to terminal states', fakeAsync(() => {
        fixture.detectChanges();
        component.uploadFiles(Array.from({ length: 25 }, (_, i) => new File(['x'], 'f' + i + '.txt')));
        // Settle tasks FIFO; every settle frees a slot so the next queued task
        // starts. Mix failures (every 4th) with successes.
        for (let k = 0; k < 25; k++) {
            if (k % 4 === 0) {
                mock.errorUpload(k, 'quota exceeded');
            } else {
                mock.completeUpload(k);
            }
        }
        tick(600);
        const settled = component.uploads.filter((t) => t.state === 'done' || t.state === 'error');
        expect(settled.length).toBe(25);
        expect(component.uploads.filter((t) => t.state === 'error').length).toBe(7);
        expect(component.uploads.filter((t) => t.state === 'done').length).toBe(18);
        expect(component.uploads.filter((t) => t.state === 'queued' || t.state === 'uploading').length).toBe(0);
    }));

    it('starting a new batch after the previous drained also completes', fakeAsync(() => {
        fixture.detectChanges();
        component.uploadFiles([1, 2, 3].map((i) => new File(['x'], 'a' + i + '.txt')));
        for (let i = 0; i < 3; i++) {
            mock.completeUpload(i);
        }
        tick(600);
        component.uploadFiles([1, 2, 3].map((i) => new File(['x'], 'b' + i + '.txt')));
        for (let i = 3; i < 6; i++) {
            mock.completeUpload(i);
        }
        tick(600);
        expect(component.uploads.filter((t) => t.state === 'done').length).toBe(6);
    }));

    // --- Regression: uploads keep their creation folder (audit finding 3) ---

    it('a queued upload keeps the folder it was queued for after navigation', fakeAsync(() => {
        fixture.detectChanges();
        component.uploadFiles([1, 2, 3, 4, 5].map((i) => new File(['x'], 'f' + i + '.txt')));
        expect(mock.uploadCalls.every((c) => c.path === '/docs')).toBe(true);
        // Navigate away; the still-queued 5th must still land in /docs.
        fixture.componentRef.setInput('path', '/photos');
        fixture.detectChanges();
        tick();
        mock.completeUpload(0); // frees a slot -> 5th upload starts now
        expect(mock.uploadCalls.length).toBe(5);
        expect(mock.uploadCalls[4].path).toBe('/docs');
        tick(600); // flush the debounced reload timer left by the completed upload
    }));

    it('destruction stops outstanding uploads without restarting them', fakeAsync(() => {
        fixture.detectChanges();
        component.uploadFiles([1, 2, 3, 4, 5].map((i) => new File(['x'], 'f' + i + '.txt')));
        expect(mock.uploadCalls.length).toBe(4);
        const listCallsBefore = mock.listCalls.length;
        fixture.destroy();
        // Completing a (now detached) stream must not start the 5th upload or reload.
        mock.completeUpload(0);
        tick(1000);
        expect(mock.uploadCalls.length).toBe(4);
        expect(mock.listCalls.length).toBe(listCallsBefore);
    }));

    // --- Regression: stale listing responses must not clobber newer ones (finding 5) ---

    it('discards an out-of-order listing response for a previous folder', fakeAsync(() => {
        mock.listManual = true;
        fixture.componentRef.setInput('path', '/a');
        fixture.detectChanges();
        // Start loading /a (subject0), then navigate to /b (subject1). The /a
        // subscription is cancelled, so a late /a response must be ignored.
        fixture.componentRef.setInput('path', '/b');
        fixture.detectChanges();
        tick();
        expect(mock.listSubjects.length).toBeGreaterThanOrEqual(2);
        const stale = mock.listSubjects[mock.listSubjects.length - 2];
        const current = mock.listSubjects[mock.listSubjects.length - 1];
        current.next({ path: '/b', entries: [fileEntry('b.txt', 10, '/b')], total: 1, offset: 0, limit: 25 });
        expect(stale.observed).toBe(false);
        // A late stale response arriving afterwards must not overwrite /b.
        stale.next({ path: '/a', entries: [fileEntry('a.txt', 10, '/a')], total: 1, offset: 0, limit: 25 });
        expect(component.entries.map((e) => e.path)).toEqual(['/b/b.txt']);
    }));

    // --- Regression: batch delete acts on the whole selection, all pages (finding 7) ---

    it('deleteSelected removes every selected path across pages', fakeAsync(() => {
        mock.entries = [fileEntry('page1.txt')];
        fixture.detectChanges();
        // Force the delete confirmation to accept so we can assert the batch
        // effect deterministically (no reliance on Material overlay DOM).
        const dialog = TestBed.inject(MatDialog);
        const fakeRef = { componentInstance: {}, afterClosed: () => of(true) };
        spyOn(dialog, 'open').and.returnValue(fakeRef as never);
        const removeSpy = spyOn(mock, 'remove').and.callThrough();
        // A selection persisted from an earlier page plus the current one.
        component.selection.add('/docs/page1.txt');
        component.selection.add('/docs/sub/otherpage.txt');
        expect(component.selectedPaths().length).toBe(2);
        component.deleteSelected();
        tick(1000);
        expect(removeSpy).toHaveBeenCalled();
        expect(mock.removed).toEqual([['/docs/page1.txt', '/docs/sub/otherpage.txt']]);
        expect(component.selection.size).toBe(0);
    }));

    it('delete/copy use the same selection set as move', () => {
        component.selection.add('/docs/x.txt');
        component.selection.add('/other/y.txt');
        const paths = component.selectedPaths();
        component.moveSelectionTo('/dst');
        expect(mock.moved[0].paths).toEqual(paths);
        // moveSelectionTo clears the selection once it completes, so re-arm it.
        component.selection.add('/docs/x.txt');
        component.selection.add('/other/y.txt');
        component.copySelectionTo('/dst');
        expect(mock.copied[0].paths).toEqual(paths);
    });

    it('move and copy route through the destination dialog', fakeAsync(() => {
        mock.entries = [fileEntry('moved.txt'), dirEntry('target')];
        fixture.detectChanges();
        tick();
        fixture.detectChanges();
        fixture.debugElement.queryAll(By.css('.rowMenuButton'))[0].nativeElement.click();
        tick();
        cdAll();
        const moveItem = document.querySelector('button[data-action="move"]') as HTMLButtonElement;
        expect(moveItem).not.toBeNull();
        moveItem.click();
        tick();
        cdAll();
        const rootButton = document.querySelector('#moveDestinationRoot') as HTMLButtonElement;
        expect(rootButton).not.toBeNull();
        rootButton.click();
        cdAll();
        const confirm = document.querySelector('#moveConfirmButton') as HTMLButtonElement;
        expect(confirm.disabled).toBe(false);
        confirm.click();
        tick(600);
        expect(mock.moved).toEqual([{ paths: ['/docs/moved.txt'], destination: '/' }]);

        fixture.detectChanges();
        tick();
        fixture.detectChanges();
        fixture.debugElement.queryAll(By.css('.rowMenuButton'))[0].nativeElement.click();
        tick();
        cdAll();
        const copyItem = document.querySelector('button[data-action="copy"]') as HTMLButtonElement;
        copyItem.click();
        tick();
        cdAll();
        (document.querySelector('#moveDestinationRoot') as HTMLButtonElement).click();
        cdAll();
        (document.querySelector('#moveConfirmButton') as HTMLButtonElement).click();
        tick(600);
        expect(mock.copied).toEqual([{ paths: ['/docs/moved.txt'], destination: '/' }]);
    }));

    it('rejects invalid names for folders and renames', () => {
        expect(component.isValidName('bad/name')).toBe(false);
        expect(component.isValidName('.')).toBe(false);
        expect(component.isValidName('..')).toBe(false);
        expect(component.isValidName('fine.name.txt')).toBe(true);
    });

    it('builds breadcrumb segments for nested paths', () => {
        component.path = '/docs/2024/reports';
        expect(component.pathSegments.map((s) => s.path)).toEqual(['/docs', '/docs/2024', '/docs/2024/reports']);
    });

    // Cycle-1 defect: cancelUpload freed a parallel slot synchronously but
    // only pumped the queue from dropTaskLater -- 2000ms later. A queued
    // file sat idle for two seconds next to an empty slot. The pump must
    // happen the moment the cancel lands; only the ROW removal keeps its
    // grace period.
    it('starts the next queued upload immediately when one is cancelled', fakeAsync(() => {
        fixture.detectChanges();
        component.uploadFiles([1, 2, 3, 4, 5].map((i) => new File(['x'], 'c' + i + '.txt')));
        expect(mock.uploadCalls.length).toBe(4);
        component.cancelUpload(component.uploads[0]);
        // The slot is free NOW: the 5th upload starts without waiting.
        expect(mock.uploadCalls.length).toBe(5);
        expect(component.uploads.filter((t) => t.state === 'uploading').length).toBe(4);
        expect(component.uploads.filter((t) => t.state === 'cancelled').length).toBe(1);
        tick(2100); // the cancelled row itself is still dropped after its delay
        expect(component.uploads.filter((t) => t.state === 'cancelled').length).toBe(0);
    }));
});
