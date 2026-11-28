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
// Runbox 7 is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
// General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Runbox 7. If not, see <https://www.gnu.org/licenses/>.
// ---------- END RUNBOX LICENSE ----------

import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, ReplaySubject, Subscription, of } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';

// Capability gate for the native Files feature. The /rest/v1/files/* REST
// endpoints are a proposal that Runbox's production backend does not serve
// yet (only the e2e mock does). Until a probe proves the backend answers the
// documented contract, the app must keep using the legacy Runbox 6 Files
// interface and must not offer native-only affordances (composer "attach
// from Files", mailviewer "save to Files") that would hit endpoints which do
// not exist.
//
// Audit finding 3: an HTTP 200 is NOT proof of capability. Production
// rbwebmail answers unknown /rest paths with HTTP 200 + an error envelope
// ({status: "error", msg: "Not supported"}), so the probe must validate the
// documented quota schema before saying "available" -- and must fail closed
// (with a reason) on anything else.
//
// Audit round 4 (F3): validation must be type-strict. The OpenAPI contract
// declares used/quota as `type: integer`, so strings ('0'), booleans and
// null must be REJECTED without Number() coercion -- coercion turns garbage
// ({used: null} -> 0) into a false "available" verdict.
// Quota semantics against the contract:
//  * quota <= 0: no Runbox plan has a zero/negative byte quota, so such an
//    answer means the endpoint is NOT serving the contract -> not available.
//  * used > quota: a legitimate state (plans shrink; mail+files share the
//    quota). A backend answering it IS capable -- refusing capability here
//    would lock users out of the very UI that lets them free up space.
export type CapabilityState = 'unknown' | 'available' | 'unavailable';

@Injectable({ providedIn: 'root' })
export class FilesAvailabilityService {
    // Default `unknown` => treated as not-available by every consumer until
    // a probe CONFIRMS capability under the strict schema, the safe choice.
    private _state: CapabilityState = 'unknown';
    // In-flight (or cached-for-this-state) probe shared by all consumers so
    // exactly one request is ever made per capability decision.
    private pending: ReplaySubject<boolean> = null;
    // The HTTP chain behind `pending`, kept so expire() can CANCEL it, and
    // a settled flag so a probe is never completed twice.
    private pendingSub: Subscription = null;
    private pendingSettled = false;

    constructor(
        private http: HttpClient,
    ) { }

    get available$(): Observable<boolean> {
        // Cold-ish semantics for consumers: emits the decision as soon as it
        // is known (immediately if cached, after the probe otherwise).
        return this.check();
    }

    get available(): boolean {
        return this._state === 'available';
    }

    get state(): CapabilityState {
        return this._state;
    }

    /**
     * Drop the cached verdict (logout, login transition, settings change).
     * The next consumer re-probes; until then nothing native activates. This
     * is what keeps auth transitions honest: a capability learned in one
     * session must not survive into another.
     *
     * Audit round 4 (F4): an in-flight probe must DIE, not linger. expire()
     * cancels the HTTP chain AND settles every subscriber of the obsolete
     * probe deterministically with `false` (the fail-closed value), so no
     * consumer -- least of all a router guard -- can hang forever waiting
     * for a response that will now never be believed.
     */
    expire(): void {
        const stale = this.pending;
        const staleWasSettled = this.pendingSettled;
        this.pending = null;
        this.pendingSub?.unsubscribe();
        this.pendingSub = null;
        this.pendingSettled = false;
        this._state = 'unknown';
        if (stale && !staleWasSettled) {
            // Complete exactly once; anyone still listening gets the safe
            // answer instead of an observable that never emits.
            stale.next(false);
            stale.complete();
        }
    }

    /**
     * Probe once per capability decision; concurrent callers share a single
     * request, and 'available'/'unavailable' are cached until `expire()`.
     * The probe is GET /rest/v1/files/quota -- the endpoint both the
     * contract and the mock document; nothing else is trusted.
     */
    check(): Observable<boolean> {
        if (this._state === 'available') {
            return of(true);
        }
        if (this._state === 'unavailable') {
            return of(false);
        }
        if (this.pending) {
            return this.pending.asObservable();
        }
        const shared = new ReplaySubject<boolean>(1);
        this.pending = shared;
        this.pendingSettled = false;
        try {
            this.pendingSub = this.http.get('/rest/v1/files/quota').pipe(
                // A backend that accepts the connection but never answers
                // must not leave consumers (or the router guard) hanging.
                timeout(10000),
                catchError(() => {
                    // HTTP-level failures (404/401/5xx from a real server,
                    // network errors, timeouts) all say: the contract is not
                    // being served. Auth-error responses may have been
                    // consumed upstream by the session refresh interceptor --
                    // that outcome must never be read as "available" either,
                    // so every error classifies closed.
                    this._settle(shared, false);
                    return of(false);
                }),
            ).subscribe((response) => {
                this._settle(shared, this.isQuotaResult(response));
            });
        } catch (err) {
            // Synchronous throws from the interceptor chain (e.g. error
            // envelopes routed by rmmhttpinterceptor) still mean: no
            // reliable capability answer.
            void err;
            this._settle(shared, false);
        }
        return shared.asObservable();
    }

    /**
     * Strict schema check for the quota answer: exactly the documented
     * { status: 'success', result: { used, quota } } envelope with genuine
     * (integer) numbers -- no coercion of strings/booleans/null, no
     * top-level shortcut shape, no non-finite values.
     */
    isQuotaResult(response: any): boolean {
        if (!response || typeof response !== 'object') {
            return false;
        }
        if (response.status !== 'success') {
            return false;
        }
        const result = response.result;
        if (!result || typeof result !== 'object') {
            return false;
        }
        const used: unknown = result.used;
        const quota: unknown = result.quota;
        if (typeof used !== 'number' || typeof quota !== 'number') {
            return false;
        }
        if (!Number.isInteger(used) || !Number.isInteger(quota)) {
            return false;
        }
        if (quota <= 0 || used < 0) {
            return false;
        }
        // used > quota is deliberately NOT rejected: over-quota is a real,
        // contract-valid state (see header comment).
        return true;
    }

    private _settle(shared: ReplaySubject<boolean>, available: boolean): void {
        // Only commit a verdict if this subject is still the current probe
        // AND has not settled yet (a concurrent expire() must be able to
        // invalidate it, and nothing may complete a subject twice).
        if (this.pending !== shared || this.pendingSettled) {
            return;
        }
        this.pendingSettled = true;
        this._state = available ? 'available' : 'unavailable';
        shared.next(available);
        shared.complete();
    }
}
