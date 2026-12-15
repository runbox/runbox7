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

// Cycle-2 adversarial suite: seeded, reproducible operation storms that
// hammer navigation, uploads, cancellation and lifecycle at once.
// SEED is printed to the Karma log; reruns are fully deterministic.

import { STUB_MAT_ICON_REGISTRY } from './files-test-icon-registry';

import { TestBed, ComponentFixture, fakeAsync, tick } from '@angular/core/testing';
import { ApplicationRef } from '@angular/core';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { HTTP_INTERCEPTORS, HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable, Subject, of, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSortModule } from '@angular/material/sort';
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

import { DialogModule } from '../dialog/dialog.module';
import { FilesDeskComponent } from './files-desk.component';
import { FileStorageService } from './files-storage.service';
import { FileEntry, FileListOptions, FileListResult, FileQuota } from './files.model';

const SEED = 0x5eed5;

// mulberry32: tiny deterministic PRNG so every "random" storm reruns identically.
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Offset-aware storage mock: unlike the happy-path mock it slices per page,
// so cross-page selection and pagination storms see different rows per page.
class PagingFileStorageService {
    listCalls: { path: string, options: FileListOptions }[] = [];
    listSubjects: Subject<FileListResult>[] = [];
    listManual = false;
    entries: FileEntry[] = [];
    uploadCalls: { path: string, file: File }[] = [];
    uploadSubjects: Subject<HttpEvent<unknown>>[] = [];
    removed: string[][] = [];

    list(path: string, options: FileListOptions): Observable<FileListResult> {
        this.listCalls.push({ path, options });
        if (this.listManual) {
            const subject = new Subject<FileListResult>();
            this.listSubjects.push(subject);
            return subject;
        }
        const win = this.entries.slice(options.offset, options.offset + options.limit);
        return of({ path, entries: win, total: this.entries.length,
                    offset: options.offset, limit: options.limit });
    }

    quota(): Observable<FileQuota> {
        return of({ used: 1024, quota: 10485760 });
    }

    upload(path: string, file: File): Observable<HttpEvent<unknown>> {
        this.uploadCalls.push({ path, file });
        const subject = new Subject<HttpEvent<unknown>>();
        this.uploadSubjects.push(subject);
        return subject;
    }

    completeUpload(i: number): void {
        this.uploadSubjects[i]?.complete();
    }

    errorUpload(i: number, message: string): void {
        // The desk reads err.userMessage; no explicit `any` needed.
        this.uploadSubjects[i]?.error({ userMessage: message });
    }

    remove(paths: string[]): Observable<unknown> {
        this.removed.push(paths);
        paths.forEach((p) => {
            const idx = this.entries.findIndex((e) => e.path === p);
            if (idx >= 0) {
                this.entries.splice(idx, 1);
            }
        });
        return of({ status: 'success' });
    }

    rename(): Observable<unknown> { return of({ status: 'success' }); }
    mkdir(): Observable<unknown> { return of({ status: 'success' }); }
    move(): Observable<unknown> { return of({ status: 'success' }); }
    copy(): Observable<unknown> { return of({ status: 'success' }); }
    downloadUrl(path: string): string { return 'about:blank?path=' + encodeURIComponent(path); }
}

function entryFor(dir: string, i: number): FileEntry {
    return {
        name: 'f' + i + '.txt',
        path: dir + '/f' + i + '.txt',
        type: 'file',
        size: 10,
        mtime: 1600000000,
    };
}

const FOLDER_PATHS = ['/', '/docs', '/docs/Sub', '/photos', '/photos/holidays'];

