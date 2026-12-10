---
name: create-pr
description: Create a GitHub pull request for the current branch (draft by default), split into stacked PRs when that makes review easier, or open a prefilled PR form.
argument-hint: "[ready|form]"
disable-model-invocation: true
---

# Pull requests

## Choose the requested outcome

- `/create-pr` creates a draft PR for the current branch.
- `/create-pr ready` creates a PR that is ready for review.
- `/create-pr form` opens a prefilled browser form that the user reviews and submits. Never create a PR, draft or not, for this request. If opening the form fails, return a prefilled compare URL; never fall back to creating a PR.
- `/create-pr` and `/create-pr ready` authorize actual creation. Do not add another confirmation step.

## Keep PRs small: stack when it helps

Each PR should be as small and easy to review as possible. Before writing anything, check whether the diff covers more than one concern. Examples are a refactor plus a feature, a schema change plus the code that uses it, or backend plus frontend. If it does, split it into a stack of dependent PRs, one concern per layer, with foundational work at the bottom. Describe each layer in one sentence. If you can't, the layer probably needs to be split again.

Each layer must be atomic. It builds, passes tests and leaves the base branch working if it merges without the layers above it. Don't let a lower layer depend on code that only exists higher up. If the concerns can't be separated that way, don't split them.

Don't stack when:

- the change is already small and has one concern;
- the parts don't depend on each other. Use separate PRs off the base branch instead.

Use the `gh-stack` skill to create and submit the stack. Build the layers from the existing commits, or stage files per layer when commits mix concerns. If the branch is already pushed or has an open PR, propose the split and wait for confirmation before restructuring it. Then apply the rest of this skill to every layer:

- Write a separate title and body for each layer, covering only that layer's diff. `gh stack submit --auto` generates titles, so overwrite them with `gh pr edit`. Put the stack's position (for example `Part 2/3`) and a link to the layer below in the Agent notes toggle.
- `/create-pr` keeps the PRs as drafts. `/create-pr ready` adds `--open`.
- `/create-pr form` can't use `gh stack submit`. Push the branches, then open one form per layer from the bottom up, each with the layer below as its base.
- If stacked PRs aren't enabled on the repository (`submit` exits 9), create ordinary PRs with `gh pr create`, each based on the layer below.

## Prepare the content

Inspect repository guidance, the current branch, its base, commits, and the final diff. Write a short title and body. Use the repository's PR template when present. Otherwise the visible body has only:

- the issue link when available, such as `Fixes [AKU-1234](url)`;
- `### Problem`: what was broken and why, in 2–4 sentences, with no customer data or IDs;
- `### Change`: 2–5 bullets on the resulting behaviour, each naming the method or type that changed. Call out where behaviour deliberately differs from what it replaces.

Keep these visible sections concise. Leave out testing, rollout, file lists and anything a reviewer can read in the diff.

You may add more detail and context in a collapsed toggle at the end of the body, for example evidence, why it happened now, what was deliberately left unchanged, follow-ups and the test plan. This applies with a repository template too: keep the template's sections concise and put the extra detail in the toggle.

```markdown
<details>
<summary><b>Agent notes</b></summary>

...

</details>
```

Rewrite the body whenever the change moves on, rather than appending to it.

Commit and push the intended changes when needed to make the requested PR or form usable, respecting existing authorization and repository conventions. Exclude unrelated changes, avoid force pushes, and use the correct base for dependent branches. Check for an existing open PR before creating a duplicate; if one exists, report it instead of claiming a new form was opened.

Write the body to a temporary file with literal newlines. Pass it with `--body-file`; do not interpolate Markdown into shell command text.

## Open the form

Use the GitHub CLI's browser mode with explicit base, head, title, and body:

```sh
gh pr create --web --base "$pr_base" --head "$pr_head" \
  --title "$pr_title" --body-file "$pr_body_file"
```

Keep `--web` in every form-opening attempt. `--head` skips the CLI's automatic pushing/forking prompts, so push the branch separately when needed. Browser mode opens the creation form; the user clicks the final submit button. Do not use `--dry-run` as a substitute for the form.

If the browser cannot open, provide a URL shaped like:

```text
https://github.com/OWNER/REPO/compare/BASE...HEAD?expand=1&title=ENCODED_TITLE&body=ENCODED_BODY
```

URL-encode the branch names and query values, preserving the compare separator and fork-head syntax when applicable. Use a standard URL encoder rather than manual escaping. Report whether the form opened or only a link was prepared.

## Create a PR

Use `gh pr create` with the same prepared base, head, title, and `--body-file`, without `--web`. Add `--draft` for `/create-pr`; leave it out for `/create-pr ready`. Return the resulting PR link and say whether it is a draft.

Reference: [GitHub CLI: gh pr create](https://cli.github.com/manual/gh_pr_create).
