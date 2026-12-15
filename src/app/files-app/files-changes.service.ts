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
import { Observable, Subject } from 'rxjs';

// Signalled after any successful Files mutation (create, rename, move, copy,
// delete, upload) so sibling views such as the folder tree can refresh the
// affected nodes instead of showing stale cached children.
@Injectable({ providedIn: 'root' })
export class FilesChangesService {
    private changes = new Subject<void>();

    get changes$(): Observable<void> {
        return this.changes.asObservable();
    }

    notifyChange(): void {
        this.changes.next();
    }
}
