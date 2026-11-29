// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2024 Runbox Solutions AS (runbox.com).
//
// This file is part of Runbox 7.
//
// Runbox 7 is free software: You can redistribute it and/or modify it
// under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Runbox 7 is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
// General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Runbox 7. If not, see <https://www.gnu.org/licenses/>.
// ---------- END RUNBOX LICENSE ----------

import { AsyncSubject, of, throwError } from 'rxjs';

import { ComposeComponent } from './compose.component';

// Audit round 4, finding F5: attachFromFilesClicked() could overlap
// ANOTHER attachment session or a desk-initiated uploadFiles(). All
// of them write the shared uploadRequest / uploadingFiles /
// uploadProgress state, so two writers meant clobbered uploads: the
// first request lost its progress feed and its completion handler.
// The component now uses its existing convention (dropFiles refuses
// while uploadingFiles is non-empty) as a real guard: one attach
// session at a time, and no new upload session while one is in
// flight.
//
// The component is built directly with fakes for the four services
// these code paths touch (snackBar, http, dialog, NgZone); the rest
// of the constructor arguments are never dereferenced on these paths.

class FakeSnack {
    opens: string[] = [];
    open(message: string) {
        this.opens.push(message);
        return { onAction: () => ({}) };
    }
}

/** http fakes: GET view returns the given per-path responder, request()
 *  captures the upload HttpRequest and NEVER responds (the upload stays
 *  in flight -- exactly the state a second concurrent call used to
 *  clobber). */
class FakeHttp {
    requests: any[] = [];
    constructor(public responders: { [path: string]: () => any; }) {}

    get(url: string) {
        const match = /path=([^&]+)/.exec(url);
        const path = match ? decodeURIComponent(match[1]) : url;
        const responder = this.responders[path];
        return responder ? responder() : throwError(new Error('no view responder for ' + path));
    }

    request(req: any) {
        this.requests.push(req);
        return new AsyncSubject<any>(); // stays pending forever
    }
}

