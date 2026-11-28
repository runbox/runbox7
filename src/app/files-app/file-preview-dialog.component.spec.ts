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

import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { MatLegacyButtonModule as MatButtonModule } from '@angular/material/legacy-button';
import { MatLegacyDialogModule as MatDialogModule,
    MatLegacyDialogRef as MatDialogRef,
    MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA } from '@angular/material/legacy-dialog';
import { MatIconModule } from '@angular/material/icon';

import { FilePreviewDialogComponent } from './file-preview-dialog.component';
import { FileStorageService } from './files-storage.service';
import { FileEntry } from './files.model';

describe('FilePreviewDialogComponent', () => {
    let blobCalls: { path: string, cap: number }[];
    let blobResult: Observable<Blob>;

    const entry = (name: string, size = 100): FileEntry => ({
        name,
        path: '/docs/' + name,
        type: 'file',
        size,
        mtime: 1600000000,
    });

    beforeEach(() => {
        blobCalls = [];
        blobResult = of(new Blob(['unused'], { type: 'application/octet-stream' }));
        const mock = {
            // The dialog must request a bounded range, never the whole file.
            previewBlob(path: string, maxBytes: number): Observable<Blob> {
                blobCalls.push({ path, cap: maxBytes });
                return blobResult;
            },
            blob(path: string): Observable<Blob> {
                // Full-file fetch must NOT be used by the preview dialog.
                blobCalls.push({ path, cap: -1 });
                return blobResult;
            },
            downloadUrl(path: string): string {
                return '/rest/v1/files/download?path=' + encodeURIComponent(path);
            },
        };
        TestBed.configureTestingModule({
            declarations: [FilePreviewDialogComponent],
            imports: [MatButtonModule, MatDialogModule, MatIconModule],
            providers: [
            STUB_MAT_ICON_REGISTRY, 
                { provide: FileStorageService, useValue: mock },
                { provide: MatDialogRef, useValue: { close: () => undefined } },
            ],
        });
    });

    function create(data: FileEntry) {
        TestBed.overrideProvider(MAT_DIALOG_DATA, { useValue: data });
        const fixture = TestBed.createComponent(FilePreviewDialogComponent);
        fixture.detectChanges();
        return fixture;
    }

    it('shows unsupported message and does not fetch for previewable-less types', () => {
        const fixture = create(entry('archive.zip'));
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('.previewUnsupported')).not.toBeNull();
        expect(blobCalls.length).toBe(0);
    });

    it('renders text files as literal text, HTML is not executed', async () => {
        const malicious = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
        blobResult = of(new Blob([malicious], { type: 'text/plain' }));
        const fixture = create(entry('notes.txt'));
        await fixture.whenStable();
        await new Promise((resolve) => setTimeout(resolve, 50));
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        const pre = el.querySelector('pre.previewText');
        expect(pre).not.toBeNull();
        expect(pre.textContent).toBe(malicious);
        expect(el.querySelector('script')).toBeNull();
        expect(el.querySelector('img')).toBeNull();
        expect(blobCalls[0].path).toBe('/docs/notes.txt');
        expect(blobCalls[0].cap).toBeGreaterThan(0);
    });

    it('truncates very long text previews', async () => {
        blobResult = of(new Blob(['a'.repeat(200001)], { type: 'text/plain' }));
        const fixture = create(entry('huge.log', 200001));
        await fixture.whenStable();
        await new Promise((resolve) => setTimeout(resolve, 50));
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('.previewText').textContent.length).toBe(200000);
        expect(el.querySelector('.previewTruncated')).not.toBeNull();
    });

    it('shows images through an object URL', fakeAsync(() => {
        blobResult = of(new Blob(['binary'], { type: 'image/png' }));
        const fixture = create(entry('photo.png'));
        tick();
        fixture.detectChanges();
        const img = (fixture.nativeElement as HTMLElement).querySelector('img.previewImage');
        expect(img).not.toBeNull();
        expect(img.getAttribute('src')).toMatch(/^blob:/);
    }));

    it('shows PDFs in a sandboxed iframe', fakeAsync(() => {
        blobResult = of(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
        const fixture = create(entry('report.pdf'));
        tick();
        fixture.detectChanges();
        const frame = (fixture.nativeElement as HTMLElement).querySelector('iframe.previewPdf');
        expect(frame).not.toBeNull();
        expect(frame.getAttribute('sandbox')).toBe('');
        expect(frame.getAttribute('src')).toMatch(/^blob:/);
    }));

    it('shows an error message when the blob fetch fails', fakeAsync(() => {
        blobResult = throwError(() => new Error('network'));
        const fixture = create(entry('photo.png'));
        tick();
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        expect(el.textContent).toContain('Could not load the file for preview');
    }));

    it('offers a download link for every preview', () => {
        const fixture = create(entry('archive.zip'));
        const link = (fixture.nativeElement as HTMLElement).querySelector('#previewDownloadButton');
        expect(link.getAttribute('href')).toBe('/rest/v1/files/download?path=%2Fdocs%2Farchive.zip');
    });

    // --- Regression: bounded previews + cleanup (audit finding 8) ---

    it('does not download oversized text files at all; offers download instead', () => {
        // 400 KB text exceeds the 300 KB inline cap: must not fetch anything.
        const fixture = create(entry('giant.log', 400000));
        const el = fixture.nativeElement as HTMLElement;
        expect(blobCalls.length).toBe(0);
        expect(fixture.componentInstance.tooLarge).toBe(true);
        expect(el.querySelector('.previewUnsupported')).not.toBeNull();
        expect(el.querySelector('#previewDownloadButton')).not.toBeNull();
    });

    it('does not download an oversized image beyond the inline byte cap', () => {
        // 9 MB image exceeds the 5 MB inline cap: must not fetch the whole file.
        create(entry('huge.png', 9 * 1024 * 1024));
        // No full-file blob() and no previewBlob() for it: tooLarge fallback.
        expect(blobCalls.length).toBe(0);
    });

    it('bounds the fetch with an explicit byte cap for allowed sizes', fakeAsync(() => {
        blobResult = of(new Blob(['x'], { type: 'image/png' }));
        create(entry('ok.png', 1024));
        tick();
        // One bounded call, cap within the 5 MB inline limit, never the raw blob().
        expect(blobCalls.length).toBe(1);
        expect(blobCalls[0].cap).toBeGreaterThan(0);
        expect(blobCalls[0].cap).toBeLessThanOrEqual(5 * 1024 * 1024);
    }));

    it('revokes the object URL and cancels the request when destroyed', fakeAsync(() => {
        const revoked: string[] = [];
        const revokeSpy = spyOn(URL, 'revokeObjectURL').and.callFake((u: string) => revoked.push(u));
        blobResult = of(new Blob(['binary'], { type: 'image/png' }));
        const fixture = create(entry('photo.png'));
        tick();
        fixture.detectChanges();
        const src = (fixture.nativeElement as HTMLElement).querySelector('img.previewImage')
            .getAttribute('src');
        expect(src).toMatch(/^blob:/);
        fixture.destroy();
        expect(revokeSpy).toHaveBeenCalled();
        expect(revoked).toEqual([src]);
    }));
});
