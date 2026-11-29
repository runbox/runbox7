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

import { TestBed, ComponentFixture } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';

import { MatTreeModule } from '@angular/material/tree';
import { MatIconModule } from '@angular/material/icon';
import { MatLegacyButtonModule as MatButtonModule } from '@angular/material/legacy-button';

import { STUB_MAT_ICON_REGISTRY } from './files-test-icon-registry';

import { FolderTreeComponent } from './folder-tree.component';
import { FileStorageService } from './files-storage.service';
import { FilesChangesService } from './files-changes.service';
import { FileEntry } from './files.model';

function dirEntry(name: string, hasChildren = false, path = '/' + name): FileEntry {
    return {
        name, path, type: 'directory', size: 0,
        mtime: 1704067200, has_children: hasChildren,
    };
}

function listResult(entries: FileEntry[], total = entries.length) {
    return { status: 'success', result: { total, offset: 0, limit: 200, entries } };
}

// Inside a matcher predicate Angular hands us the RAW wire-encoded params,
// so path comparisons decode before matching.
function pathMatches(r: { params: { get(k: string): string | null; }; }, want: string): boolean {
    return decodeURIComponent(r.params.get('path') ?? '') === want;
}

// Audit finding 5 regression suite: the folder tree used to run reloads and
// node loads as untracked, unordered requests -- a slow response from an
// obsolete refresh could overwrite newer state, requests could outlive the
// component, background refreshes collapsed expanded folders, and a node
// that failed to load could not be re-opened.
describe('FolderTreeComponent async lifecycle (audit F5)', () => {
    let component: FolderTreeComponent;
    let httpMock: HttpTestingController;
    let changes: FilesChangesService;

    beforeEach(() => {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule],
            providers: [FileStorageService, FilesChangesService],
        });
        const fixture = TestBed.createComponent(FolderTreeComponent);
        component = fixture.componentInstance;
        httpMock = TestBed.inject(HttpTestingController);
        changes = TestBed.inject(FilesChangesService);
        fixture.detectChanges(); // ngOnInit starts the first root load
    });

    afterEach(() => httpMock.verify({ ignoreCancelled: true }));

    function rootRequest(): TestRequest {
        return httpMock.expectOne((r) => pathMatches(r, '/') && r.params.get('offset') === '0');
    }

    function subRequest(): TestRequest {
        return httpMock.expectOne((r) => pathMatches(r, '/sub') && r.params.get('offset') === '0');
    }

    function isCancelled(req: TestRequest): boolean {
        return (req as unknown as { cancelled?: boolean; }).cancelled === true;
    }

    it('loads the root listing through the list endpoint', () => {
        rootRequest().flush(listResult([dirEntry('docs'), dirEntry('photos')]));
        expect(component.dataSource.data.map((n) => n.name)).toEqual(['docs', 'photos']);
    });

    it('cancels the older reload when a newer one starts', () => {
        // listAll() chains single-flight (switchMap), so starting reload #2
        // CANCELS reload #1's request outright: the older answer can never
        // land to overwrite the newer tree.
        const req1 = rootRequest();
        changes.notifyChange(); // starts a second root reload
        expect(isCancelled(req1)).toBe(true, 'the superseded root request must be cancelled');
        const req2 = rootRequest();
        req2.flush(listResult([dirEntry('newer')]));
        expect(component.dataSource.data.map((n) => n.name)).toEqual(['newer']);
    });

    it('applies nothing when a root response arrives after destroy', () => {
        // Destroy while the root load is in flight: the tracked subscription
        // is cancelled at teardown -- the request is cancelled outright and
        // no answer can reach the component.
        const req = rootRequest();
        component.ngOnDestroy();
        expect(isCancelled(req)).toBe(true, 'destroy must cancel the outstanding request');
        expect(component.dataSource.data.length).toBe(0,
            'destroyed component must not apply late responses');
    });

    it('cancels node requests when destroyed mid-load', () => {
        rootRequest().flush(listResult([dirEntry('sub', true)]));
        const node = component.dataSource.data[0];
        component.loadNode(node);
        const nodeReq = subRequest();
        component.ngOnDestroy();
        expect(isCancelled(nodeReq)).toBe(true, 'destroy must cancel outstanding node requests');
        expect(node.loaded).toBe(false);
        expect(node.children.length).toBe(0);
    });

    it('keeps only the newest answer when a node is re-requested', () => {
        // Forcing node.loaded = false (the refresh path) and calling
        // loadNode again cancels the older page request for the same node
        // and applies only the newest answer.
        rootRequest().flush(listResult([dirEntry('sub', true)]));
        const node = component.dataSource.data[0];
        component.loadNode(node);
        const stale = subRequest();
        node.loaded = false;
        component.loadNode(node); // fresh request for the same node
        expect(isCancelled(stale)).toBe(true, 'the superseded node request must be cancelled');
        const fresh = subRequest();
        fresh.flush(listResult([dirEntry('fresh-child')]));
        expect(node.children.map((n) => n.name)).toEqual(['fresh-child']);
    });

    it('preserves expanded folders across change-triggered reloads', () => {
        rootRequest().flush(listResult([dirEntry('sub', true)]));
        const node = component.dataSource.data[0];
        component.treeControl.expand(node);
        component.loadNode(node);
        subRequest().flush(listResult([dirEntry('inner')]));

        changes.notifyChange(); // refresh invalidates the tree
        rootRequest().flush(listResult([dirEntry('sub', true)]));
        // The refreshed 'sub' node must re-open and re-fetch its children.
        subRequest().flush(listResult([dirEntry('inner')]));
        const reread = component.dataSource.data[0];
        expect(component.treeControl.isExpanded(reread)).toBe(true);
        expect(reread.children.map((n) => n.name)).toEqual(['inner']);
    });
});

