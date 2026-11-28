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

import { Component } from '@angular/core';

/**
 * Audit finding 3: direct navigation to /files while the backend does not
 * serve the Files REST contract lands HERE instead of rendering a native
 * module against a missing API. The legacy Files app is a full-page Runbox 6
 * application (served at /files outside the Angular router, opened here with
 * target="rmm6"); it is NOT an Angular route, so this page is the single
 * terminus of the guard redirect: no router cycles are possible.
 */
@Component({
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'files-legacy-landing',
    template: `
      <div id="filesLegacyLanding" class="filesLegacyLanding">
        <h2>Files</h2>
        <p id="filesLegacyLandingMessage">
          The new Files interface is not available for this account yet.
        </p>
        <p>
          <a id="filesLegacyLandingLink" href="/files" target="rmm6">Open the Files interface in the old Runbox interface</a>
        </p>
      </div>
    `,
    styles: [`
      .filesLegacyLanding {
        padding: 1em 1.4em;
      }
    `],
})
export class FilesLegacyLandingComponent { }
