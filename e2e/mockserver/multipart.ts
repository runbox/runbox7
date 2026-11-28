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
// You should have received a copy of the GNU Affero General Public License
// along with Runbox 7. If not, see <https://www.gnu.org/licenses/>.
// ---------- END RUNBOX LICENSE ----------
//
// Multipart/form-data parsing for the mock server. Kept separate from the
// frontend sanitize helpers so the frontend bundle never carries Buffer code.

export interface MultipartFilePart {
    /** form field name of the part */
    name: string;
    /** filename= parameter of the Content-Disposition, empty when absent */
    filename: string;
    data: Buffer;
}

/**
 * Parse a multipart/form-data body into ALL of its parts.
 *
 * Unlike the single-part helper this returns every part, so a request that
 * carries several `file` fields (e.g. one draft save attaching multiple
 * messages) yields every attachment instead of only the first one.
 */
export function parseMultipartParts(body: Buffer, contentType: string): MultipartFilePart[] {
    const m = /(?:^|;\s*)boundary="?([^";]+)"?/i.exec(contentType || '');
    if (!m || !body || body.length === 0) {
        return [];
    }
    const boundary = Buffer.from('--' + m[1]);
    const parts: MultipartFilePart[] = [];
    let pos = body.indexOf(boundary);
    while (pos !== -1) {
        let start = pos + boundary.length;
        // terminating boundary "--boundary--": stop after reading this part's end.
        if (body[start] === 0x2d && body[start + 1] === 0x2d) {
            break;
        }
        if (body[start] === 0x0d && body[start + 1] === 0x0a) {
            start += 2;
        }
        const next = body.indexOf(boundary, start);
        if (next === -1) {
            break;
        }
        let segmentEnd = next;
        // strip the CRLF that belongs to the boundary, not to the part
        if (body[segmentEnd - 1] === 0x0d && body[segmentEnd - 2] === 0x0a) {
            segmentEnd -= 2;
        }
        const segment = body.subarray(start, segmentEnd);
        const headerEnd = segment.indexOf('\r\n\r\n');
        if (headerEnd !== -1) {
            const headers = segment.subarray(0, headerEnd).toString('latin1');
            const disp = /filename\*?="([^"]*)"|filename=([^;]+)/i.exec(headers);
            const nameMatch = /name="([^"]*)"/i.exec(headers);
            const filename = disp ? decodeURIComponent((disp[1] || disp[2] || '').replace(/"/g, '')) : '';
            if (nameMatch) {
                parts.push({
                    name: nameMatch[1],
                    filename,
                    data: Buffer.from(segment.subarray(headerEnd + 4)),
                });
            }
        }
        pos = next;
    }
    return parts;
}
