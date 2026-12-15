# Delivery plan

[README](../README.md) · [Architecture and API](architecture.md)

**Start with phase 1.** Only the documentation and Docker prerequisite check exist. Work down the unchecked phases. Mark a phase complete after its exit check passes. Record a blocker or change of approach next to the affected item.

The brief estimates 20 hours. The following budgets are planning targets. Confirm the original email and interview timestamps before allocating time. Use the **earlier** of receipt plus seven days and the interview minus 12 hours as the deadline for getting every deliverable into the private GitLab repository. Reserve the final two hours for verification, recording and submission.

## Phases

### 1. Boot the application and sign in · 4 hours

- [ ] Create the two pnpm workspaces, strict TypeScript configuration, React/Vite SPA and Fastify API. Add a public health check. Prove local Auth, Postgres and private Storage connectivity early.
- [ ] Implement the [local workflow](#local-workflow) for startup and shutdown. If Compose integration consumes the first two hours without working Auth, switch to a pinned Supabase CLI with Docker and a root setup script. Document the actual prerequisites and use one setup path for development and CI.
- [ ] Implement email/password registration, sign-in, session restoration and sign-out. Allow immediate local sign-in. After authentication show the current user's library, including its empty state.
- [ ] **Exit check** — Start with a clean checkout and no cloud credentials, register two accounts, refresh, sign out and sign back in. Restart without losing accounts or reapplying migrations.

### 2. Upload and browse private GIFs · 5 hours

- [ ] Apply the [data and access rules](architecture.md#data-and-access). Implement list, upload and authenticated content routes, generate types and render the owner's GIFs. Include small local test fixtures.
- [ ] Implement the [upload queue](architecture.md#trace-an-upload). Cover drag hover, keyboard selection, concurrent requests, processing, failure messages and clearing finished entries.
- [ ] **Exit check** — Drop several files including duplicate names, a disguised text file and a truncated GIF. Each success appears independently. Clear finished rows while one upload is active. Refresh and verify persistence. Test 10,000,000 and 10,000,001 bytes directly against the API. Verify another user cannot list or fetch the first user's GIFs, including via direct storage access.

### 3. Edit, search, share and delete · 5 hours

- [ ] Open the editor by clicking a GIF. Rename it and add or remove tags. Place live search above the list. Ignore stale responses when the query or account changes.
- [ ] Create and copy a link per GIF. Implement [public delivery and deletion](architecture.md#share-and-delete). Cover partial storage failures.
- [ ] **Exit check** — Verify partial name and tag matches, literal percent and underscore, removal of the last tag and clearing search. Confirm an unshared GIF stays private. Concurrent share requests agree. Open the link anonymously, inspect the GIF response, change name and tags, then reload the same URL. Delete and verify a fresh request returns 404 even if storage cleanup fails. Verify a second user cannot edit, share or delete the first user's GIF.

### 4. Verify the integrated app · 4 hours

- [ ] Add Vitest coverage alongside features as they land. Exercise validation, search, queue transitions and ownership. Add Playwright journeys for mixed uploads and sharing through edits and deletion using separate browser sessions.
- [ ] Run E2E against disposable local services with unique project names, ports and volumes. On failure retain traces and tear down only test resources. Run twice with the developer stack active and confirm its data survives.
- [ ] Add GitLab CI checks for merge requests and main. Run Chromium smoke tests on merge requests and the full suite plus generation drift check on main. If runner quota is tight, keep E2E on main. If Docker is unavailable, run locally and document results. Skip preview deployments.
- [ ] **Exit check** — Run the checks and the [reviewer walkthrough](../README.md) from a clean clone. Verify keyboard access, small screens and a failed network request. Fix failures before spending time on extra tooling.

### 5. Record and submit · 2 hours reserved

- [ ] Replace planning text in the README with verified setup, URLs, shutdown, troubleshooting, test commands and a short source tour. Include sample file provenance. Recheck links after editing headings.
- [ ] Record a short client-facing walkthrough using a built-in recorder. Show sign-in, a mixed drop, search and edits, an anonymous link and revocation. Keep credentials and personal information out of the recording. Save a compact video under `docs/demo/` and link it from the README.
- [ ] Review the diff for credentials, local configuration and generated clutter. Commit and push code, documentation and video to the assigned private GitLab repository before the cutoff. Confirm the submitted revision and playable video are accessible from the remote.
- [ ] **Exit check** — A reviewer can clone the submitted revision, follow the README and play the recording.

If time runs short, defer hosting, extra Storybook stories and CI refinements first. Keep the required behavior, owner isolation, reproducible local startup and video. With spare time, add Storybook stories for the queue and editor, then consider a manual Render deployment with hosted Supabase.

## Local workflow

Only `sh scripts/doctor.sh` is available today. These commands describe the preferred Compose path. If phase 1 uses the fallback, replace the Compose entries and service guidance with the verified CLI workflow. Implement commands at the repository root. Promote them to the README as they pass clean-checkout verification.

| Planned command | Expected behavior |
| --- | --- |
| `docker compose up --build` | Start the reviewer stack, migrate, wait for readiness and print the app URL. |
| `docker compose down` | Stop services and retain local data. |
| `pnpm run setup` | After a frozen install, start local dependencies, apply pending migrations and configure development endpoints. Safe to repeat. |
| `pnpm dev` | Run web and API with hot reload. |
| `pnpm storybook` | Open component stories with fixture data. |
| `pnpm generate` | Refresh database and REST types from local sources. |
| `pnpm test` | Run Vitest once. |
| `pnpm check` | Run lint, type checks, unit tests and production builds. |
| `pnpm e2e` | Start a disposable test stack, run Playwright and clean up only that stack, including on failure. |

Keep one Compose definition for the local Supabase services. Include Postgres, Auth, Storage, the data API and required gateway services. Add the API and built SPA for the reviewer workflow. Pin images and runtime versions. Generate local-only configuration automatically, keep secrets outside the web bundle and bind local services to loopback. Use health checks before migrations and application startup. Keep the migration history and data in persistent volumes.
