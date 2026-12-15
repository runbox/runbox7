// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2024 Runbox Solutions AS (runbox.com).
//
// This file is part of Runbox 7.
//
// Runbox 7 is free software: You can redistribute it and/or modify it
// under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Runbox 7 is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with Runbox 7. If not, see <https://www.gnu.org/licenses/>.
// ---------- END RUNBOX LICENSE ----------
//
// Regression checks for the e2e mock server's upload handlers. They run as a
// plain Node script against the exact mock the e2e suite boots
// (node upload.unit.js), so the mock's own contract is verified independently
// of the browser specs.
//
// Audit findings covered:
//   F1: handleUploadAttachment only echoed the FIRST multipart part; a
//       multi-file composer selection lost every attachment after the first.
//   F7: the mock advertised a 10 MiB quota from /rest/v1/files/quota but only
//       rejected files over 25 MiB, and never tracked usage.

import { MockServer } from './mockserver';
import * as http from 'http';

function multipartBody(parts: { field: string, filename: string, data: Buffer }[], boundary: string): Buffer {
    const chunks: Buffer[] = [];
    for (const part of parts) {
        chunks.push(Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="${part.field}"; `
            + `filename="${part.filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`));
        chunks.push(part.data);
        chunks.push(Buffer.from('\r\n'));
    }
    chunks.push(Buffer.from(`--${boundary}--\r\n`));
    return Buffer.concat(chunks);
}

class MiniJasmine {
    public failures = 0;
    private asserts = 0;
    private eq(actual: any, expected: any, msg: string): void {
        this.asserts++;
        if (actual !== expected) {
            throw new Error(`${msg} | expected ${JSON.stringify(expected)} but got ${JSON.stringify(actual)}`);
        }
    }
    expect(actual: any, msg = '') {
        return {
            toBe: (expected: any, m = msg) => this.eq(actual, expected, m),
            toBeGreaterThan: (bound: number, m = msg) => {
                this.asserts++;
                if (!(actual > bound)) {
                    throw new Error(`${m} | expected > ${bound} but got ${actual}`);
                }
            },
            toBeLessThanOrEqual: (bound: number, m = msg) => {
                this.asserts++;
                if (!(actual <= bound)) {
                    throw new Error(`${m} | expected <= ${bound} but got ${actual}`);
                }
            },
            toEqual: (expected: any[], m = msg) => {
                this.asserts++;
                if (JSON.stringify(actual) !== JSON.stringify(expected)) {
                    throw new Error(`${m} | expected ${JSON.stringify(expected)} but got ${JSON.stringify(actual)}`);
                }
            },
        };
    }
    check(name: string, body: () => Promise<void> | void): Promise<void> {
        return Promise.resolve()
            .then(body)
            .then(() => console.log('PASS', name))
            .catch((e) => {
                this.failures++;
                console.log('FAIL', name, '::', e.message);
            });
    }
    summary(): string {
        return `${this.asserts} assertions, ${this.failures} failure(s)`;
    }
}

export function runMockUploadChecks(): void {
    const jasmine = new MiniJasmine();
    const app = new MockServer();
    const port = 15998; // distinct from the e2e mock on 15000
    app.port = port;

    const request = (method: string, path: string, body?: Buffer, headers?: any): Promise<{ status: number, json: any }> =>
        new Promise((resolve, reject) => {
            const req = http.request({ host: '127.0.0.1', port, method, path, headers: headers || {} }, (res) => {
                const chunks: Buffer[] = [];
                res.on('data', (c) => chunks.push(c));
                res.on('end', () => {
                    const raw = Buffer.concat(chunks).toString();
                    let json = null;
                    try { json = JSON.parse(raw); } catch (e) { /* null */ }
                    resolve({ status: res.statusCode, json });
                });
            });
            req.on('error', reject);
            if (body) { req.write(body); }
            req.end();
        });

    // Start from the pristine seed so the quota arithmetic below is exact no
    // matter when this script runs.
    app.initFilesTree();
    app.start();

    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

    (async () => {
        await wait(300);
        try {
            await jasmine.check('F1: echoes EVERY attachment part of a multi-file composer upload', async () => {
                const body = multipartBody([
                    { field: 'attachment', filename: 'first.txt', data: Buffer.from('first contents') },
                    { field: 'attachment', filename: 'second.txt', data: Buffer.from('second contents!!') },
                    { field: 'attachment', filename: 'third.pdf', data: Buffer.from('%PDF-1.4 fake pdf') },
                ], 'BNDX123');
                const up = await request('POST', '/ajax/upload_attachment', body, {
                    'content-type': 'multipart/form-data; boundary=BNDX123',
                    'content-length': String(body.length),
                });
                const atts = up.json?.result?.attachments || [];
                jasmine.expect(up.status, 'HTTP status').toBe(200);
                jasmine.expect(atts.length, 'all three submitted attachment parts must come back').toBe(3);
                jasmine.expect(atts.map((a: any) => a.filename)).toEqual(['first.txt', 'second.txt', 'third.pdf']);
                jasmine.expect(atts.map((a: any) => a.size)).toEqual([14, 17, 17]);
            });

            await jasmine.check('F1: single-part uploads still echo exactly one attachment', async () => {
                const body = multipartBody(
                    [{ field: 'attachment', filename: 'solo.txt', data: Buffer.from('solo') }], 'BNDX124');
                const up = await request('POST', '/ajax/upload_attachment', body, {
                    'content-type': 'multipart/form-data; boundary=BNDX124',
                    'content-length': String(body.length),
                });
                const atts = up.json?.result?.attachments || [];
                jasmine.expect(atts.length, 'single part').toBe(1);
                jasmine.expect(atts[0].filename, 'name').toBe('solo.txt');
            });

            await jasmine.check('F7: enforces the advertised quota and frees it again on delete', async () => {
                const q0 = await request('GET', '/rest/v1/files/quota');
                jasmine.expect(q0.json.result.quota, 'advertised quota').toBe(10485760);
                const used0 = q0.json.result.used;
                const big = Buffer.alloc(1024 * 1024);
                let stored = 0;
                let rejected: any = null;
                for (let i = 0; i < 40 && !rejected; i++) {
                    const b = multipartBody([{ field: 'file', filename: `qchunk${i}.bin`, data: big }], 'BNDY9');
                    const r = await request('POST', '/rest/v1/files/upload?path=%2F', b, {
                        'content-type': 'multipart/form-data; boundary=BNDY9',
                        'content-length': String(b.length),
                    });
                    if (r.status === 200) {
                        stored++;
                    } else {
                        rejected = r;
                    }
                }
                jasmine.expect(stored, 'some uploads must succeed before the cap').toBeGreaterThan(0);
                jasmine.expect(rejected.status, 'over-quota uploads must be rejected').toBe(413);
                jasmine.expect(rejected.json.msg, 'rejection reason').toBe('Not enough disk space (quota exceeded)');
                const q1 = await request('GET', '/rest/v1/files/quota');
                jasmine.expect(q1.json.result.used, 'used grows by exactly the stored bytes')
                    .toBe(used0 + stored * 1048576);
                jasmine.expect(q1.json.result.used, 'used never exceeds the advertised quota')
                    .toBeLessThanOrEqual(q1.json.result.quota);
                await request('POST', '/rest/v1/files/delete',
                    Buffer.from(JSON.stringify({ paths: ['/qchunk0.bin'] })),
                    { 'content-type': 'application/json' });
                const q2 = await request('GET', '/rest/v1/files/quota');
                jasmine.expect(q2.json.result.used, 'delete must free quota').toBe(q1.json.result.used - 1048576);
            });
        } finally {
            try { app.stop(); } catch (e) { /* ignore */ }
            console.log('mock upload checks done:', jasmine.summary());
            process.exitCode = jasmine.failures > 0 ? 1 : 0;
        }
    })();
}

runMockUploadChecks();
