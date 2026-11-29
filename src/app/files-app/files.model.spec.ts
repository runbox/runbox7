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

import {
    baseNameOf, fileExtension, formatBytes, joinPath, parentPathOf, previewKindFor,
} from './files.model';

describe('Files model helpers', () => {
    it('formatBytes renders human readable sizes', () => {
        expect(formatBytes(0)).toBe('0 B');
        expect(formatBytes(512)).toContain('512');
        expect(formatBytes(1024)).toContain('1');
        expect(formatBytes(1536)).toMatch(/1\.[0-9] ?K/i);
        expect(formatBytes(5 * 1024 * 1024)).toMatch(/5(\.0)? ?M/i);
    });

    it('joinPath builds clean paths', () => {
        expect(joinPath('/', 'docs')).toBe('/docs');
        expect(joinPath('/docs', 'a.txt')).toBe('/docs/a.txt');
        expect(joinPath('/docs/', 'a.txt')).toBe('/docs/a.txt');
    });

    it('parentPathOf walks up the tree', () => {
        expect(parentPathOf('/a/b/c.txt')).toBe('/a/b');
        expect(parentPathOf('/a')).toBe('/');
        expect(parentPathOf('/')).toBe('/');
    });

    it('baseNameOf extracts the last segment', () => {
        expect(baseNameOf('/a/b/c.txt')).toBe('c.txt');
        expect(baseNameOf('/')).toBe('');
    });

    it('fileExtension is lowercase without the dot', () => {
        expect(fileExtension('photo.PNG')).toBe('png');
        expect(fileExtension('archive.tar.gz')).toBe('gz');
        expect(fileExtension('noext')).toBe('');
    });

    it('previewKindFor classifies safe preview types', () => {
        expect(previewKindFor('photo.jpg')).toBe('image');
        expect(previewKindFor('photo.SVG')).toBe('image');
        expect(previewKindFor('report.pdf')).toBe('pdf');
        expect(previewKindFor('notes.txt')).toBe('text');
        expect(previewKindFor('data.csv')).toBe('text');
        expect(previewKindFor('index.html')).toBe('none');
        expect(previewKindFor('app.exe')).toBe('none');
        expect(previewKindFor('noextension')).toBe('none');
    });
});
