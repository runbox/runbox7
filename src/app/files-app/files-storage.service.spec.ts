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

import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { HttpEventType } from '@angular/common/http';

import { FileStorageService } from './files-storage.service';
import { FileStorageError } from './files.model';

describe('FileStorageService', () => {
    let service: FileStorageService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule],
            providers: [FileStorageService],
        });
        service = TestBed.inject(FileStorageService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    it('list requests path/offset/limit/search/sort params and unwraps the result', (done) => {
        service.list('/Documents', { offset: 25, limit: 25, search: 'note', sort: 'mtime', order: 'desc' })
            .subscribe((result) => {
                expect(result.entries.length).toBe(1);
                expect(result.entries[0].name).toBe('notes.txt');
                expect(result.total).toBe(26);
                done();
            });
        const req = httpMock.expectOne((r) => r.url === '/rest/v1/files/list');
        expect(req.request.method).toBe('GET');
        expect(req.request.params.get('path')).toBe('/Documents');
        expect(req.request.params.get('offset')).toBe('25');
        expect(req.request.params.get('limit')).toBe('25');
        expect(req.request.params.get('search')).toBe('note');
        expect(req.request.params.get('sort')).toBe('mtime');
        expect(req.request.params.get('order')).toBe('desc');
        req.flush({
            status: 'success',
            result: {
                path: '/Documents', offset: 25, limit: 25, total: 26,
                entries: [{ name: 'notes.txt', path: '/Documents/notes.txt', type: 'file', size: 5, mtime: 1 }],
            },
        });
    });

    it('mkdir posts the full path', () => {
        let responded = false;
        service.mkdir('/New Folder').subscribe(() => responded = true);
        const req = httpMock.expectOne('/rest/v1/files/mkdir');
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual({ path: '/New Folder' });
        req.flush({ status: 'success' });
        expect(responded).toBe(true);
    });

    it('rename posts path and newName', () => {
        service.rename('/a/b.txt', 'c.txt').subscribe();
        const req = httpMock.expectOne('/rest/v1/files/rename');
        expect(req.request.body).toEqual({ path: '/a/b.txt', newName: 'c.txt' });
        req.flush({ status: 'success' });
    });

    it('move and copy post paths and destination', () => {
        service.move(['/a.txt'], '/Documents').subscribe();
        service.copy(['/b.txt', '/c.txt'], '/Photos').subscribe();
        const moveReq = httpMock.expectOne('/rest/v1/files/move');
        expect(moveReq.request.body).toEqual({ paths: ['/a.txt'], destination: '/Documents' });
        moveReq.flush({ status: 'success' });
        const copyReq = httpMock.expectOne('/rest/v1/files/copy');
        expect(copyReq.request.body).toEqual({ paths: ['/b.txt', '/c.txt'], destination: '/Photos' });
        copyReq.flush({ status: 'success' });
    });

    it('delete posts the paths to remove', () => {
        service.remove(['/a.txt', '/Documents']).subscribe();
        const req = httpMock.expectOne('/rest/v1/files/delete');
        expect(req.request.body).toEqual({ paths: ['/a.txt', '/Documents'] });
        req.flush({ status: 'success' });
    });

    it('upload sends a progress-reporting multipart POST with the target path', () => {
        const file = new File(['hello'], 'hello.txt', { type: 'text/plain' });
        let uploadStarted = false;
        service.upload('/Documents', file).subscribe((event) => {
            if (event.type === HttpEventType.Sent) {
                uploadStarted = true;
            }
        });
        const req = httpMock.expectOne('/rest/v1/files/upload?path=%2FDocuments');
        expect(req.request.method).toBe('POST');
        expect(req.request.reportProgress).toBe(true);
        expect(req.request.body instanceof FormData).toBe(true);
        expect((req.request.body as FormData).get('file')).toEqual(file);
        req.flush({ status: 'success', result: { files: ['hello.txt'] } });
        expect(uploadStarted).toBe(true);
    });

    it('quota returns unwrapped usage numbers', (done) => {
        service.quota().subscribe((quota) => {
            expect(quota.used).toBe(1024);
            expect(quota.quota).toBe(10485760);
            done();
        });
        const req = httpMock.expectOne('/rest/v1/files/quota');
        req.flush({ status: 'success', result: { used: 1024, quota: 10485760 } });
    });

    it('maps server error messages into FileStorageError', (done) => {
        service.rename('/a.txt', 'b.txt').subscribe(
            () => fail('should have failed'),
            (err: FileStorageError) => {
                expect(err.userMessage).toBe('A file with that name already exists');
                expect(err.httpStatus).toBe(409);
                done();
            },
        );
        const req = httpMock.expectOne('/rest/v1/files/rename');
        req.flush({ status: 'error', msg: 'A file with that name already exists' },
            { status: 409, statusText: 'Conflict' });
    });


    it('listAll pages through the list endpoint until every entry is collected', (done) => {
        const mk = (n: number, off: number) => Array.from({ length: n }, (_, i) => ({
            name: 'd' + (off + i), path: '/big/d' + (off + i), type: 'directory', size: 0, mtime: 1,
        }));
        const all: any[] = [];
        service.listAll('/big').subscribe((entries) => { all.push(...entries); });

        // First page: 200 entries but total says there are more, so it must request the next page.
        const req1 = httpMock.expectOne((r) => r.url === '/rest/v1/files/list' && r.params.get('offset') === '0');
        expect(req1.request.params.get('limit')).toBe('200');
        req1.flush({ status: 'success', result: {
            path: '/big', offset: 0, limit: 200, total: 250, entries: mk(200, 0) } });

        const req2 = httpMock.expectOne((r) => r.url === '/rest/v1/files/list' && r.params.get('offset') === '200');
        req2.flush({ status: 'success', result: {
            path: '/big', offset: 200, limit: 200, total: 250, entries: mk(50, 200) } });

        setTimeout(() => {
            expect(all.length).toBe(250);
            done();
        }, 0);
    });

    it('previewBlob requests only a bounded byte range', () => {
        let responded = false;
        service.previewBlob('/docs/big.pdf', 5242880).subscribe(() => responded = true);
        const req = httpMock.expectOne((r) => r.url === '/rest/v1/files/view'
            && r.params.get('path') === '/docs/big.pdf');
        expect(req.request.headers.get('Range')).toBe('bytes=0-5242879');
        // The custom query transport (docs/preview-api-contract.md) must be
        // sent too, so backends that do not speak standard Range can still
        // honour the bound.
        expect(req.request.params.get('rangeStart')).toBe('0');
        expect(req.request.params.get('rangeEnd')).toBe('5242879');
        expect(req.request.responseType).toBe('blob');
        req.flush(new Blob(['x'], { type: 'application/pdf' }));
        expect(responded).toBe(true);
    });

    it('downloadUrl url-encodes the path', () => {
        expect(service.downloadUrl('/My Documents/report one.pdf'))
            .toBe('/rest/v1/files/download?path=%2FMy%20Documents%2Freport%20one.pdf');
    });

    // Cycle-1 defect: the client blindly cast res.result for list and quota.
    // A 200 whose body is well-formed JSON but NOT the documented shape (a
    // legacy gateway envelope, a stubbed proxy) made `undefined` flow into
    // consumers: the desk threw on result.total, its error path read
    // err.userMessage -- undefined -- and the user saw an EMPTY folder with
    // no error message at all. Malformed success bodies must surface as an
    // error before they can blank the UI.
    it('turns a list 200 without the documented result into an error', (done) => {
        service.list('/docs').subscribe(
            () => fail('list must not emit for a malformed success body'),
            (err: FileStorageError) => {
                expect(err.userMessage).toBe('Unexpected response from storage server');
                done();
            },
        );
        const req = httpMock.expectOne((r) => r.url === '/rest/v1/files/list');
        req.flush({ status: 'success' });
    });

    it('rejects a list result whose entries/total have the wrong types', (done) => {
        service.list('/docs').subscribe(
            () => fail('list must not emit for a malformed result'),
            (err: FileStorageError) => {
                expect(err.userMessage).toBe('Unexpected response from storage server');
                done();
            },
        );
        const req = httpMock.expectOne((r) => r.url === '/rest/v1/files/list');
        req.flush({ status: 'success', result: { entries: 'not-an-array', total: '26' } });
    });

    it('turns a quota 200 with string-typed numbers into an error', (done) => {
        service.quota().subscribe(
            () => fail('quota must not emit for a malformed result'),
            (err: FileStorageError) => {
                expect(err.userMessage).toBe('Unexpected response from storage server');
                done();
            },
        );
        const req = httpMock.expectOne('/rest/v1/files/quota');
        req.flush({ status: 'success', result: { used: '1048', quota: 10485760 } });
    });

    it('listAll propagates the malformed-shape error instead of looping', (done) => {
        service.listAll('/docs').subscribe(
            () => fail('listAll must not emit for a malformed result'),
            (err: FileStorageError) => {
                expect(err.userMessage).toBe('Unexpected response from storage server');
                done();
            },
        );
        const req = httpMock.expectOne((r) => r.url === '/rest/v1/files/list');
        req.flush({ status: 'success', result: { path: '/docs', total: 999, entries: null } });
    });
});
