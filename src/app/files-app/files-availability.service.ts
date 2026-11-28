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
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';

// Capability gate for the native Files feature. The /rest/v1/files/* REST
// endpoints are a proposal that Runbox's production backend does not serve
// yet (only the e2e mock does). Until a probe proves the backend is present,
// the app must keep using the legacy Runbox 6 Files interface and must not
// offer native-only affordances (composer "attach from Files", mailviewer
// "save to Files") that would hit endpoints which do not exist.
//
// The probe result is cached for the whole app session, and every consumer
// reads the same BehaviorSubject, so exactly one request is ever made.
@Injectable({ providedIn: 'root' })
export class FilesAvailabilityService {
    // Default false => legacy interface, the safe choice until proven otherwise.
    private _available$ = new BehaviorSubject<boolean>(false);
    private checked = false;

    constructor(private http: HttpClient) { }

    get available$(): Observable<boolean> {
        return this._available$.asObservable();
    }

    get available(): boolean {
        return this._available$.value;
    }

    // Performs the one-off probe. Called once from the app shell (the header
    // toolbar). Components that only need the current state subscribe to
    // available$ and never trigger a request themselves.
    check(): void {
        if (this.checked) {
            return;
        }
        this.checked = true;
        this.http.get('/rest/v1/files/quota').subscribe(
            () => this._available$.next(true),
            () => this._available$.next(false),
        );
    }
}
