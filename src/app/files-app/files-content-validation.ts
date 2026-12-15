// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2024 Runbox Solutions AS (runbox.com).
//
// This file is part of Runbox 7.
//
// Runbox 7 is free software: You can redistribute it and/or modify it
// under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Runbox 7 is distributed in the hope that it will be useful, but
// WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
// Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with Runbox 7. If not, see <https://www.gnu.org/licenses/>.
// ---------- END RUNBOX LICENSE ----------

// Conservative content sniffing for the Files preview.
//
// A filename is NOT authoritative: a backend may serve a `x.txt` that holds
// arbitrary bytes. These helpers decide what may actually be rendered based
// on the bytes we received, cross-checked against what the server claimed.
// Everything is bounded: callers must hand us at most a fixed-size prefix,
// and a `null` result means "refuse to render".

export type SniffedKind = 'text' | 'image' | 'pdf';

export const SNIFF_SAMPLE_BYTES = 8192;

/**
 * True if the sample looks like printable text for the claimed mime type.
 * Rejects anything containing NUL bytes or an abnormal ratio of C0 control
 * characters, and refuses bodies whose declared mime type is not textual
 * while the content claims to be (inconsistent envelope -> decline).
 */
export function looksLikeText(sample: Uint8Array, declaredMime?: string): boolean {
    if (sample.length === 0) {
        return true; // empty file: harmless to show as empty text
    }
    let start = 0;
    // allow a UTF-8/UTF-16 BOM
    if (sample.length >= 3 && sample[0] === 0xef && sample[1] === 0xbb && sample[2] === 0xbf) {
        start = 3;
    } else if (sample.length >= 2 && ((sample[0] === 0xff && sample[1] === 0xfe) || (sample[0] === 0xfe && sample[1] === 0xff))) {
        start = 2;
    }
    let control = 0;
    for (let i = start; i < sample.length; i++) {
        const b = sample[i];
        if (b === 0x00) {
            return false; // NUL: this is not text, whatever it is called
        }
        const allowedControl = b === 0x09 || b === 0x0a || b === 0x0d; // tab LF CR
        if (!allowedControl && (b < 0x20 || b === 0x7f)) {
            control++;
        }
    }
    const scanned = sample.length - start;
    if (scanned > 0 && control / scanned > 0.01) {
        return false;
    }
    if (declaredMime && declaredMime.length > 0) {
        const mime = declaredMime.toLowerCase();
        const claimsText = mime === 'text/plain'
            || mime.startsWith('text/')
            || mime === 'application/json'
            || mime === 'application/xml'
            || mime.endsWith('+json')
            || mime.endsWith('+xml')
            || mime === 'application/x-sh'
            || mime === 'application/x-httpd-php';
        // The bytes look like text but the server says it is, say, an
        // octet-stream archive: inconsistent -> refuse to second-guess it.
        if (!claimsText && mime !== 'application/octet-stream') {
            return false;
        }
        // octet-stream + text-looking bytes is allowed: the name+bytes combo
        // decides; the caller pairs this with the requested preview kind.
    }
    return true;
}

/** Only render an image preview if the magic bytes prove it is one. */
export function looksLikeImage(sample: Uint8Array): false | { mime: string } {
    if (sample.length < 12) {
        return false;
    }
    // PNG
    if (sample[0] === 0x89 && sample[1] === 0x50 && sample[2] === 0x4e && sample[3] === 0x47) {
        return { mime: 'image/png' };
    }
    // JPEG
    if (sample[0] === 0xff && sample[1] === 0xd8 && sample[2] === 0xff) {
        return { mime: 'image/jpeg' };
    }
    // GIF
    if (sample[0] === 0x47 && sample[1] === 0x49 && sample[2] === 0x46) {
        return { mime: 'image/gif' };
    }
    // WEBP (RIFF....WEBP)
    if (sample[0] === 0x52 && sample[1] === 0x49 && sample[2] === 0x46 && sample[3] === 0x46
        && sample[8] === 0x57 && sample[9] === 0x45 && sample[10] === 0x42 && sample[11] === 0x50) {
        return { mime: 'image/webp' };
    }
    return false;
}

/** A PDF preview is only rendered when the bytes really start with %PDF. */
export function looksLikePdf(sample: Uint8Array): boolean {
    return sample.length >= 5
        && sample[0] === 0x25 && sample[1] === 0x50 && sample[2] === 0x44 && sample[3] === 0x46
        && sample[4] === 0x2d; // "%PDF-"
}

/**
 * Verdict for one previewable entry: cross-check the extension-implied kind,
 * the mime the server claimed, and the leading bytes.
 * Returns the kind we may render, or null when the response must not be
 * displayed at all.
 */
export function validatePreviewContent(
    requestedKind: 'text' | 'image' | 'pdf',
    declaredMime: string | null,
    sample: Uint8Array,
): SniffedKind | null {
    const mime = (declaredMime || '').toLowerCase();
    if (requestedKind === 'image') {
        const sniffed = looksLikeImage(sample);
        if (!sniffed) {
            return null;
        }
        // If the server claimed a specific image type, it must not contradict
        // what the bytes prove (e.g. claiming image/png for JPEG bytes is ok
        // to render as-is, but claiming image/png for a PDF is not).
        if (mime.startsWith('image/') && mime !== 'image/*' && sniffed.mime !== mime && mime !== 'image/svg+xml') {
            return null;
        }
        return 'image';
    }
    if (requestedKind === 'pdf') {
        if (!looksLikePdf(sample)) {
            return null;
        }
        if (mime.length > 0 && mime !== 'application/pdf' && mime !== 'application/octet-stream') {
            return null;
        }
        return 'pdf';
    }
    // text
    if (!looksLikeText(sample, mime)) {
        return null;
    }
    return 'text';
}
