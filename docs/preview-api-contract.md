# Preview serving contract (issue #1359, audit finding 4)

The native Files desk renders text/markdown/PDF/image previews inline. A
file's *name* tells us what the user expects; a backend's *response* tells
us what the bytes actually are. Those can disagree — the round-3 audit
showed an `application/octet-stream` binary being rendered as text because
the dialog only looked at the extension. This document pins the contract
between front end and backend for preview serving.

## Front end behaviour (what the shipped code does — verified by tests)

1. Preview is capped at **2 MiB of displayed text** (`PREVIEW_MAX_BYTES`)
   and the dialog never requests more than `PREVIEW_SAMPLE_BYTES` as a
   content-validation sample. Files above the cap are not previewed as
   text regardless of type.
2. The preview request carries **both** an HTTP `Range: bytes=0-N` header
   **and** `?rangeStart=0&rangeEnd=N` query parameters, so a backend that
   supports either mechanism can serve a bounded sample.
3. Before a single character is rendered, the fetched bytes are validated
   against the *declared* type (MIME header) and the *assumed* kind (file
   extension) by `files-content-validation.ts`:
   - a NUL byte or invalid UTF-8 in the sample is rejected as binary;
   - a declared image/PDF MIME whose magic bytes do not match is rejected;
   - text-family kinds whose sample is binary are rejected.
4. A rejected preview renders an explicit **"content does not match its
   type"** state (`#previewContentMismatch`) with a download affordance —
   never a dump of control characters.

## Backend requirements (what a production server MUST provide)

1. `GET /rest/v1/files/preview?path=…` must return an honest
   `Content-Type`. Returning `text/plain` for arbitrary bytes violates
   this contract; the front end will (visibly) reject such payloads
   instead of rendering them.
2. Range support: honour `Range` with `206` + `Content-Range`, **or**
   document a hard sample cap and always serve from offset 0. The mock
   currently ignores the header and returns the whole body — the front
   end compensates by validating whatever it receives. Do NOT copy the
   mock's behaviour into production.
3. The sample range must not be smaller than the `rangeEnd` requested
   when the file is long enough; if the backend cannot serve ranges it
   must return the full file with a `Content-Length` the client can cap.
4. Error semantics: unknown path → `404` JSON error envelope (`status:
   error`), never a `200` with HTML error text (that would fail content
   validation and mislead the user).

## What is verified by shipped tests

- unit: `files-content-validation` sniffer matrix (NUL/invalid UTF-8,
  image magic mismatch, declared-vs-actual disagreement);
- unit: the dialog refuses to render a text-kind file whose bytes are
  binary and shows the mismatch state (`file-preview-dialog.component.spec.ts`);
- unit: the storage service sends the `Range` header + `rangeStart`/`rangeEnd`
  params (`files-storage.service.spec.ts`);
- e2e: preview of the mock's seeded text files renders content
  (`files.ts` preview tests).

## What is NOT verified

- a production backend honouring `Range` (there is no production Files
  REST API yet — see KNOWN_LIMITATIONS);
- rendering of genuine PDF/image bytes over 2 MiB through the mock (mock
  seed content is text).
