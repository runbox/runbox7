// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2018 Runbox Solutions AS (runbox.com).
//
// This file is part of Runbox 7.
//
// Runbox 7 is free software: You can redistribute it and/or modify it
// under the terms of the GNU General Public License as published by the
// Free Software Foundation as published by the Free Software Foundation,
// either version 3 of the License, or (at your option) any later version.
//
// Runbox 7 is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
// General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Runbox 7. If not, see <https://www.gnu.org/licenses/>.
// ---------- END RUNBOX LICENSE ----------

import { HttpClient } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { FilesAvailabilityGuard } from './files-availability.guard';
import { FilesAvailabilityService } from './files-availability.service';

// Audit finding 3 regression matrix. Production rbwebmail answers unknown
// /rest paths with HTTP 200 + {status:'error', msg:'Not supported'}, so an
// HTTP 200 alone must NEVER mark the native Files backend as available.
// Every case below pins one decision the probe must get right, and the
// guard cases pin the no-loop direct-navigation contract.
describe('FilesAvailabilityService (audit F3)', () => {
    let service: FilesAvailabilityService;
    let httpMock: HttpTestingController;

    const probeResult = (expected = true): any => {
        if (!expected) {
            httpMock.expectNone('/rest/v1/files/quota');
            return null;
        }
        const req = httpMock.match('/rest/v1/files/quota');
        return req.length ? req[req.length - 1] : null;
    };

    // Subscribe and capture the latest emitted decision.
    const decisions = (s: FilesAvailabilityService): boolean[] => {
        const seen: boolean[] = [];
        s.available$.subscribe((v) => seen.push(v));
        return seen;
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule],
            providers: [FilesAvailabilityService],
        });
        service = TestBed.inject(FilesAvailabilityService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        httpMock.verify();
    });

    it('starts unknown and probes on demand', () => {
        expect(service.state).toEqual('unknown');
        expect(service.available).toBe(false);
        const seen = decisions(service);
        expect(service.state).toEqual('unknown');
        expect(seen.length).toEqual(0);
        const req = probeResult();
        req.flush({ status: 'success', result: { used: 1, quota: 100 } });
        expect(service.state).toEqual('available');
        expect(seen).toEqual([true]);
    });

    it('is NOT fooled by an HTTP 200 error envelope (the exact audit case)', () => {
        const seen = decisions(service);
        probeResult().flush({ status: 'error', msg: 'Not supported' });
        expect(seen).toEqual([false]);
        expect(service.available).toBe(false);
        expect(service.state).toEqual('unavailable');
    });

    it('rejects malformed quota bodies instead of guessing', () => {
        const malformed: any[] = [
            { status: 'success' },                                   // no result
            { status: 'success', result: {} },                       // empty result
            { status: 'success', result: { used: 1 } },              // quota missing
            { status: 'success', result: { quota: 10 } },            // used missing
            { status: 'success', result: { used: 'x', quota: 10 } }, // non numeric
            { status: 'success', result: { used: NaN, quota: 10 } }, // non finite
            { status: 'success', result: { used: 10, quota: 0 } },   // zero quota
            { status: 'success', result: { used: -1, quota: 10 } },  // negative used
            { status: 'success', result: { used: 11, quota: 10 } },  // used > quota
            { status: 'ok', result: { used: 1, quota: 10 } },        // wrong envelope
            'quota says hi',                                         // non object
            null,
        ];
        for (const body of malformed) {
            const seen = decisions(service);
            probeResult().flush(body);
            expect(seen).toEqual([false]);
            expect(service.state).toEqual('unavailable');
            service.expire();
            httpMock.expectNone('/rest/v1/files/quota');
        }
    });

    it('fails closed on HTTP errors and on auth responses', () => {
        for (const status of [401, 403, 404, 500, 503]) {
            const seen = decisions(service);
            probeResult().flush('', { status, statusText: 'nope' });
            expect(seen).toEqual([false]);
            expect(service.state).toEqual('unavailable');
            service.expire();
        }
    });

    it('fails closed when the probe never answers (timeout)', () => {
        const seen = decisions(service);
        const req = probeResult();
        // The probe carries its own timeout operator; simulate the dead
        // backend by erroring the request the way HttpTimeout would.
        req.error(new ErrorEvent('timeout'));
        expect(seen).toEqual([false]);
        expect(service.state).toEqual('unavailable');
    });

    it('sends exactly one probe for concurrent consumers', () => {
        const a = decisions(service);
        const b = decisions(service);
        service.check().subscribe();
        const reqs = httpMock.match('/rest/v1/files/quota');
        expect(reqs.length).toEqual(1);
        reqs[0].flush({ status: 'success', result: { used: 1, quota: 100 } });
        expect(a).toEqual([true]);
        expect(b).toEqual([true]);
    });

    it('caches the decision until expire() (no re-probe storms)', () => {
        decisions(service);
        probeResult().flush({ status: 'success', result: { used: 1, quota: 100 } });
        const seenAgain = decisions(service);
        expect(seenAgain).toEqual([true]);
        httpMock.expectNone('/rest/v1/files/quota');
    });

    it('re-probes after expire() and never trusts a stale answer', () => {
        const first = decisions(service);
        const req = probeResult();
        req.flush({ status: 'success', result: { used: 1, quota: 100 } });
        expect(first).toEqual([true]);
        expect(service.available).toBe(true);

        // Auth transition: the cached verdict must be dropped immediately...
        service.expire();
        expect(service.state).toEqual('unknown');
        expect(service.available).toBe(false);

        // ...and a response that was still in flight when we expired must
        // not resurrect the old decision.
        const second = decisions(service);
        const req2 = probeResult();
        expect(req2.request.url).toContain('/rest/v1/files/quota');
        service.expire(); // expire the SECOND probe too, before it answers
        expect(second.length).toEqual(0);
        req2.flush({ status: 'success', result: { used: 1, quota: 100 } });
        expect(second.length).toEqual(0);
        expect(service.state).toEqual('unknown');
    });

    it('accepts only the documented success envelope with a numeric schema', () => {
        const seen = decisions(service);
        probeResult().flush({ status: 'success', result: { used: 0, quota: 1 } });
        expect(seen).toEqual([true]);
        expect(service.isQuotaResult({ status: 'success', result: { used: 5, quota: 5 } }))
            .toBe(true);
    });
});

