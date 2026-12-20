// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2018 Runbox Solutions AS (runbox.com).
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
import { SearchMessageDisplay } from './searchmessagedisplay';

describe('SearchMessageDisplay', () => {
    // GH-2029: the Sent "To" column must show recipient names (or addresses), not the raw
    // "Name" <address> strings stored in the local index, like the other folders do.
    const recipientsByDoc: { [docid: number]: string[] } = {
        1: ['"Alice Example" <alice@example.com>'],
        2: ['bob@example.com'],
        3: ['"Doe, Jane" <jane@example.com>', '"Bob " <bob@example.com>', 'carol@example.com'],
        4: [],
    };
    const searchService: any = {
        getDocData: (docid: number) => ({ recipients: recipientsByDoc[docid], from: 'Sender' }),
        api: { getStringValue: () => '202612011200' },
    };
    const rows = [[1], [2], [3], [4]];

    function columnValue(folder: string, rowIndex: number): string {
        const display = new SearchMessageDisplay(searchService, rows);
        const column = display.getCanvasTableColumns({ selectedFolder: folder, displayFolderColumn: false })[2];
        return column.getValue(rowIndex);
    }

    it('should show recipient names without quotes and angle brackets in the Sent folder (GH-2029)', () => {
        expect(columnValue('Sent', 0)).toBe('Alice Example');
    });

    it('should show the address when a Sent recipient has no name (GH-2029)', () => {
        expect(columnValue('Sent', 1)).toBe('bob@example.com');
    });

    it('should show every recipient of a message sent to several people (GH-2029)', () => {
        expect(columnValue('Sent', 2)).toBe('Doe, Jane, Bob, carol@example.com');
    });

    it('should show an empty value when a Sent message has no stored recipients (GH-2029)', () => {
        expect(columnValue('Sent', 3)).toBe('');
    });

    it('should keep showing the sender in folders other than Sent', () => {
        const display = new SearchMessageDisplay(searchService, rows);
        const column = display.getCanvasTableColumns({ selectedFolder: 'Inbox', displayFolderColumn: false })[2];
        expect(column.name).toBe('From');
        expect(column.getValue(0)).toBe('Sender');
    });
});
