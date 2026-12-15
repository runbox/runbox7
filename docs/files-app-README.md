# Runbox 7 native Files app (issue #1359)

Native replacement for the Runbox 6 ("RMM 6") Files feature, implemented as a
lazy-loaded Angular feature module (`src/app/files-app/`) that talks to a
document-storage REST contract instead of the legacy CGI endpoints.

This document is part of the audit archive for the proposed implementation.
It covers: layout, data flow, feature mapping (Runbox 6 → Runbox 7),
backend integration requirements, and known limitations.

## Module layout

```
src/app/files-app/
  files.model.ts                     entry/quota models, path & format helpers
  files-storage.service.ts           REST client (protocol boundary)
  files.module.ts                    lazy module + routing
  files-app.component.*              shell: sidenav folder tree + desk, mobile drawer
  folder-tree.component.*            lazily-expanding MatTree of directories
  files-desk.component.*             table view: browse/search/sort/paginate,
                                     upload queue, selection toolbar, menus
  file-preview-dialog.component.*    safe inline previews (text/image/pdf/…)
  files-move-dialog.component.*      folder picker for move/copy
  files-attach-dialog.component.*    multi-select picker reused by the composer
```

Wiring into the existing app (small patches, see commit series):

* `src/app/app.module.ts` — lazy route
  `{ path: 'files', loadChildren: () => import('./files-app/files.module')... }`
  inside the authenticated route tree.
* `src/app/menu/headertoolbar.component.ts/.html` — the Files menu entry is
  capability-gated: when the backend serves the Files REST contract it is a
  native SPA link (`routerLink="/files"`, `#filesNativeLink`); otherwise it
  falls back to the original `href="/files" target="rmm6"` legacy entry
  (`#filesLegacyLink`), so installations without the new backend are
  unaffected. `e2e/cypress/integration/files-capability.ts` pins both shapes.
* `src/app/compose/compose.component.*` — "Attach from Files" toolbar button;
  opens `FilesAttachDialogComponent` (dynamic import keeps it in the lazy
  chunk), fetches the selected entries via `/files/view`, and feeds them to
  the existing `uploadFiles()` attachment pipeline.
* `src/app/mailviewer/singlemailviewer.component.*` — "Save to Files" button
  on each attachment tile: downloads the attachment blob and uploads it into
  the Files root via `/files/upload`.

## Data flow / REST contract

All storage access goes through `FilesStorageService` — the single protocol
boundary. Today it targets `/rest/v1/files/*` as specified in
`docs/files-rest-api.openapi.yaml` (same `status`/`result` envelope as the
existing `/rest/v1/email` API). The service API is storage-agnostic
(list/mkdir/rename/move/copy/delete/upload/view/download/quota), so swapping
the transport for a WebDAV-backed implementation later would not touch any
component.

Uploads use one `HttpRequest` per file with `reportProgress: true`, which
gives per-file progress bars and per-file cancellation
(`HttpRequest` subscription teardown aborts the XHR). At most
`MAX_PARALLEL_UPLOADS = 4` run concurrently; the rest queue.

## Runbox 6 feature parity

| Runbox 6 Files feature           | Runbox 7 native equivalent                          |
|----------------------------------|-----------------------------------------------------|
| Folder listing / navigation      | desk table + breadcrumbs + folder tree              |
| Create folder                    | "New folder" (SimpleInputDialog)                    |
| Upload (single)                  | multi-file upload w/ progress + cancel, drag-drop   |
| Download                         | row menu + preview dialog button                    |
| Rename / Move / Copy / Delete    | row menu + selection toolbar (multi-select)         |
| View text/image inline           | preview dialog (sandboxed)                          |
| Search within folder             | debounced filter (`search` param)                   |
| Sort                             | MatSort: name/size/modified, folders first          |
| Pagination                       | MatPaginator (25/50/100 per page)                   |
| Quota display                    | quota footer from `/files/quota`                    |
| Attach Files file to mail        | composer "Attach from Files" dialog                 |
| Save mail attachment to Files    | mailviewer "Save to Files"                          |

## Testing

* Unit (Karma/Jasmine, `*.spec.ts` in the module): service contract params +
  error-envelope mapping, desk component behaviours (rendering, states,
  search, sort, pagination, dialogs, upload progress/cancel/queue, name
  validation), preview safety (script text is inert, truncation), helpers.
* E2E (Cypress against the stateful mock backend): full CRUD flows, uploads
  (input + drag-drop + cancel), search/sort/pagination, preview, download,
  composer attach-from-Files, mailviewer save-to-Files, mobile viewport.
* The mock backend (`e2e/mockserver/mockserver.ts`) implements the OpenAPI
  contract in-memory: seeded folders (`Documents`, `Photos`, `empty`,
  `many` with 60 files), validation errors (400/404/409/413), multipart and
  raw uploads.
* Adversarial specs from the post-feature QA audit cycles: seeded desk
  walk + error mapping behind the upstream error interceptor
  (`files-desk.stress.spec.ts`), folder-tree rendering asserted against
  the real DOM (`folder-tree.component.spec.ts`), and Cypress
  `files-stress.ts` (paginated 300-folder trees, multi-page children,
  contract-breaking responses, rapid navigation).

## Backend integration requirements (Runbox side)

This change deliberately does **not** claim that a production backend
endpoint exists. Requirements for connecting the frontend to real storage:

1. Implement `/rest/v1/files/*` per `docs/files-rest-api.openapi.yaml`
   (same session auth as the other rbwebmail REST endpoints).
2. Back it with the same user files storage Runbox 6 Files uses (FTP area)
   so existing user data appears unchanged.
3. Enforce authentication + per-user isolation server-side (the frontend
   never sends account identifiers).
4. Serve `/files/view` with `Content-Security-Policy: sandbox` and
   `X-Content-Type-Options: nosniff`; `/files/download` with
   `Content-Disposition: attachment`.
5. Reject bodies that would push usage past the remaining account quota
   with 413 -- for uploads AND whole copy batches (a copy allocates new
   bytes, a move does not) -- and name conflicts with 409 (the UI
   handles both).
6. Optional future work: expose the same operations over WebDAV; the
   frontend only depends on the abstract `FilesStorageService` surface.

## Known limitations (as delivered)

* The attach-from-Files dialog lists one folder at a time (breadcrumbs for
  navigation); it does not recurse into subfolders in a single flat list.
* Text previews are truncated at 200,000 characters to keep the dialog
  responsive; a notice is shown.
* `mtime` sorting/preview relies on the backend providing mtime; the mock
  seeds plausible values.
* Folder tree loads lazily and shows a folder's children only after it has
  been visited; a folder is marked expandable via `has_children` from the
  list endpoint.
* Quota numbers are whatever `/files/quota` reports; the UI does not
  pre-flight-check quota before uploading (the backend's 413/507 handling
  surfaces the failure).
* Production backend endpoints are not implemented in this change (see
  above) — the app is exercised against the mock backend in e2e, which is
  the same posture the rest of the Runbox 7 e2e suite uses.