describe('FilesDeskComponent stress (seed 0x' + SEED.toString(16) + ')', () => {
    let component: FilesDeskComponent;
    let fixture: ComponentFixture<FilesDeskComponent>;
    let mock: PagingFileStorageService;

    beforeEach(() => {
        mock = new PagingFileStorageService();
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
            providers: [STUB_MAT_ICON_REGISTRY, { provide: FileStorageService, useValue: mock }],
        });
        fixture = TestBed.createComponent(FilesDeskComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('path', '/docs');
    });

    it('the last listing always wins during a rapid manual navigation storm', fakeAsync(() => {
        console.log('cycle2 stress seed 0x' + SEED.toString(16) + ' (manual navigation storm)');
        mock.listManual = true;
        fixture.detectChanges(); // kick the first listing
        // 5 rapid folder changes, each firing a reload with a response pending.
        const paths = ['/a', '/b', '/c', '/d', '/e'];
        for (const p of paths) {
            fixture.componentRef.setInput('path', p);
            fixture.detectChanges();
        }
        expect(mock.listSubjects.length).toBe(6); // initial /docs + the 5
        // Answer ONLY the oldest stragglers late; the live request is #6.
        mock.listSubjects[1].next({ path: '/a', entries: [entryFor('/a', 1)], total: 1, offset: 0, limit: 25 });
        mock.listSubjects[3].next({ path: '/c', entries: [entryFor('/c', 1)], total: 1, offset: 0, limit: 25 });
        // The final request lands last, then the stragglers try again (they
        // must be unsubscribed, so their values can never be seen).
        mock.listSubjects[5].next({ path: '/e', entries: [entryFor('/e', 9)], total: 1, offset: 0, limit: 25 });
        mock.listSubjects[1].complete();
        mock.listSubjects[3].complete();
        tick(500);
        fixture.detectChanges();
        expect(component.entries.length).toBe(1);
        expect(component.entries[0].path).toBe('/e/f9.txt');
        expect(component.pendingNavigation).toBe(false);
        tick(2000);
    }));

    it('a seeded random storm keeps upload pool, selection and paths sane', fakeAsync(() => {
        console.log('cycle2 stress seed 0x' + SEED.toString(16) + ' (random operation storm)');
        const rand = mulberry32(SEED);
        mock.entries = [];
        for (let i = 0; i < 30; i++) {
            mock.entries.push(entryFor('/docs', i));
        }
        fixture.detectChanges();
        let fileCounter = 0;
        for (let step = 0; step < 150; step++) {
            const roll = rand();
            if (roll < 0.30) {
                const n = 1 + Math.floor(rand() * 6);
                const files = [];
                for (let i = 0; i < n; i++) {
                    files.push(new File(['x'], 'up' + (fileCounter++) + '.txt'));
                }
                component.uploadFiles(files);
            } else if (roll < 0.45) {
                const active = component.uploads.filter((t) => t.state === 'uploading');
                if (active.length) {
                    component.cancelUpload(active[Math.floor(rand() * active.length)]);
                }
            } else if (roll < 0.60 && mock.uploadSubjects.length) {
                const pick = Math.floor(rand() * mock.uploadSubjects.length);
                if (rand() < 0.7) {
                    mock.completeUpload(pick);
                } else {
                    mock.errorUpload(pick, 'simulated network drop');
                }
            } else if (roll < 0.72) {
                fixture.componentRef.setInput('path', FOLDER_PATHS[Math.floor(rand() * FOLDER_PATHS.length)]);
                fixture.detectChanges();
            } else if (roll < 0.80 && component.paginatorWidget) {
                const maxPage = Math.max(0, Math.floor((component.total - 1) / component.pageSize));
                const pageIndex = Math.floor(rand() * (maxPage + 2)); // sometimes past the end
                component.paginatorWidget.page.emit({ pageIndex, pageSize: component.pageSize, length: component.total });
            } else if (roll < 0.88) {
                const rows = component.entries;
                if (rows.length) {
                    const pick = rows[Math.floor(rand() * rows.length)];
                    component.toggleSelected(pick, true);
                }
            } else if (roll < 0.93 && component.entries.length) {
                component.deleteSelected();
                // Confirm the dialog like a user: same click pattern as the
                // happy-path specs (NoopAnimations keeps it synchronous).
                TestBed.inject(ApplicationRef).tick();
                const yes = (document.querySelector('mat-dialog-container button mat-icon[svgIcon="check"]')
                    || document.querySelector('mat-dialog-container button')) as HTMLElement;
                if (yes) {
                    yes.closest('button').click();
                    TestBed.inject(ApplicationRef).tick();
                }
                tick(1700);
            } else if (roll < 0.97 && mock.entries.length) {
                // sort storm through the MatSort wiring like a header click
                component.sortField = rand() < 0.5 ? 'name' : 'size';
                component.sortOrder = rand() < 0.5 ? 'asc' : 'desc';
                component.reload();
            } else {
                component.reload();
            }
            tick(50);
            // Invariants after EVERY operation:
            const uploading = component.uploads.filter((t) => t.state === 'uploading').length;
            expect(uploading).toBeLessThanOrEqual(4, 'parallel uploads at step ' + step);
            expect(component.uploads.length).toBeGreaterThanOrEqual(uploading, 'rows at step ' + step);
            expect(component.page).toBeGreaterThanOrEqual(0, 'page non-negative at step ' + step);
            expect(component.page * component.pageSize).toBeLessThanOrEqual(
                Math.max(0, component.total - 1),
                'page offset within collection at step ' + step + ' (page ' + component.page
                    + ', total ' + component.total + ')');
        }
        // Drain everything: queued tasks finish or were cancelled; rows drop.
        for (let i = 0; i < mock.uploadSubjects.length; i++) {
            mock.completeUpload(i);
        }
        tick(5000);
        expect(component.uploads.filter((t) => t.state === 'uploading').length).toBe(0);
        // No upload may ever have started into a path that was never current.
        for (const call of mock.uploadCalls) {
            expect(FOLDER_PATHS.concat(['/docs'])).toContain(call.path);
        }
    }));

    it('cross-page selection survives paging and reaches the delete request', fakeAsync(() => {
        console.log('cycle2 stress seed 0x' + SEED.toString(16) + ' (cross-page selection)');
        const rand = mulberry32(SEED ^ 0xa55);
        mock.entries = [];
        for (let i = 0; i < 60; i++) {
            mock.entries.push(entryFor('/docs', i));
        }
        fixture.detectChanges();
        expect(component.entries.length).toBe(25);
        component.toggleSelected(component.entries[0], true);
        component.toggleSelected(component.entries[24], true);
        // Jump to the last page (index 2 covers rows 50-59).
        component.paginatorWidget.page.emit({ pageIndex: 2, pageSize: 25, length: 60 });
        tick(500);
        fixture.detectChanges();
        expect(component.entries[0].path).toBe('/docs/f50.txt');
        // A selection from page 1 must still be pending and addable-to.
        expect(component.selectedPaths()).toContain('/docs/f0.txt');
        component.toggleSelected(component.entries[Math.floor(rand() * component.entries.length)], true);
        expect(component.selectedPaths().length).toBe(3);
        component.deleteSelected();
        TestBed.inject(ApplicationRef).tick();
        const yes = document.querySelector('mat-dialog-container button mat-icon[svgIcon="check"]')
            .closest('button') as HTMLElement;
        yes.click();
        TestBed.inject(ApplicationRef).tick();
        tick(1700);
        expect(mock.removed.length).toBe(1);
        expect(mock.removed[0].length).toBe(3);
        expect(mock.removed[0]).toContain('/docs/f0.txt');
        // Deletion shrinks the collection while on the last page: the desk
        // must clamp back onto existing rows instead of showing an empty page.
        fixture.detectChanges();
        expect(component.entries.length).toBeGreaterThan(0);
        expect(component.total).toBe(57);
    }));

    it('repeated mount/destroy cycles leave no requests or timers behind', fakeAsync(() => {
        console.log('cycle2 stress seed 0x' + SEED.toString(16) + ' (mount/destroy cycles)');
        mock.entries = [entryFor('/docs', 1)];
        for (let cycle = 0; cycle < 5; cycle++) {
            const f = TestBed.createComponent(FilesDeskComponent);
            f.componentRef.setInput('path', '/docs');
            f.detectChanges();
            f.componentInstance.uploadFiles([new File(['x'], 'x' + cycle + '.txt'),
                                            new File(['x'], 'y' + cycle + '.txt')]);
            f.destroy();
            const listCalls = mock.listCalls.length;
            const uploadCalls = mock.uploadCalls.length;
            tick(6000); // flush any debounce/drop timers a leaked component might use
            expect(mock.listCalls.length).toBe(listCalls, 'no listing after destroy, cycle ' + cycle);
            expect(mock.uploadCalls.length).toBe(uploadCalls, 'no uploads after destroy, cycle ' + cycle);
        }
    }));
});