describe('FilesAvailabilityGuard (audit F3: direct navigation, no loops)', () => {
    let guard: FilesAvailabilityGuard;
    let httpMock: HttpTestingController;
    let parsed: string[];

    beforeEach(() => {
        parsed = [];
        const routerMock = {
            parseUrl: (url: string) => {
                parsed.push(url);
                return { __urlTree: url };
            },
        };
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule],
            providers: [
                FilesAvailabilityService,
                FilesAvailabilityGuard,
                { provide: Router, useValue: routerMock },
            ],
        });
        guard = TestBed.inject(FilesAvailabilityGuard);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        httpMock.verify();
    });

    const activate = (): any => {
        let outcome: any = 'pending';
        guard.canActivate().subscribe((v) => outcome = v);
        return () => outcome;
    };

    it('allows activation when the backend confirms the quota schema', () => {
        const outcome = activate();
        httpMock.expectOne('/rest/v1/files/quota')
            .flush({ status: 'success', result: { used: 1, quota: 100 } });
        expect(outcome()).toBe(true);
        expect(parsed.length).toEqual(0);
    });

    it('redirects to /files/legacy for an HTTP 200 error envelope', () => {
        const outcome = activate();
        httpMock.expectOne('/rest/v1/files/quota')
            .flush({ status: 'error', msg: 'Not supported' });
        expect(outcome()).toEqual({ __urlTree: '/files/legacy' });
        expect(parsed).toEqual(['/files/legacy']);
    });

    it('redirects to /files/legacy on HTTP failure and answers exactly one redirect', () => {
        const outcome = activate();
        httpMock.expectOne('/rest/v1/files/quota').flush('', { status: 404, statusText: 'nope' });
        expect(outcome()).toEqual({ __urlTree: '/files/legacy' });
        // One single hop to the (unguarded) landing -- the router then never
        // consults this guard again for /files/legacy, so no loop exists.
        expect(parsed.length).toEqual(1);
    });
});
