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

import { Injectable } from '@angular/core';
import { HttpClient, HttpEvent, HttpErrorResponse, HttpParams, HttpRequest } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';

import {
    FileEntry,
    FileListOptions,
    FileListResult,
    FileQuota,
    FileStorageError,
    UploadResult,
} from './files.model';

export interface FileStorageSettings {
    apiRoot: string;
}

// Protocol-agnostic client for the Files storage REST contract
// (see docs/files-rest-api.openapi.yaml). A WebDAV-backed production
// implementation only needs to serve the same shapes here.
@Injectable({ providedIn: 'root' })
export class FileStorageService {
    private settings: FileStorageSettings = { apiRoot: '/rest/v1/files' };

    constructor(private http: HttpClient) { }

    private url(operation: string): string {
        return this.settings.apiRoot + '/' + operation;
    }

    private params(): HttpParams {
        return new HttpParams();
    }

    // A 200 answer whose body is well-formed JSON but NOT the documented
    // result shape (legacy gateway envelope, proxy stub, half the contract)
    // must fail as an error: an undefined result used to flow into the desk
    // and blank it with no message at all.
    private expectListResult(response: any): FileListResult {
        const result = response && typeof response === 'object' ? response.result : null;
        if (!result || typeof result !== 'object'
                || !Array.isArray(result.entries) || typeof result.total !== 'number') {
            throw new FileStorageError('Unexpected response from storage server');
        }
        return result as FileListResult;
    }

    private expectQuotaResult(response: any): FileQuota {
        const result = response && typeof response === 'object' ? response.result : null;
        if (!result || typeof result !== 'object'
                || typeof result.used !== 'number' || !Number.isFinite(result.used)
                || typeof result.quota !== 'number' || !Number.isFinite(result.quota)) {
            throw new FileStorageError('Unexpected response from storage server');
        }
        return result as FileQuota;
    }

    list(path: string, options: FileListOptions = {}): Observable<FileListResult> {
        // Match upload()/downloadUrl(): encode the path explicitly so the
        // wire format is deterministic (%2F) regardless of Angular's
        // HttpParams defaults -- the mock and the unit tests both rely on
        // the exact query encoding.
        let params = this.params().set('path', path);
        if (options.offset !== undefined) {
            params = params.set('offset', options.offset.toString());
        }
        if (options.limit !== undefined) {
            params = params.set('limit', options.limit.toString());
        }
        if (options.search) {
            params = params.set('search', options.search);
        }
        if (options.sort) {
            params = params.set('sort', options.sort);
            params = params.set('order', options.order || 'asc');
        }
        return this.http.get(this.url('list'), { params }).pipe(
            map((res: any) => this.expectListResult(res)),
            catchError(this.handleError),
        );
    }

    // Enumerates *every* entry of a directory by paging through the list
    // endpoint until the reported total is reached. Used by the folder tree,
    // which must not stop at the first page the way a visible list may.
    listAll(path: string, options: FileListOptions = {}): Observable<FileEntry[]> {
        const pageSize = options.limit && options.limit > 0 ? options.limit : 200;
        const collected: FileEntry[] = [];
        const page = (offset: number): Observable<FileEntry[]> => this.list(path, {
            ...options, offset, limit: pageSize,
        }).pipe(switchMap((result) => {
            collected.push(...result.entries);
            // Audit finding 5: advance the offset by the number of entries
            // ACTUALLY returned, not by the page size we requested. Backends
            // may cap a response below the requested limit; skipping by the
            // requested size would silently drop entries (and the tree would
            // show an incomplete folder).
            const got = result.entries.length;
            if (got > 0 && collected.length < result.total) {
                return page(offset + got);
            }
            // Complete -- or the page made NO progress short of total (a
            // zero-entry page where more was promised). Halt either way --
            // never re-request the same offset forever -- and hand over
            // what we have in the SAME turn, before callers' bookkeeping.
            return of(collected);
        }));
        return page(0);
    }

    mkdir(path: string): Observable<unknown> {
        return this.http.post(this.url('mkdir'), { path }).pipe(catchError(this.handleError));
    }

    rename(path: string, newName: string): Observable<unknown> {
        return this.http.post(this.url('rename'), { path, newName }).pipe(catchError(this.handleError));
    }