describe('FilesDeskComponent with the real storage service (malformed wire data)', () => {
    let component: FilesDeskComponent;
    let fixture: ComponentFixture<FilesDeskComponent>;

    beforeEach(() => {
        TestBed.configureTestingModule({
            declarations: [FilesDeskComponent],
            imports: [
                NoopAnimationsModule,
                HttpClientTestingModule,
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
            providers: [STUB_MAT_ICON_REGISTRY],
        });
        fixture = TestBed.createComponent(FilesDeskComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('path', '/docs');
    });

    it('a 200 with a non-contract body shows the error state, not a blank desk', fakeAsync(() => {
        fixture.detectChanges(); // fires the initial list + quota GETs
        const httpMock = TestBed.inject(HttpTestingController);
        const listReq = httpMock.match((req) => req.url.startsWith('/rest/v1/files/list'));
        expect(listReq.length).toBe(1);
        // A success-shaped envelope whose result is missing: the pre-cycle-1
        // client would happily read undefined.entries and blank the desk.
        listReq[0].flush({ status: 'success' });
        tick();
        fixture.detectChanges();
        expect(component.error).toBe('Unexpected response from storage server');
        expect(component.entries.length).toBe(0);
        expect((fixture.nativeElement as HTMLElement).querySelector('#filesErrorState')).not.toBeNull();
        // Quota travels the same path: same malformed body -> quota hidden,
        // not rendered as "undefined of undefined used".
        const quotaReq = httpMock.match((req) => req.url.startsWith('/rest/v1/files/quota'));
        expect(quotaReq.length).toBe(1);
        quotaReq[0].flush({ status: 'success' });
        tick();
        expect(component.quota).toBeNull();
        // And the desk must recover through its own retry button once the
        // server starts answering in contract.
        ((fixture.nativeElement as HTMLElement).querySelector('#retryButton') as HTMLElement).click();
        const retryReq = httpMock.match((req) => req.url.startsWith('/rest/v1/files/list'));
        expect(retryReq.length).toBe(1);
        retryReq[0].flush({ result: { path: '/docs', entries: [], total: 0, offset: 0, limit: 25 } });
        const retryQuota = httpMock.match((req) => req.url.startsWith('/rest/v1/files/quota'));
        retryQuota[0].flush({ result: { used: 1024, quota: 10485760 } });
        tick();
        fixture.detectChanges();
        expect(component.error).toBeNull();
        expect(component.quota.used).toBe(1024);
        httpMock.verify();
        tick(2000);
    }));
});

describe('FilesDeskComponent behind the upstream RMM interceptor error shape', () => {
    // The global RMMHttpInterceptorService (upstream, in every browser build)
    // catches EVERY HttpErrorResponse and rethrows it as its message STRING,
    // so the files client never receives a status code in the real app.
    // Unit tests without interceptors stayed green while the shipped UI
    // degraded every failure to "File operation failed" (cycle-2 defect).
    // This interceptor reproduces that upstream behavior verbatim.
    class RmmLikeInterceptor implements HttpInterceptor {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
            return next.handle(req).pipe(catchError((e) => {
                if (e instanceof HttpErrorResponse) {
                    return throwError(() => e.message);
                }
                return throwError(() => e);
            }));
        }
    }

    let component: FilesDeskComponent;
    let fixture: ComponentFixture<FilesDeskComponent>;

    beforeEach(() => {
        TestBed.configureTestingModule({
            declarations: [FilesDeskComponent],
            imports: [
                NoopAnimationsModule,
                HttpClientTestingModule,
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
                STUB_MAT_ICON_REGISTRY,
                { provide: HTTP_INTERCEPTORS, useClass: RmmLikeInterceptor, multi: true },
            ],
        });
        fixture = TestBed.createComponent(FilesDeskComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('path', '/docs');
    });

    it('classifies a dead connection as a network error despite the string rethrow', fakeAsync(() => {
        fixture.detectChanges(); // fires the initial list + quota GETs
        const httpMock = TestBed.inject(HttpTestingController);
        const listReq = httpMock.match((req) => req.url.startsWith('/rest/v1/files/list'));
        expect(listReq.length).toBe(1);
        // Browser-shaped network failure: no response at all.
        listReq[0].error(new ProgressEvent('network error'), { status: 0, statusText: 'Unknown Error' });
        const quotaReq = httpMock.match((req) => req.url.startsWith('/rest/v1/files/quota'));
        quotaReq[0].error(new ProgressEvent('network error'), { status: 0, statusText: 'Unknown Error' });
        tick();
        fixture.detectChanges();
        // What actually reaches the client is the string
        // "Http failure response for /rest/v1/files/list: 0 Unknown Error".
        // Classifying on it is required; the pre-fix client answered here
        // with the generic "File operation failed".
        expect(component.error).toBe('Network error - the file storage server could not be reached');
        expect((fixture.nativeElement as HTMLElement).querySelector('#filesErrorState')).not.toBeNull();
        expect(component.quota).toBeNull();
        httpMock.verify();
        tick(2000);
    }));

    it('maps a 404 through the rethrown string into the coded message (audit cycle 3)', fakeAsync(() => {
        // Adversarial probe: the string path must recover NON-zero codes too,
        // not just the status-0 network case proven in cycle 2.
        fixture.detectChanges(); // fires the initial list + quota GETs
        const httpMock = TestBed.inject(HttpTestingController);
        const listReq = httpMock.match((req) => req.url.startsWith('/rest/v1/files/list'));
        expect(listReq.length).toBe(1);
        listReq[0].error(new ProgressEvent('http error'), { status: 404, statusText: 'Not Found' });
        const quotaReq = httpMock.match((req) => req.url.startsWith('/rest/v1/files/quota'));
        quotaReq[0].error(new ProgressEvent('http error'), { status: 404, statusText: 'Not Found' });
        tick();
        fixture.detectChanges();
        // The client receives only the string
        // "Http failure response for .../list?...: 404 Not Found".
        expect(component.error).toBe('File operation failed (HTTP 404)');
        expect((fixture.nativeElement as HTMLElement).querySelector('#filesErrorState')).not.toBeNull();
        httpMock.verify();
        tick(2000);
    }));
});

describe('FilesDeskComponent with a non-HTTP error in the chain (audit cycle 3)', () => {
    // Adversarial probe: a middleware failure that is NOT an
    // HttpErrorResponse and not a string must not crash the error adapter
    // (handleError runs matchAll etc. only on shapes it actually understands).
    class JunkErrorInterceptor implements HttpInterceptor {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
            return next.handle(req).pipe(catchError(() => throwError(() => new Error('boom'))));
        }
    }

    let component: FilesDeskComponent;
    let fixture: ComponentFixture<FilesDeskComponent>;

    beforeEach(() => {
        TestBed.configureTestingModule({
            declarations: [FilesDeskComponent],
            imports: [
                NoopAnimationsModule,
                HttpClientTestingModule,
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
                STUB_MAT_ICON_REGISTRY,
                { provide: HTTP_INTERCEPTORS, useClass: JunkErrorInterceptor, multi: true },
            ],
        });
        fixture = TestBed.createComponent(FilesDeskComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('path', '/docs');
    });

    it('falls back to the generic message without crashing', fakeAsync(() => {
        fixture.detectChanges(); // fires the initial list + quota GETs
        const httpMock = TestBed.inject(HttpTestingController);
        const listReq = httpMock.match((req) => req.url.startsWith('/rest/v1/files/list'));
        expect(listReq.length).toBe(1);
        listReq[0].error(new ProgressEvent('x'), { status: 500, statusText: 'Server Error' });
        const quotaReq = httpMock.match((req) => req.url.startsWith('/rest/v1/files/quota'));
        quotaReq[0].error(new ProgressEvent('x'), { status: 500, statusText: 'Server Error' });
        tick();
        fixture.detectChanges();
        expect(component.error).toBe('File operation failed');
        expect((fixture.nativeElement as HTMLElement).querySelector('#filesErrorState')).not.toBeNull();
        httpMock.verify();
        tick(2000);
    }));
});
