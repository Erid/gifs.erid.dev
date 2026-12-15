# GIF Share

A private GIF library with opt-in public links. Sign in with email and password, drop several GIFs onto the library, and search by name or tag. A shared URL serves the GIF directly and stays valid through edits. Deleting the GIF revokes the link.

**Status — planning.** This checkout contains the design, delivery plan and a local prerequisite check. The first phase delivers the runnable stack.

## Check your machine

Start Docker Desktop or Docker Engine with Compose v2 or later. From the repository root, run this optional check in a POSIX shell.

```sh
sh scripts/doctor.sh
```

It checks the Docker CLI, Compose and daemon access without creating containers or changing data. The [local setup plan](docs/plan.md#local-workflow) targets a single command, `docker compose up --build`, with automatic configuration and migrations. The first run will need internet access for images and dependencies. Local registration will work without a hosted account or email inbox.

## Review the design

| Start here | What to look for |
| --- | --- |
| [Architecture](docs/architecture.md) | Follow one file from the drop zone to private storage and a revocable link. |
| [Delivery plan](docs/plan.md) | Find the next phase, planned commands and acceptance checks. |
| [Contributor rules](AGENTS.md) | See how to change the code and verify it. Codex and Antigravity read this file directly. Claude Code imports it through [CLAUDE.md](CLAUDE.md). |

## Five-minute walkthrough once implemented

1. Register locally, sign out and sign back in. Drag files over the main area and check the drop indicator. Drop two GIFs and a text file together. Watch each upload finish independently. Clear the finished rows and confirm the GIFs remain in the library.
2. Click one GIF, rename it and add a unique tag. Use the search bar above the list to find part of its name, then part of the tag. Remove the tag and check the result disappears. Clear the search.
3. Create a link and open it in a private window. Rename the GIF and change its tags. Reload the same link and check that the browser displays the GIF directly.
4. Register a second account in a separate browser session. Its library starts empty. The public link still works.
5. Delete the original GIF as its owner. A fresh request to the shared URL should return HTTP 404.

The submission should include small, redistributable sample files alongside the E2E tests so this walkthrough works from a fresh clone.
