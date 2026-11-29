// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2019 Runbox Solutions AS (runbox.com).
// 
// This file is part of Runbox 7.
// 
// Runbox 7 is free software: You can redistribute it and/or modify it
// under the terms of the GNU General Public License as published by the
// Free Software Foundation, either version 3 of the License, or (at your
// option) any later version.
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
import { Location } from '@angular/common';

import { FilesAvailabilityService } from '../files-app/files-availability.service';

@Injectable()
export class LogoutService {
    constructor(
        private location: Location,
        private filesAvail: FilesAvailabilityService,
    ) {

    }
    logout() {
        // Audit finding 3: a capability verdict learned in this session must
        // not survive an auth transition -- expire it immediately. (The
        // logout flow reloads the app anyway; the explicit expire keeps the
        // contract honest even if that reload ever stops happening.)
        this.filesAvail.expire();
        // logout via an iframe so that PWA does not open it in a new window/frame
        const logoutiframe: HTMLIFrameElement = document.createElement('iframe');
        logoutiframe.src = '/LOGOUT';
        logoutiframe.onload = () => {
            // Restart app on logout
            location.href = this.location.prepareExternalUrl('/');
        };
        document.documentElement.appendChild(logoutiframe);
    }
}