// Audit finding 5, second half: listAll() used to advance the offset by the
// page size it REQUESTED. When the backend caps responses below the request,
// entries were silently skipped -- folders with more children than one page
// showed up incomplete in the tree.
describe('FileStorageService.listAll paging (audit F5)', () => {
    let service: FileStorageService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
        service = TestBed.inject(FileStorageService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    function listPage(path: string, offset: string): TestRequest {
        return httpMock.expectOne((r) =>
            r.url === '/rest/v1/files/list'
            && pathMatches(r, path)
            && r.params.get('offset') === offset);
    }

    function pageContents(offset: string, count: number): FileEntry[] {
        return Array.from({ length: count }, (_, i) => dirEntry('e' + (Number(offset) + i)));
    }

    it('advances the offset by the number of entries actually returned', (done) => {
        const offsets: string[] = [];
        let collected: FileEntry[] | null = null;
        service.listAll('/big').subscribe((entries) => collected = entries);

        // Backend caps every page at 60 entries although 200 were requested:
        // the pager must follow the ACTUAL page sizes, not skip by 200.
        // 60+60+60+30 exactly fills the promised total of 210.
        const answer = (offset: string, count: number) => {
            const req = listPage('/big', offset);
            offsets.push(offset);
            req.flush(listResult(pageContents(offset, count), 210));
        };
        answer('0', 60);
        answer('60', 60);
        answer('120', 60);
        answer('180', 30);
        setTimeout(() => {
            expect(offsets).toEqual(['0', '60', '120', '180']);
            expect((collected as unknown as FileEntry[]).length).toBe(210);
            done();
        }, 0);
    });

    it('stops instead of spinning when a page makes no progress', (done) => {
        let emitted = 0;
        let collected: FileEntry[] | null = null;
        service.listAll('/weird').subscribe((entries) => { collected = entries; emitted++; });
        // Page 1 advances normally but promises far more than it delivers:
        listPage('/weird', '0').flush(listResult([dirEntry('only')], 999));
        // Page 2 returns NOTHING while total still claims 999: a client that
        // blindly advances offsets would request offset=1 forever. The pager
        // must halt and hand over the partial collection exactly once.
        listPage('/weird', '1').flush(listResult([], 999));
        setTimeout(() => {
            httpMock.expectNone((r) =>
                r.url === '/rest/v1/files/list' && pathMatches(r, '/weird'));
            expect(emitted).toBe(1);
            expect((collected as unknown as FileEntry[]).length).toBe(1);
            done();
        }, 0);
    });
});

// Audit round 4, finding F2: list subscriptions were tracked by tree
// GENERATION with one slot per generation, so opening folder B cancelled
// folder A's outstanding request ("unrelated folder requests cancel each
// other"), and a root reload only cancelled ONE chain of the previous
// generation. Tracking must be per directory path: re-requesting the same
// directory may replace its own predecessor, but sibling and nested loads
// must be independent, and a root reload must cancel EVERY outstanding
// request of the previous generation.
describe('FolderTreeComponent sibling concurrency (audit round 4 F2)', () => {
    let component: FolderTreeComponent;
    let httpMock: HttpTestingController;
    let changes: FilesChangesService;

    beforeEach(() => {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule],
            providers: [FileStorageService, FilesChangesService],
        });
        const fixture = TestBed.createComponent(FolderTreeComponent);
        component = fixture.componentInstance;
        httpMock = TestBed.inject(HttpTestingController);
        changes = TestBed.inject(FilesChangesService);
        fixture.detectChanges(); // ngOnInit starts the first root load
    });

    // Cancelled-but-unmatched requests linger in the controller's open set
    // by design; they are the very thing being asserted here.
    afterEach(() => httpMock.verify({ ignoreCancelled: true }));

    function requestFor(path: string): TestRequest {
        return httpMock.expectOne((r) =>
            pathMatches(r, path) && r.params.get('offset') === '0');
    }

    function isCancelled(req: TestRequest): boolean {
        return (req as unknown as { cancelled?: boolean; }).cancelled === true;
    }

    it('opening two sibling folders keeps BOTH requests outstanding', () => {
        requestFor('/').flush(listResult([dirEntry('alpha', true), dirEntry('beta', true)]));
        const [alpha, beta] = component.dataSource.data;
        component.loadNode(alpha);
        component.loadNode(beta); // must NOT cancel alpha's load
        const reqA = requestFor('/alpha');
        const reqB = requestFor('/beta');
        expect(isCancelled(reqA)).toBe(false, 'opening beta cancelled alphas load');
        reqB.flush(listResult([dirEntry('b-child')]));
        expect(isCancelled(reqA)).toBe(false, 'answering beta cancelled alphas load');
        reqA.flush(listResult([dirEntry('a-child')]));
        expect(beta.children.map((n) => n.name)).toEqual(['b-child']);
        expect(alpha.children.map((n) => n.name)).toEqual(['a-child']);
    });

    it('keeps sibling, nested and grandchild loads independent', () => {
        requestFor('/').flush(listResult([dirEntry('alpha', true), dirEntry('beta', true)]));
        const [alpha, beta] = component.dataSource.data;
        component.loadNode(alpha);
        component.loadNode(beta);
        requestFor('/beta').flush(listResult([dirEntry('boring')])); // beta done
        requestFor('/alpha').flush(listResult([dirEntry('adeep', true)]));
        const deep = alpha.children[0];
        component.loadNode(beta); // re-toggle: cached, no new request
        component.loadNode(deep); // nested third-level load
        const reqDeep = requestFor('/adeep');
        component.loadNode(component.dataSource.data[1]); // beta cached too
        expect(isCancelled(reqDeep)).toBe(false, 'nested load must survive its siblings');
        reqDeep.flush(listResult([dirEntry('grandchild')]));
        expect(deep.children.map((n) => n.name)).toEqual(['grandchild']);
        httpMock.expectNone((r) => pathMatches(r, '/beta') && r.params.get('offset') === '0');
    });

    it('a root reload cancels EVERY outstanding request of the previous generation', () => {
        requestFor('/').flush(listResult([dirEntry('alpha', true), dirEntry('beta', true)]));
        const [alpha, beta] = component.dataSource.data;
        component.loadNode(alpha);
        component.loadNode(beta);
        const reqA = requestFor('/alpha');
        const reqB = requestFor('/beta');
        changes.notifyChange(); // refresh -> new generation
        expect(isCancelled(reqA)).toBe(true, 'reload must cancel outstanding load A');
        expect(isCancelled(reqB)).toBe(true, 'reload must cancel outstanding load B');
        requestFor('/').flush(listResult([]));
    });

    it('restores MULTIPLE expanded directories after a refresh', () => {
        requestFor('/').flush(listResult([dirEntry('alpha', true), dirEntry('beta', true)]));
        const [alpha, beta] = component.dataSource.data;
        component.treeControl.expand(alpha);
        component.loadNode(alpha);
        requestFor('/alpha').flush(listResult([dirEntry('a-child')]));
        component.treeControl.expand(beta);
        component.loadNode(beta);
        requestFor('/beta').flush(listResult([dirEntry('b-child')]));

        changes.notifyChange(); // the desk refreshes the tree behind us
        requestFor('/').flush(listResult([dirEntry('alpha', true), dirEntry('beta', true)]));
        // Both remembered folders re-open SIMULTANEOUSLY: each restore load
        // must keep its own request alive despite the other starting.
        const reqA2 = requestFor('/alpha');
        const reqB2 = requestFor('/beta');
        expect(isCancelled(reqA2)).toBe(false, 'restoring beta cancelled alphas reload');
        reqB2.flush(listResult([dirEntry('b-child')]));
        expect(isCancelled(reqA2)).toBe(false, 'answering beta cancelled alphas reload');
        reqA2.flush(listResult([dirEntry('a-child')]));
        const [alpha2, beta2] = component.dataSource.data;
        expect(component.treeControl.isExpanded(alpha2)).toBe(true);
        expect(component.treeControl.isExpanded(beta2)).toBe(true);
        expect(alpha2.children.map((n) => n.name)).toEqual(['a-child']);
        expect(beta2.children.map((n) => n.name)).toEqual(['b-child']);
    });
});

