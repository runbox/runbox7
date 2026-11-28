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

import { Component, OnInit, ViewChild } from '@angular/core';
import { MatSidenav } from '@angular/material/sidenav';

import { MobileQueryService, ScreenSize } from '../mobile-query.service';
import { FilesDeskComponent } from './files-desk.component';
import { FolderTreeComponent } from './folder-tree.component';

@Component({
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'files-app',
    templateUrl: 'files-app.component.html',
    styleUrls: ['files-app.component.scss'],
})
export class FilesAppComponent implements OnInit {
    @ViewChild('sidemenu') sideMenu: MatSidenav;
    @ViewChild(FilesDeskComponent) desk: FilesDeskComponent;
    @ViewChild(FolderTreeComponent) tree: FolderTreeComponent;

    path = '/';
    mobile = false;

    constructor(private mobileQuery: MobileQueryService) { }

    ngOnInit(): void {
        this.mobile = this.mobileQuery.screenSize === ScreenSize.Phone;
        this.mobileQuery.screenSizeChanged.subscribe((size: ScreenSize) => this.mobile = size === ScreenSize.Phone);
    }

    navigate(path: string): void {
        this.path = path;
        if (this.mobile && this.sideMenu) {
            this.sideMenu.close();
        }
    }

    reloadTree(): void {
        if (this.tree) {
            this.tree.ngOnInit();
        }
    }
}
