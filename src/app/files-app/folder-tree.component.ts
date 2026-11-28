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

import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { NestedTreeControl } from '@angular/cdk/tree';
import { MatTreeNestedDataSource } from '@angular/material/tree';
import { Subscription } from 'rxjs';

import { FileStorageService } from './files-storage.service';
import { FilesChangesService } from './files-changes.service';
import { FileEntry } from './files.model';

export interface DirectoryNode {
    name: string;
    path: string;
    hasChildren: boolean;
    loaded: boolean;
    children: DirectoryNode[];
}

function toNode(entry: FileEntry): DirectoryNode {
    return {
        name: entry.name,
        path: entry.path,
        hasChildren: entry.type === 'directory' && !!entry.has_children,
        loaded: false,
        children: [],
    };
}

@Component({
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'folder-tree',
    templateUrl: 'folder-tree.component.html',
})
export class FolderTreeComponent implements OnInit, OnDestroy {
    @Input() currentPath = '/';
    @Output() navigate = new EventEmitter<string>();

    treeControl = new NestedTreeControl<DirectoryNode>((node) => node.children);
    dataSource = new MatTreeNestedDataSource<DirectoryNode>();

    private subs = new Subscription();

    constructor(
        private files: FileStorageService,
        private changes: FilesChangesService,
    ) { }

    ngOnInit(): void {
        this.reloadTree();
        // Any successful Files mutation (create/rename/move/copy/delete/upload)
        // invalidates cached tree children, so rebuild from the root. A rename
        // of an already-expanded folder then shows the new name.
        this.subs.add(this.changes.changes$.subscribe(() => this.reloadTree()));
    }

    ngOnDestroy(): void {
        this.subs.unsubscribe();
    }

    private reloadTree(): void {
        // Enumerate *every* directory, not just the first page: a folder can
        // hold far more subfolders than the list endpoint returns per page.
        this.files.listAll('/').subscribe({
            next: (entries) => {
                this.dataSource.data = entries
                    .filter((entry) => entry.type === 'directory')
                    .map(toNode);
            },
            error: () => this.dataSource.data = [],
        });
    }

    hasChild(index: number, node: DirectoryNode): boolean {
        return node.hasChildren;
    }

    loadNode(node: DirectoryNode): void {
        if (node.loaded || !node.hasChildren) {
            return;
        }
        this.files.listAll(node.path).subscribe({
            next: (entries) => {
                node.children = entries
                    .filter((entry) => entry.type === 'directory')
                    .map(toNode);
                node.loaded = true;
                // re-assign to make the nested datasource notice the mutation
                this.dataSource.data = [...this.dataSource.data];
            },
            error: () => node.hasChildren = false,
        });
    }

    open(node: DirectoryNode): void {
        this.navigate.emit(node.path);
    }
}
