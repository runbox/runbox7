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

import { STUB_MAT_ICON_REGISTRY } from './files-test-icon-registry';

import { TestBed, ComponentFixture } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { Observable, of } from 'rxjs';

import { MatTreeModule } from '@angular/material/tree';
import { MatIconModule } from '@angular/material/icon';
import { MatLegacyButtonModule as MatButtonModule } from '@angular/material/legacy-button';

import { FolderTreeComponent, DirectoryNode } from './folder-tree.component';
import { FileStorageService } from './files-storage.service';
import { FilesChangesService } from './files-changes.service';
import { FileEntry } from './files.model';

const dir = (parent: string, name: string): FileEntry => ({
    name, path: (parent === '/' ? '' : parent) + '/' + name,
    type: 'directory', size: 0, mtime: 1, has_children: true,
});

describe('FolderTreeComponent', () => {
    let mock: { dirs: { [path: string]: FileEntry[] }, listAll(path: string): Observable<FileEntry[]> };
    let fixture: ComponentFixture<FolderTreeComponent>;
    let component: FolderTreeComponent;

    const many = (parent: string, n: number) =>
        Array.from({ length: n }, (_, i) => dir(parent, 'd' + i));

    beforeEach(() => {
        mock = {
            dirs: {},
            listAll(path: string): Observable<FileEntry[]> { return of(this.dirs[path] || []); },
        };
        mock.dirs['/'] = many('/', 30);            // far more than the mock's 25-item page
        mock.dirs['/d0'] = many('/d0', 40);        // nested folder with >25 subfolders
        TestBed.configureTestingModule({
            declarations: [FolderTreeComponent],
            imports: [NoopAnimationsModule, MatTreeModule, MatIconModule, MatButtonModule],
            providers: [
            STUB_MAT_ICON_REGISTRY, { provide: FileStorageService, useValue: mock }],
        });
        fixture = TestBed.createComponent(FolderTreeComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('enumerates every root folder, not just the first page', () => {
        expect(component.dataSource.data.length).toBe(30);
        const names = component.dataSource.data.map((n) => n.name);
        expect(names).toContain('d0');
        expect(names).toContain('d29');
    });

    it('loads all children of an expanded folder, not just the first 25', () => {
        const node = component.dataSource.data[0];
        expect(mock.dirs['/d0'].length).toBe(40);
        expect(node.path).toBe('/d0');
        expect(node.hasChildren).toBe(true);
        component.loadNode(node);
        expect(node.children.length).toBe(40);
        expect(node.loaded).toBe(true);
    });

    it('reloads the whole tree when a Files mutation is signalled', () => {
        const changes = TestBed.inject(FilesChangesService);
        // A new nested folder appears at the root after a create.
        mock.dirs['/'] = [...many('/', 30), dir('/', 'freshlyMade')];
        changes.notifyChange();
        fixture.detectChanges();
        const names = component.dataSource.data.map((n) => n.name);
        expect(names).toContain('freshlyMade');
        expect(component.dataSource.data.length).toBe(31);
    });

    it('a renamed folder is reflected even though it was expanded', () => {
        const node = component.dataSource.data[0];
        component.loadNode(node);            // expand /d0 (children cached)
        // Simulate a rename of the expanded node at the mock level.
        mock.dirs['/'] = mock.dirs['/'].map((e) =>
            e.name === 'd0' ? { ...e, name: 'renamed', path: '/renamed' } : e);
        TestBed.inject(FilesChangesService).notifyChange();
        fixture.detectChanges();
        const names = component.dataSource.data.map((n: DirectoryNode) => n.name);
        expect(names).not.toContain('d0');
        expect(names).toContain('renamed');
    });
});