describe('ComposeComponent attachment session (audit round 4 F5)', () => {
    let comp: ComposeComponent;
    let snack: FakeSnack;
    let http: FakeHttp;
    let dialogOpens: number;
    let dialogResult: any;

    const newFile = (name: string) => new File(['contents'], name);

    function rebuildWithHttp(fakeHttp: FakeHttp): ComposeComponent {
        http = fakeHttp;
        const dialog = {
            open: () => {
                dialogOpens++;
                return { afterClosed: () => ({ toPromise: () => Promise.resolve(dialogResult) }) };
            },
        };
        const ngZone = { run: (fn: () => any) => fn() };
        const recipients = { recentlyUsed: of([]) };
        const prefs = { preferences: of(new Map<string, string>()), prefGroup: 'mockgroup' };
        const anyArg = (x: any) => x;
        return new ComposeComponent(
            anyArg(null), anyArg(snack), anyArg(null), anyArg(null), anyArg(null),
            anyArg(fakeHttp), anyArg(null), anyArg(null), anyArg(null), anyArg(dialog),
            anyArg(recipients), anyArg(prefs), anyArg(ngZone), anyArg(null),
        );
    }

    beforeEach(() => {
        snack = new FakeSnack();
        dialogOpens = 0;
        dialogResult = null;
        comp = rebuildWithHttp(new FakeHttp({}));
    });

    const viewBlob = () => of(new Blob(['filebytes'], { type: 'application/octet-stream' }));

    // Baseline wiring (green already): the picker path attaches the
    // selection through ONE batched upload request.
    it('attaches the picker selection through a single batched upload', async () => {
        comp = rebuildWithHttp(new FakeHttp({ '/alpha.txt': viewBlob, '/beta.txt': viewBlob }));
        dialogResult = [{ path: '/alpha.txt', name: 'alpha.txt' },
                        { path: '/beta.txt', name: 'beta.txt' }];

        await comp.attachFromFilesClicked();

        expect(http.requests.length).toBe(1, 'one batched upload request');
        const formdata = http.requests[0].body as FormData;
        expect(formdata.getAll('attachment').length).toBe(2, 'both files in one request');
    });

    // F5: an attach session may not start while a desk upload is in
    // flight -- it would clobber the in-flight shared state.
    it('refuses to start a Files-attach session while an upload is in flight', async () => {
        comp.uploadFiles([newFile('desk.bin')]);
        expect(http.requests.length).toBe(1);

        await comp.attachFromFilesClicked();

        expect(dialogOpens).toBe(0, 'no picker while an upload runs');
        expect(http.requests.length).toBe(1, 'no second upload');
        expect(snack.opens.length).toBe(1, 'the user is told why');
    });

    // F5: two overlapping attach sessions must not both run.
    it('ignores a second attach click while one session is still open', async () => {
        comp = rebuildWithHttp(new FakeHttp({ '/alpha.txt': viewBlob }));
        dialogResult = [{ path: '/alpha.txt', name: 'alpha.txt' }];

        const first = comp.attachFromFilesClicked();
        const second = comp.attachFromFilesClicked();
        await Promise.all([first, second]);

        expect(dialogOpens).toBe(1, 'one session at a time');
        expect(http.requests.length).toBe(1, 'one upload from one session');
    });

    // F5 race: a desk upload starts while the picker is open and the
    // selection is being fetched. The session must notice before it
    // launches its own uploadFiles() into the live state.
    it('backs off when an upload starts while the picker is open', async () => {
        const fresh = new FakeHttp({
            '/late.txt': () => {
                // simulates a desk upload starting mid-fetch:
                comp.uploadFiles([newFile('desk.bin')]);
                return viewBlob();
            },
        });
        comp = rebuildWithHttp(fresh);
        dialogResult = [{ path: '/late.txt', name: 'late.txt' }];

        await comp.attachFromFilesClicked();

        expect(fresh.requests.length).toBe(1, 'attach session must not add a request');
        expect(snack.opens.length).toBe(1, 'the user is told why');
    });

    // Pin the existing partial-failure behaviour: a failing Files view
    // download must not sink the whole batch nor open a second one.
    it('attaches the files that downloaded when one view fetch fails', async () => {
        comp = rebuildWithHttp(new FakeHttp({
            '/ok.txt': viewBlob,
            '/gone.txt': () => throwError(new Error('404')),
        }));
        dialogResult = [{ path: '/ok.txt', name: 'ok.txt' },
                        { path: '/gone.txt', name: 'gone.txt' }];

        await comp.attachFromFilesClicked();

        expect(http.requests.length).toBe(1, 'the survivors upload in one request');
        const formdata = http.requests[0].body as FormData;
        expect(formdata.getAll('attachment').length).toBe(1, 'only the fetched file');
        expect(snack.opens.some((m) => m.indexOf('Could not fetch') >= 0))
            .toBe(true, 'the failed file is reported');
    });

    // F5: uploadFiles() itself must refuse to clobber an in-flight
    // upload (the paste/image path has no other guard), and must
    // release any waiting finishImageUpload waiter on refusal.
    it('refuses a nested uploadFiles() while an upload is in flight', () => {
        comp.uploadFiles([newFile('first.bin')]);
        expect(http.requests.length).toBe(1);

        const waiter: string[] = [];
        comp.finishImageUpload = new AsyncSubject<string>();
        comp.finishImageUpload.subscribe((value) => waiter.push(value));

        comp.uploadFiles([newFile('second.bin')]);

        expect(http.requests.length).toBe(1, 'no second request');
        expect(comp.uploadingFiles[0].name).toBe('first.bin', 'in-flight upload untouched');
        expect(snack.opens.length).toBe(1, 'refusal is visible');
        expect(waiter).toEqual([''], 'the paste waiter is released via the failure path');
    });
});
