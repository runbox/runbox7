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
import { FlatTreeControl } from '@angular/cdk/tree';
import { MatTreeFlatDataSource, MatTreeFlattener } from '@angular/material/tree';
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
    // Depth annotation maintained by the tree flattener for the renderer;
    // it is written onto the SAME node object, keeping node identity stable
    // for the expansion model.
    level?: number;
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

    // Audit cycle 2: the nested datasource emitted ONLY the root array, so
    // the CDK node differ never saw the lazily loaded children: expanding a
    // folder updated the model (expansion + children) but inserted NOTHING
    // into the DOM -- subfolders stayed invisible in the sidebar and in the
    // Move dialog while the model claimed they were there.
    // The flat pipeline is Material's documented lazy-rendering pattern: on
    // EVERY data change OR expansion change the datasource re-emits the
    // visible (expansion-filtered) rows, and the node differ inserts or
    // removes exactly the delta in the DOM. The flattener writes the row
    // level onto the SAME node objects, so node identity -- expansion
    // model entries, differ tracking, cached children -- all survive.
    treeControl = new FlatTreeControl<DirectoryNode>(
        (node) => node.level ?? 0,
        (node) => node.hasChildren,
    );
    private treeFlattener = new MatTreeFlattener(
        (node: DirectoryNode, level: number) => Object.assign(node, { level }),
        (node: DirectoryNode) => node.level ?? 0,
        (node: DirectoryNode) => node.hasChildren,
        (node: DirectoryNode) => node.children,
    );
    dataSource = new MatTreeFlatDataSource(this.treeControl, this.treeFlattener);

    // Audit finding 5: the tree used to run reloads and node loads as
    // untracked, unordered requests. A slow response from an obsolete
    // refresh could overwrite newer state, requests could outlive the
    // component, background refreshes collapsed every expanded folder, and
    // a node whose listing failed could not be opened again.
    //
    // Fixes applied here:
    //  * every list subscription is tracked PER DIRECTORY PATH (plus the
    //    changes$ subscription) and CANCELLED on destroy, on a root reload,
    //    or when the SAME directory is re-requested -- never when an
    //    unrelated directory is opened (audit round 4: generation-keyed
    //    slots let sibling folder loads cancel each other);
    //  * a monotonic generation counter plus per-node request counters
    //    reject stale answers for the brief window when a chain is replaced
    //    rather than cancelled;
    //  * expanded folder paths are remembered and re-opened after reloads;
    //  * a failed node listing settles as empty but stays openable.
    private treeGeneration = 0;
    private nodeLoads = new Map<string, number>();
    private expandedPaths = new Set<string>();
    // Outstanding list chains keyed by the directory path they fetch
    // ('/' is the root). Keying by path is what keeps sibling expansions
    // independent: only the request for the very same path is superseded.
    private nodeSubs = new Map<string, Subscription>();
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
        for (const sub of this.nodeSubs.values()) {
            sub.unsubscribe();
        }
        this.nodeSubs.clear();
    }

    // Called by the parent instead of (never) calling ngOnInit() again.
    reload(): void {
        this.reloadTree();
    }

    private reloadTree(): void {
        const generation = ++this.treeGeneration;
        this.nodeLoads.clear();
        // A root reload belongs to a NEW generation: it supersedes EVERY
        // outstanding request of the previous one -- root and node loads
        // alike -- so nothing stale can apply afterwards.
        for (const sub of this.nodeSubs.values()) {
            sub.unsubscribe();
        }
        this.nodeSubs.clear();
        // Enumerate *every* directory, not just the first page: a folder can
        // hold far more subfolders than the list endpoint returns per page.
        const sub = this.files.listAll('/').subscribe({
            next: (entries) => {
                if (generation !== this.treeGeneration) {
                    return; // defensive: the chain is cancelled by now
                }
                this.nodeSubs.delete('/');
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
                // Unsubscribed (superseded) chains never run this handler,
                // so a delete here can only drop this chain's own slot.
                this.nodeSubs.delete('/');
                if (generation === this.treeGeneration) {
                    this.dataSource.data = [];
                }
            },
        });
        this.nodeSubs.set('/', sub);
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
        // Only a re-request of THIS very directory supersedes its own older
        // chain; requests for other directories stay untouched.
        this.nodeSubs.get(node.path)?.unsubscribe();
        const sub = this.files.listAll(node.path).subscribe({
            next: (entries) => {
                // Reject stale responses: superseded reload or newer request
                // for the same node.
                if (generation !== this.treeGeneration
                        || this.nodeLoads.get(node.path) !== started) {
                    return;
                }
                this.nodeSubs.delete(node.path);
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
                // re-assign so the datasource re-flattens: the differ then
                // inserts the newly loaded children rows into the DOM
                this.dataSource.data = [...this.dataSource.data];
            },
            error: () => {
                this.nodeSubs.delete(node.path);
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
        this.nodeSubs.set(node.path, sub);
    }

    open(node: DirectoryNode): void {
        this.navigate.emit(node.path);
    }
}
