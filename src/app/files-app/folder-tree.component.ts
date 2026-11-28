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

    // Audit finding 5: the tree used to run reloads and node loads as
    // untracked, unordered requests. A slow response from an obsolete
    // refresh could overwrite newer state, requests could outlive the
    // component, background refreshes collapsed every expanded folder, and
    // a node whose listing failed could not be opened again.
    //
    // Fixes applied here:
    //  * every list subscription is tracked (changes$ + one request chain
    //    per reload generation) and CANCELLED on destroy or supersession;
    //  * a monotonic generation counter plus per-node request counters
    //    reject stale answers for the brief window when a chain is replaced
    //    rather than cancelled;
    //  * expanded folder paths are remembered and re-opened after reloads;
    //  * a failed node listing settles as empty but stays openable.
    private treeGeneration = 0;
    private nodeLoads = new Map<string, number>();
    private expandedPaths = new Set<string>();
    private generationSubs = new Map<number, Subscription>();
    // Nodes already opened WITHIN the current generation: repeat toggles of
    // the same folder must not re-fetch it, but a node seen for the first
    // time in a NEW generation must (that is how refreshes show new
    // children inside an expanded folder).
    private openedInGeneration = new Map<string, number>();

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
        // Track which folders the user has expanded (CDK hands the changed
        // entries to us; the tree control is the source of truth).
        this.subs.add(this.treeControl.expansionModel.changed.subscribe((change) => {
            for (const node of change.added) {
                this.expandedPaths.add(node.path);
            }
            for (const node of change.removed) {
                this.expandedPaths.delete(node.path);
            }
        }));
    }

    ngOnDestroy(): void {
        // Cancels every in-flight list: no response may touch state after
        // the component is gone.
        this.subs.unsubscribe();
        for (const sub of this.generationSubs.values()) {
            sub.unsubscribe();
        }
        this.generationSubs.clear();
    }

    // Called by the parent instead of (never) calling ngOnInit() again.
    reload(): void {
        this.reloadTree();
    }

    private reloadTree(): void {
        const generation = ++this.treeGeneration;
        this.nodeLoads.clear();
        // Enumerate *every* directory, not just the first page: a folder can
        // hold far more subfolders than the list endpoint returns per page.
        // Starting the new chain CANCELS the superseded one outright.
        this.generationSubs.get(generation - 1)?.unsubscribe();
        const sub = this.files.listAll('/').subscribe({
            next: (entries) => {
                if (generation !== this.treeGeneration) {
                    return; // defensive: the chain is cancelled by now
                }
                this.generationSubs.delete(generation);
                const roots = entries
                    .filter((entry) => entry.type === 'directory')
                    .map(toNode);
                this.dataSource.data = roots;
                // Re-open whatever the user had expanded before the refresh.
                for (const node of roots) {
                    if (this.expandedPaths.has(node.path)) {
                        this.loadNode(node);
                        this.treeControl.expand(node);
                    }
                }
            },
            error: () => {
                this.generationSubs.delete(generation);
                if (generation === this.treeGeneration) {
                    this.dataSource.data = [];
                }
            },
        });
        this.generationSubs.set(generation, sub);
    }

    hasChild(index: number, node: DirectoryNode): boolean {
        return node.hasChildren;
    }

    loadNode(node: DirectoryNode): void {
        if (!node.hasChildren) {
            return;
        }
        const generation = this.treeGeneration;
        if (node.loaded && this.openedInGeneration.get(node.path) === generation) {
            return; // already open in this generation: no re-fetch storm
        }
        const started = (this.nodeLoads.get(node.path) ?? 0) + 1;
        this.nodeLoads.set(node.path, started);
        // Re-opening replaces this generation's chain, cancelling its older
        // request instead of merely ignoring a late answer.
        this.generationSubs.get(generation)?.unsubscribe();
        const sub = this.files.listAll(node.path).subscribe({
            next: (entries) => {
                // Reject stale responses: superseded reload or newer request
                // for the same node.
                if (generation !== this.treeGeneration
                        || this.nodeLoads.get(node.path) !== started) {
                    return;
                }
                this.generationSubs.delete(generation);
                this.openedInGeneration.set(node.path, generation);
                node.children = entries
                    .filter((entry) => entry.type === 'directory')
                    .map(toNode);
                node.loaded = true;
                for (const child of node.children) {
                    if (this.expandedPaths.has(child.path)) {
                        this.loadNode(child);
                        this.treeControl.expand(child);
                    }
                }
                // re-assign to make the nested datasource notice the mutation
                this.dataSource.data = [...this.dataSource.data];
            },
            error: () => {
                this.generationSubs.delete(generation);
                if (generation === this.treeGeneration
                        && this.nodeLoads.get(node.path) === started) {
                    // Settle this attempt as loaded-but-empty so the spinner
                    // stops; hasChildren stays true so a later click retries.
                    node.loaded = true;
                    node.children = [];
                    this.dataSource.data = [...this.dataSource.data];
                }
            },
        });
        this.generationSubs.set(generation, sub);
    }

    open(node: DirectoryNode): void {
        this.navigate.emit(node.path);
    }
}
