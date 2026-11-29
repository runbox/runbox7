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

export interface FileEntry {
    name: string;
    path: string;
    type: 'file' | 'directory';
    size: number;
    mtime: number;
    has_children?: boolean;
}

export interface FileListResult {
    path: string;
    entries: FileEntry[];
    total: number;
    offset: number;
    limit: number;
}

export interface FileQuota {
    used: number;
    quota: number;
}

export interface UploadResult {
    files: string[];
}

export interface FileListOptions {
    offset?: number;
    limit?: number;
    search?: string;
    sort?: 'name' | 'size' | 'mtime';
    order?: 'asc' | 'desc';
}

export class FileStorageError extends Error {
    constructor(public userMessage: string, public httpStatus?: number) {
        super(userMessage);
    }
}

export function joinPath(dir: string, name: string): string {
    return dir.replace(/\/+$/, '') + '/' + name;
}

export function parentPathOf(path: string): string {
    const trimmed = path.replace(/\/+$/, '');
    const idx = trimmed.lastIndexOf('/');
    return idx <= 0 ? '/' : trimmed.substring(0, idx);
}

export function baseNameOf(path: string): string {
    const trimmed = path.replace(/\/+$/, '');
    const idx = trimmed.lastIndexOf('/');
    return idx < 0 ? trimmed : trimmed.substring(idx + 1);
}

export function formatBytes(bytes: number): string {
    if (bytes === 0) {
        return '0 B';
    }
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    const value = bytes / Math.pow(1024, exp);
    return value.toFixed(exp === 0 ? 0 : 1) + ' ' + units[exp];
}

const PREVIEWABLE_IMAGES = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'];
const PREVIEWABLE_PDF = ['pdf'];
const PREVIEWABLE_TEXT = ['txt', 'md', 'csv', 'log', 'json', 'xml', 'css', 'js', 'ics', 'vcf'];

export type PreviewKind = 'image' | 'pdf' | 'text' | 'none';

export function fileExtension(name: string): string {
    const dot = name.lastIndexOf('.');
    return dot < 0 ? '' : name.substring(dot + 1).toLowerCase();
}

export function previewKindFor(name: string): PreviewKind {
    const ext = fileExtension(name);
    if (PREVIEWABLE_IMAGES.indexOf(ext) >= 0) {
        return 'image';
    }
    if (PREVIEWABLE_PDF.indexOf(ext) >= 0) {
        return 'pdf';
    }
    if (PREVIEWABLE_TEXT.indexOf(ext) >= 0) {
        return 'text';
    }
    return 'none';
}
