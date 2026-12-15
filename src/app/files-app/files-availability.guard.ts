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

import { Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { FilesAvailabilityService } from './files-availability.service';

/**
 * Audit finding 3 (direct navigation): typing `/files` into the address bar
 * while the backend does not serve the Files REST contract must NOT render
 * the native module against a non-existent API, and must NOT loop.
 *
 * The guard is attached to the NATIVE child route (`''`) only -- never to
 * the `/files/legacy` sibling -- so its one allowed redirect terminates on
 * the first hop. It returns a UrlTree (resolved by the router as a single
 * navigation) instead of imperatively navigating, so there is no racing
 * cancel/redirect and no cycle is even constructible.
 */
@Injectable({ providedIn: 'root' })
export class FilesAvailabilityGuard implements CanActivate {
    constructor(
        private availability: FilesAvailabilityService,
        private router: Router,
    ) { }

    canActivate(): Observable<boolean | UrlTree> {
        return this.availability.check().pipe(
            map((available) => available ? true : this.router.parseUrl('/files/legacy')),
        );
    }
}
