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

import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Observable, Subject, of } from 'rxjs';

import { MatLegacyDialogRef as MatDialogRef } from '@angular/material/legacy-dialog';

import { FilesAttachDialogComponent } from './files-attach-dialog.component';
import { FileStorageService } from './files-storage.service';
import { FileEntry, FileListOptions } from './files.model';

class MockAttachStorage {
    pages: { [key: string]: { entries: FileEntry[], total: number } } = {};
    listCalls: { path: string, offset: number, limit?: number }[] = [];
    listSubjects: Subject<any>[] = [];
    manual = false;

    list(path: string, options: FileListOptions): Observable<any> {
        this.listCalls.push({ path, offset: options.offset, limit: options.limit });
        if (this.manual) {
            const subject = new Subject<any>();
            this.listSubjects.push(subject);
            return subject;
        }
        const page = this.pages[path + '@' + (options.offset || 0)] || { entries: [], total: 0 };
        return of({ path, entries: page.entries, total: page.total, offset: options.offset, limit: options.limit });
    }
}

describe('FilesAttachDialogComponent', () => {
    let mock: MockAttachStorage;
    let closedWith: any;
    let refSpy: { close: (v?: any) => void };

    const file = (dir: string, name: string): FileEntry => ({
        name, path: dir + '/' + name, type: 'file', size: 10, mtime: 1600000000,
    });

    beforeEach(() => {
        mock = new MockAttachStorage();
        closedWith = undefined;
        refSpy = { close: (v?: any) => closedWith = v };
        TestBed.configureTestingModule({
            providers: [
            STUB_MAT_ICON_REGISTRY, 
                { provide: FileStorageService, useValue: mock },
                { provide: MatDialogRef, useValue: refSpy },
            ],
        });
    });

    function create() {
        const fixture = TestBed.createComponent(FilesAttachDialogComponent);
        fixture.detectChanges();
        return fixture;
    }

    it('keeps selections across folders and returns every one of them', () => {
        mock.pages['/A@0'] = { entries: [file('/A', 'a1.txt'), file('/A', 'a2.txt')], total: 2 };
        mock.pages['/B@0'] = { entries: [file('/B', 'b1.txt')], total: 1 };
        const fixture = create();
        const component = fixture.componentInstance;

        component.path = '/A';
        component.reload();
        component.toggleSelected(file('/A', 'a1.txt'), true);
        component.toggleSelected(file('/A', 'a2.txt'), true);

        // Navigate to a different folder and select there too.
        component.navigate('/B');
        fixture.detectChanges();
        component.toggleSelected(file('/B', 'b1.txt'), true);

        expect(component.selection.size).toBe(3);
        const names = component.selectedEntries().map((e) => e.name).sort();
        expect(names).toEqual(['a1.txt', 'a2.txt', 'b1.txt']);
        // Going back to /A must show the earlier picks still selected.
        component.navigate('/A');
        fixture.detectChanges();
        expect(component.selection.has('/A/a1.txt')).toBe(true);
    });

    it('the selected count equals the number of attachments submitted', fakeAsync(() => {
        mock.pages['/A@0'] = { entries: [file('/A', 'a1.txt'), file('/A', 'a2.txt')], total: 2 };
        mock.pages['/B@0'] = { entries: [file('/B', 'b1.txt')], total: 1 };
        const fixture = create();
        const component = fixture.componentInstance;
        component.path = '/A';
        component.reload();
        component.toggleSelected(file('/A', 'a1.txt'), true);
        component.toggleSelected(file('/A', 'a2.txt'), true);
        component.navigate('/B');
        component.toggleSelected(file('/B', 'b1.txt'), true);
        fixture.detectChanges();
        tick();
        fixture.detectChanges();

        const countEl = (fixture.nativeElement as HTMLElement).querySelector('#attachSelectedCount');
        expect(countEl.textContent.trim()).toBe('3 selected');

        ((fixture.nativeElement as HTMLElement).querySelector('#attachDoneButton') as HTMLButtonElement).click();
        expect(Array.isArray(closedWith)).toBe(true);
        expect(closedWith.length).toBe(component.selection.size);
        expect(closedWith.map((e: FileEntry) => e.path).sort())
            .toEqual(['/A/a1.txt', '/A/a2.txt', '/B/b1.txt']);
    }));

    it('keeps selections across pages of the same folder', () => {
        mock.pages['/big@0'] = { entries: [file('/big', 'p1.txt')], total: 2 };
        mock.pages['/big@25'] = { entries: [file('/big', 'p2.txt')], total: 2 };
        const fixture = create();
        const component = fixture.componentInstance;
        component.path = '/big';
        component.reload();
        component.toggleSelected(file('/big', 'p1.txt'), true);
        component.onPage({ length: 2, pageIndex: 1, pageSize: 25, previousPageIndex: 0 });
        component.toggleSelected(file('/big', 'p2.txt'), true);
        component.onPage({ length: 2, pageIndex: 0, pageSize: 25, previousPageIndex: 1 });
        expect(component.selection.size).toBe(2);
        expect(component.selectedEntries().map((e) => e.name).sort()).toEqual(['p1.txt', 'p2.txt']);
    });

    // Audit finding 2 (attach picker variant): the paginator's page-size
    // selector used to be ignored -- switching to 50/100 kept asking the
    // backend for 25-row pages. The dialog must honour PageEvent.pageSize.
    it('honours the paginator page size in the next listing request', () => {
        mock.pages['/big@0'] = { entries: [file('/big', 'p1.txt')], total: 60 };
        mock.pages['/big@50'] = { entries: [file('/big', 'p51.txt')], total: 60 };
        const fixture = create();
        const component = fixture.componentInstance;
        component.path = '/big';
        component.reload();
        component.onPage({ length: 60, pageIndex: 1, pageSize: 50, previousPageIndex: 0 });
        const lastCall = mock.listCalls[mock.listCalls.length - 1];
        expect(component.pageSize).toBe(50);
        expect(lastCall.limit).toBe(50);
        expect(lastCall.offset).toBe(50);
    });

    it('un-checking removes the selection', () => {
        mock.pages['/A@0'] = { entries: [file('/A', 'a1.txt')], total: 1 };
        const fixture = create();
        const component = fixture.componentInstance;
        component.path = '/A';
        component.reload();
        component.toggleSelected(file('/A', 'a1.txt'), true);
        expect(component.selection.size).toBe(1);
        component.toggleSelected(file('/A', 'a1.txt'), false);
        expect(component.selection.size).toBe(0);
    });

    it('discards an out-of-order listing response after navigating', fakeAsync(() => {
        mock.manual = true;
        const fixture = create();
        const component = fixture.componentInstance;
        component.path = '/A';
        component.reload();               // subject for /A
        component.navigate('/B');          // cancels /A, subject for /B
        tick();
        const stale = mock.listSubjects[mock.listSubjects.length - 2];
        const current = mock.listSubjects[mock.listSubjects.length - 1];
        current.next({ path: '/B', entries: [file('/B', 'b1.txt')], total: 1, offset: 0, limit: 25 });
        expect(stale.observed).toBe(false);
        stale.next({ path: '/A', entries: [file('/A', 'a1.txt')], total: 1, offset: 0, limit: 25 });
        expect(component.entries.map((e) => e.path)).toEqual(['/B/b1.txt']);
    }));
});
