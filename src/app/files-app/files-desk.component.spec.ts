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
    entries: FileEntry[] = [];
    totalOverride: number = null;
    listError: string = null;
    quotaResult = { used: 1024, quota: 10485760 };
    uploadCalls: { path: string, file: File }[] = [];
    uploadStream = new Subject<HttpEvent<unknown>>();
    removed: string[][] = [];
    renamed: { path: string, newName: string }[] = [];
    madeFolders: string[] = [];
    moved: { paths: string[], destination: string }[] = [];
    copied: { paths: string[], destination: string }[] = [];

    list(path: string, options: FileListOptions): Observable<any> {
        this.listCalls.push({ path, options });
        if (this.listError) {
            return throwError(() => new FileStorageError(this.listError));
        }
        const total = this.totalOverride !== null ? this.totalOverride : this.entries.length;
        return of({ path, entries: this.entries, total, offset: options.offset, limit: options.limit });
    }

    quota(): Observable<any> {
        return of(this.quotaResult);
    }

    upload(path: string, file: File): Observable<HttpEvent<unknown>> {
        this.uploadCalls.push({ path, file });
        return this.uploadStream;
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

    const fileEntry = (name: string, size = 10): FileEntry => ({
        name,
        path: '/docs/' + name,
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
            providers: [{ provide: FileStorageService, useValue: mock }],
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

    it('pages through large folders via the paginator', fakeAsync(() => {
        mock.entries = [fileEntry('page2file.txt')];
        mock.totalOverride = 60;
        fixture.detectChanges();
        tick();
        fixture.detectChanges();
        const paginator = byId('filesPaginator');
        expect(paginator).not.toBeNull();
        // MatPaginator renders its range with a locale dash (en: en dash U+2013);
        // assert the dash-independent part of the range label
        expect(paginator.textContent).toContain('25 of 60');
        const nextButton = paginator.querySelector('button[aria-label="Next page"]') as HTMLElement;
        nextButton.click();
        tick(50);
        fixture.detectChanges();
        const last = mock.listCalls[mock.listCalls.length - 1];
        expect(last.options.offset).toBe(25);
        expect(component.page).toBe(1);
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
        // Drive it the way a user does: row menu -> Rename. (Opening dialogs from
        // zone-less test-body calls bypasses the overlay's animation plumbing in
        // fakeAsync, so always go through the real click path in unit tests.)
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
        // Cancel first: nothing should be removed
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
        mock.uploadStream.next({ type: HttpEventType.UploadProgress, loaded: 5, total: 10 });
        expect(component.uploads[0].progress).toBe(50);
        mock.uploadStream.complete();
        tick(600);
        expect(component.uploads[0].state).toBe('done');
        // The finished upload triggers a debounced folder reload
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
        mock.uploadStream.next({ type: HttpEventType.UploadProgress, loaded: 9, total: 10 });
        expect(task.progress).toBe(0);
        tick(2100);
        expect(component.uploads).not.toContain(task);
    }));

    it('limits concurrent uploads to four at a time', fakeAsync(() => {
        fixture.detectChanges();
        const files = [1, 2, 3, 4, 5, 6].map((i) => new File(['x'], 'f' + i + '.txt'));
        component.uploadFiles(files);
        const started = mock.uploadCalls.length;
        expect(started).toBe(4);
        expect(component.uploads.filter((t) => t.state === 'uploading').length).toBe(4);
        expect(component.uploads.filter((t) => t.state === 'queued').length).toBe(2);
    }));

    it('move and copy route through the destination dialog', fakeAsync(() => {
        mock.entries = [fileEntry('moved.txt'), dirEntry('target')];
        fixture.detectChanges();
        tick();
        fixture.detectChanges();
        fixture.debugElement.queryAll(By.css('.rowMenuButton'))[0].nativeElement.click();
        tick();
        cdAll();
        const moveItem = document.querySelector('button[data-action=\"move\"]') as HTMLButtonElement;
        expect(moveItem).not.toBeNull();
        moveItem.click();
        tick();
        cdAll();
        // In the move dialog, pick the root folder, then confirm
        const rootButton = document.querySelector('#moveDestinationRoot') as HTMLButtonElement;
        expect(rootButton).not.toBeNull();
        rootButton.click();
        cdAll();
        const confirm = document.querySelector('#moveConfirmButton') as HTMLButtonElement;
        expect(confirm.disabled).toBe(false);
        confirm.click();
        tick(600);
        expect(mock.moved).toEqual([{ paths: ['/docs/moved.txt'], destination: '/' }]);

        // And the copy path, same UI flow
        fixture.detectChanges();
        tick();
        fixture.detectChanges();
        fixture.debugElement.queryAll(By.css('.rowMenuButton'))[0].nativeElement.click();
        tick();
        cdAll();
        const copyItem = document.querySelector('button[data-action=\"copy\"]') as HTMLButtonElement;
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
});
