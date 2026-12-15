# Architecture

[README](../README.md) · [Delivery plan](plan.md)

The React SPA uses Supabase Auth for email/password sessions and Fastify for all GIF operations. A mobile client can obtain the same access token and use the documented REST endpoints. The API can run independently of the web build.

## Client flow

Use the Supabase Auth client for email/password registration, sign-in, session refresh and sign-out. Send the current access token as `Authorization: Bearer <token>` to Fastify. Verify it against the configured Supabase project before reading the subject. On session expiry, clear private state and return to sign-in. Cancel outstanding requests or ignore late results from a previous session.

After sign-in, load all owned GIFs. Keep the search input above the library and distinguish loading, empty library, no matches and request failure. Clicking a GIF opens an editor with name, removable tags, Save, Cancel, Create or copy link, and Delete with confirmation. Keep failed edits available for correction. After saving or deleting, refresh the active query and ignore out-of-order results.

## Where code will live

| Path | Responsibility |
| --- | --- |
| `apps/web/src/features/` | Auth, library, editor and upload queue. Keep React components, Storybook stories and Vitest tests together. Use Vite, Tailwind CSS and shadcn/ui. |
| `apps/web/src/api/` | Generated OpenAPI types and a small HTTP client. Keep upload progress handling here. |
| `apps/api/src/app.ts` | Construct Fastify with auth, error handling and routes. A separate entry point opens the port so tests can construct the app directly. |
| `apps/api/src/features/gifs/` | Route schemas, request handlers, GIF validation and queries. Keep storage and database coordination in the feature. |
| `supabase/migrations/` | SQL schema, permissions, search function and private bucket configuration. |
| `tests/e2e/` | Playwright journeys and small fixtures. |

Use strict TypeScript in both workspaces. Define request and response schemas with TypeBox and Fastify's type provider. Generate OpenAPI from the routes and derive client types from that document. Generate Supabase types after applying SQL migrations. Commit generated types, check for drift in CI and explicitly map database rows to responses. Start with the typed Supabase client. SQL functions cover operations that need a transaction or a custom query.

## HTTP contract

The GIF routes below require a verified bearer token except for the anonymous share route. A separate public `GET /health` returns 200 when ready and 503 during startup. Derive ownership from the authenticated subject. Return 401 for missing or invalid credentials and 404 for absent or foreign resources. Return errors as `{"error":{"code":"INVALID_GIF","message":"Choose a valid GIF."}}` with a stable code and a safe message. Use 400 for invalid inputs, 429 for rate limits and 503 for temporary storage outages.

The following wire formats and limits are project choices. A GIF item contains `id` (UUID), `name` (string), `tags` (string array), `sizeBytes` (integer) and `createdAt` (UTC ISO timestamp). List responses use `{"items":[...]}`. Upload and edit return the item directly. Sharing returns `{"url":"https://example.org/s/…"}`.

Use multipart field `file` exactly once. Start with the filename stripped of path components and an empty tag list. PATCH accepts one or both of `name` and `tags`. Omitted fields retain their values. Trim names and require 1–255 characters. Accept up to 20 tags of up to 50 characters each after trimming. Preserve the first spelling of case-insensitive duplicates. Validate this on the server and mirror it in the editor.

| Method and path | Result |
| --- | --- |
| GET /gifs?search=cat | 200 with the owner's matching items, newest first |
| POST /gifs | One multipart file. Return 201 with the saved item, 413 for excess size or 415 for invalid GIF content |
| GET /gifs/:id/content | 200 with private GIF bytes for the owner |
| PATCH /gifs/:id | 200 with the updated name and/or tags. An empty tag array clears tags. Reject blank names and unknown fields with 400 |
| DELETE /gifs/:id | 204 once the item and share link are inaccessible |
| POST /gifs/:id/share-link | 200 with the same URL on repeated or concurrent requests |
| GET /s/:token | Anonymous 200 with image/gif, or 404 for an unknown or revoked link |

## Trace an upload

1. The drop zone highlights while files hover over the library. Dropping files and using the keyboard-accessible picker feed one queue. Give each entry its own ID so duplicate filenames work. Start at most three requests at once.
2. Show queued, uploading with percentage, processing, uploaded and failed states in a collapsible bottom sheet. Keep finished rows visible until explicitly cleared during the signed-in page session. A client-side rejection also gets a failed row. Use browser upload progress for bytes sent. Wait for the API response before reporting success. Clear finished removes successes and failures and preserves active work. Reset account-specific state on sign-out.
3. Fastify enforces **10,000,000 bytes per file**, including the boundary. Count file bytes separately from multipart overhead. Reject extra files, malformed or truncated GIFs and disguised formats. Use a bounded parser with dimension and frame limits. Treat names and MIME headers as untrusted.
4. Write to a private bucket under an opaque, unique key. Save metadata only after storage succeeds. Remove the object after a confirmed insert failure. If the outcome is unknown after a timeout, check the unique key before cleanup. Reconcile stale unreferenced objects after interrupted writes, allowing time for in-flight uploads.
5. Return the saved item and refresh the current search. Show each matching success immediately, even while other requests are pending. Return private bytes with `Cache-Control: private, no-store`. Fetch private images with authorization and release browser object URLs when discarded.

## Data and access

Store one row per GIF with a UUID, owner ID referencing Auth, immutable unique object key, display name, text array of tags, byte count, creation time and nullable unique share token. Index owner and creation time. Trim edits, discard blank tags and deduplicate tags. Keep the token and object key out of list and edit responses.

Search with a parameterized SQL function. Scope by owner first and test whether the lowercased input occurs in the lowercased name or any individual tag using a literal substring operation. Empty input lists everything owned by the caller. Treat percent and underscore literally.

Keep application tables, privileged functions and bucket operations restricted to the backend. Revoke default function execution from public, anonymous and authenticated roles for privileged routines. Grant execution to the backend role only. Enable row-level security and deny direct browser access through Supabase's data and storage APIs. The server's privileged client can bypass row policies, so include the verified owner in each private query and mutation. Test both API isolation and direct access with an ordinary user token.

## Share and delete

Generate 32 cryptographically random bytes encoded as URL-safe text on the first share request. Set the token atomically if absent and return the stored value. Build links from the configured public origin. Editing metadata leaves the key and token intact.

Resolve the token against live metadata for every public request. Stream the object through the API with `Content-Type: image/gif`, `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`. Redact the token from request logs. Rate-limit uploads and public lookups.

Delete the owner-scoped row and enqueue its object key for cleanup in one database transaction. Attempt storage removal immediately and retry pending entries on startup and periodically. Treat an already missing object as success. A new request to the old link must fail even during a storage outage.