    move(paths: string[], destination: string): Observable<unknown> {
        return this.http.post(this.url('move'), { paths, destination }).pipe(catchError(this.handleError));
    }

    copy(paths: string[], destination: string): Observable<unknown> {
        return this.http.post(this.url('copy'), { paths, destination }).pipe(catchError(this.handleError));
    }

    remove(paths: string[]): Observable<unknown> {
        return this.http.post(this.url('delete'), { paths }).pipe(catchError(this.handleError));
    }

    upload(path: string, file: File): Observable<HttpEvent<UploadResult>> {
        const data = new FormData();
        data.append('file', file, file.name);
        const request = new HttpRequest(
            'POST', this.url('upload') + '?path=' + encodeURIComponent(path), data,
            { reportProgress: true },
        );
        return this.http.request<UploadResult>(request).pipe(catchError(this.handleError));
    }

    // Fetches at most maxBytes of a file. Sent as an HTTP Range request so a
    // bounded preview never transfers more than it needs; a backend that does
    // not honour Range simply returns the whole file, and callers still cap the
    // decoded content on their side.
    previewBlob(path: string, maxBytes: number): Observable<Blob> {
        // Bounded preview negotiation per docs/preview-api-contract.md:
        // standard Range header for HTTP-aware backends AND the custom
        // rangeStart/rangeEnd query parameters for the /rest/v1/files
        // family. Range is advisory; the preview dialog still enforces the
        // cap on whatever the backend actually sends.
        return this.http.get(this.url('view'), {
            params: this.params()
                .set('path', path)
                .set('rangeStart', '0')
                .set('rangeEnd', String(maxBytes - 1)),
            responseType: 'blob',
            headers: { Range: 'bytes=0-' + (maxBytes - 1) },
        }).pipe(catchError(this.handleError));
    }

    blob(path: string): Observable<Blob> {
        return this.http.get(this.url('view'), {
            params: this.params().set('path', path),
            responseType: 'blob',
        }).pipe(catchError(this.handleError));
    }

    quota(): Observable<FileQuota> {
        return this.http.get(this.url('quota')).pipe(
            map((res: any) => this.expectQuotaResult(res)),
            catchError(this.handleError),
        );
    }

    downloadUrl(path: string): string {
        return this.url('download') + '?path=' + encodeURIComponent(path);
    }

    // Turns HTTP failures into actionable user-facing messages
    private handleError(response: HttpErrorResponse | FileStorageError | string): Observable<never> {
        if (response instanceof FileStorageError) {
            return throwError(() => response); // raised by our own validators
        }
        // The global RMMHttpInterceptorService rethrows EVERY HttpErrorResponse
        // as its message STRING ("Http failure response for <url>: <code>
        // <statusText>"), so in the shipped app a plain string -- not an
        // HttpErrorResponse -- is all this handler ever receives for HTTP
        // failures. Recover the status code from that string; without this,
        // network failures (status 0) silently degrade to the generic
        // "File operation failed" wording end to end.
        const httpError: HttpErrorResponse | undefined =
            response instanceof HttpErrorResponse ? response : undefined;
        let status: number | undefined = httpError ? httpError.status : undefined;
        if (httpError === undefined && typeof response === 'string') {
            const matches = Array.from(response.matchAll(/:\s*(\d{1,3})\s/g));
            if (matches.length) {
                // The status sits last: the URL itself could contain colons.
                status = parseInt(matches[matches.length - 1][1], 10);
            }
        }
        let message = 'File operation failed';
        if (status === 0) {
            message = 'Network error - the file storage server could not be reached';
        } else if (httpError && httpError.error && typeof httpError.error === 'object' && httpError.error.msg) {
            message = httpError.error.msg;
        } else if (httpError && httpError.error instanceof Blob) {
            message = 'File operation failed (HTTP ' + status + ')';
        } else if (httpError && httpError.statusText) {
            message = httpError.statusText;
        } else if (httpError === undefined && status !== undefined) {
            message = 'File operation failed (HTTP ' + status + ')';
        }
        return throwError(() => new FileStorageError(message, status));
    }
}

// Helper kept out of the service so dialogs can reuse it without HttpClient
export function entriesToNames(entries: FileEntry[]): string[] {
    return entries.map((entry) => entry.name);
}