// Audit cycle 2, confirmed defect: the tree's model expanded correctly --
// treeControl.isExpanded(node) true, node.children populated, dataSource
// re-assigned -- yet a live component dump of the SHIPPED app showed the
// rendered DOM still contained ONLY the root rows: the lazily loaded
// children were never inserted into the view at all (neither in the sidebar
// tree nor in the Move dialog). Every test above asserts model state, so
// none of them noticed. This suite renders the real Material tree template
// and asserts what the USER sees: rows appearing when a folder opens and
// disappearing when it closes.
describe('FolderTreeComponent renders opened children in the DOM (audit cycle 2)', () => {
    let fixture: ComponentFixture<FolderTreeComponent>;
    let component: FolderTreeComponent;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            declarations: [FolderTreeComponent],
            imports: [
                HttpClientTestingModule,
                NoopAnimationsModule,
                MatTreeModule,
                MatIconModule,
                MatButtonModule,
            ],
            providers: [
                FileStorageService,
                FilesChangesService,
                STUB_MAT_ICON_REGISTRY,
            ],
        });
        fixture = TestBed.createComponent(FolderTreeComponent);
        component = fixture.componentInstance;
        httpMock = TestBed.inject(HttpTestingController);
        fixture.detectChanges(); // ngOnInit starts the first root load
    });

    afterEach(() => httpMock.verify({ ignoreCancelled: true }));

    function requestFor(path: string): TestRequest {
        return httpMock.expectOne((r) =>
            pathMatches(r, path) && r.params.get('offset') === '0');
    }

    function clickToggle(name: string): void {
        const toggle = fixture.nativeElement
            .querySelector(`button[aria-label="Toggle folder ${name}"]`) as HTMLButtonElement | null;
        expect(toggle).toBeTruthy(`a toggle button for '${name}' must be rendered`);
        toggle?.click(); // a real user click: toggles expansion AND loads children
    }

    function renderedRows(): string[] {
        return Array.from(fixture.nativeElement.querySelectorAll('.treeFolder'))
            .map((el: Element) => (el.textContent ?? '').trim());
    }

    it('inserts a folders children into the DOM when it is toggled open', () => {
        requestFor('/').flush(listResult([dirEntry('sub', true), dirEntry('other')]));
        fixture.detectChanges();
        expect(renderedRows()).toEqual(['sub', 'other'],
            'the loaded root folders must be rendered');

        clickToggle('sub');

        requestFor('/sub').flush(listResult([dirEntry('inner-child')]));
        fixture.detectChanges();

        // Correct tree rendering is depth-first: the loaded child sits in
        // the DOM directly under its parent folder, not appended after the
        // roots. (Before the cycle-2 fix NOTHING was inserted at all.)
        expect(renderedRows())
            .toEqual(['sub', 'inner-child', 'other'], 'children must appear in the DOM');

        // And collapsing the folder must take them out of the DOM again.
        clickToggle('sub');
        fixture.detectChanges();
        expect(renderedRows())
            .toEqual(['sub', 'other'], 'children must be removed on collapse');

        // Re-expanding shows them WITHOUT a refetch (cached in this generation).
        clickToggle('sub');
        fixture.detectChanges();
        expect(renderedRows()).toEqual(['sub', 'inner-child', 'other']);
        httpMock.expectNone((r) => pathMatches(r, '/sub'));
    });

    it('re-renders children of an expanded folder after a background refresh', () => {
        requestFor('/').flush(listResult([dirEntry('sub', true)]));
        fixture.detectChanges();
        clickToggle('sub');
        requestFor('/sub').flush(listResult([dirEntry('inner-child')]));
        fixture.detectChanges();
        expect(renderedRows()).toEqual(['sub', 'inner-child']);

        // A Files mutation refreshes the whole tree; the expanded folder is
        // remembered and re-opened -- its children must be back in the DOM.
        component.reload();
        requestFor('/').flush(listResult([dirEntry('sub', true)]));
        fixture.detectChanges();
        requestFor('/sub').flush(listResult([dirEntry('inner-child'), dirEntry('new-sub')]));
        fixture.detectChanges();
        expect(renderedRows())
            .toEqual(['sub', 'inner-child', 'new-sub'], 'restored expansion must render children');
    });

    it('renders children at three levels of depth when expanded step by step (audit cycle 3)', () => {
        // Adversarial probe against the cycle-2 flat-pipeline fix: the
        // differ must keep inserting at EVERY depth, not just level 1.
        // Contract-faithful entries: like the mock server, every LIST
        // response carries FULL paths (path: p), not bare names.
        requestFor('/').flush(listResult([dirEntry('a', true, '/a')]));
        fixture.detectChanges();
        clickToggle('a');
        requestFor('/a').flush(listResult([dirEntry('b', true, '/a/b')]));
        fixture.detectChanges();
        expect(renderedRows()).toEqual(['a', 'b']);
        clickToggle('b');
        requestFor('/a/b').flush(listResult([dirEntry('leaf', false, '/a/b/leaf')]));
        fixture.detectChanges();
        expect(renderedRows())
            .toEqual(['a', 'b', 'leaf'], 'grandchildren must render under the expanded mid folder');
    });
});
