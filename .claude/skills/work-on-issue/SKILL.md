---
name: work-on-issue
description: Take a GitHub issue from plan to pull request in this repo. Read it, agree a plan, post the plan on the issue, branch, implement in reviewed sub-steps, then push and open a PR with screenshots. Use when the user asks to work on, start or pick up an issue (for example "let's do issue #4").
---

# Work on a GitHub issue

Follow AGENTS.md ("Work on a GitHub issue"). The user commits by hand. You never commit unless asked, but you create the branch, post the plan and open the PR.

## 1. Understand and plan

```sh
gh issue view <n> --comments
```

Read the files the issue names and the parts of README.md and docs/architecture.md that apply. Ask about real choices. Write a plan covering the approach, the files, the tests and the verification, and get it approved before any edit.

## 2. Start, right after approval

```sh
git status --short                 # must be clean; otherwise ask
git switch main && git pull --ff-only
git switch -c <n>-<short-slug>
gh issue comment <n> --body-file <scratchpad>/issue-<n>-plan.md
```

The issue comment is the plan for reviewers. Include the approach, the changes, the tests and the verification. Leave out chat-only details and work outside the issue's scope.

## 3. Implement in sub-steps

After each review-sized sub-step:

1. Run `pnpm fix` and the smallest relevant tests.
2. Report what changed, what ran and any gaps.
3. Stop and wait for the user to review, commit and say continue.

Before the last sub-step ends, run `pnpm check`. Run `pnpm e2e` when the change crosses the browser, API or storage boundary.

## 4. Screenshots for visible changes

Capture before and after where it helps, at narrow and wide widths. Use dummy data and links (`example.com`) and never real tokens or emails. Save the images in the session scratchpad and give the user their full absolute paths. `gh` can't upload images, so the user drags them into the PR description. Leave a placeholder line for each one.

## 5. Open the pull request, when the user says it's ready

```sh
git status --short                 # nothing uncommitted that belongs in the PR
git push -u origin HEAD
gh pr create --base main --title "<imperative summary>" --body-file <scratchpad>/pr-<n>.md
```

Use this body:

```md
Closes #<n>

## Summary

<one or two sentences: the problem and what the change does about it>

## Changes

- <grouped by intent, with the key files>

## Screenshots

<!-- drag images here -->

- <what each image shows>

## Verification

- [x] <command or manual check that ran, with its result>

## Gaps and follow-ups

- <what isn't covered, or "None">
```

End it with the attribution line from the system instructions, if one is given. Give the user the PR URL, and the screenshot paths again.
