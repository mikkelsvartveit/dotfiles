---
name: guided-review
description: Build an interactive, offline HTML guide to a code change, PR, or stack. Use for /guided-review or requests for a Linear-style guided review with contextual diffs and review progress.
---

# Guided review

Help the reviewer understand the change and check its important decisions. Leave the reviewed repositories unchanged. Keep review progress local. Do not post comments or approvals.

## Choose the comparison

Use the requested PR, stack, branch, commit, range, or files. With no argument, use the change under discussion, including related worktrees. Otherwise compare the working tree with the merge base of HEAD and the default branch. Include staged and unstaged changes. Check for relevant untracked files and disclose any omissions.

Read the issue, PR descriptions, diff statistics, surrounding code and affected callers. Verify the base and head for each layer. Compare each PR against its own merge base. Check the exact commits locally. Resolve missing refs without switching the user's branch. If the target is ambiguous, ask one focused question.

## Plan the guide

Start with the user-visible problem and the main decision. Group changes by behavior across files. Explain dependencies before their consumers. Give tests, translations and supporting edits separate steps when useful. Keep small reviews short.

For each step, explain the effect, then ask one concrete review question and answer it from evidence. Explain important edge cases, unchanged behavior and verification gaps. Connect test inputs to expected results. Use short, active sentences in Simplified Technical English. Use backticks for identifiers in prose.

Pick continuous line ranges that include the enclosing signature, condition or relevant caller. Use separate excerpts for separate methods, constructors and distant edits. Never present nonadjacent statements as consecutive lines. Keep enough context to see which branch runs. Check the Diff tab for coverage of all in-scope files.

## Render

Write a JSON plan in the system temporary directory. Use absolute repository roots and unique short names. Set `base` to a resolved comparison commit. Omit `head` for working-tree changes. Optional `paths` restricts Git to literal repository-relative paths. Omit unavailable links. Use the same repository name in each excerpt's `file` prefix. Ranges are inclusive, one-based head lines. Add `"old": true` for base lines, especially deletions. Every excerpt must touch a change.

```json
{
  "title": "Keep a selection intact when validation fails",
  "links": {"Issue": "https://example.org/issues/42"},
  "repos": [
    {"name": "web", "root": "/path/to/web", "base": "abc1234", "head": "def5678",
     "github": "https://github.com/owner/web", "pr": "https://github.com/owner/web/pull/42"}
  ],
  "steps": [
    {"title": "Validate before moving items", "group": "Implementation",
     "lead": "The editor checks the whole selection before the first move.",
     "question": "What happens if the last item fails?",
     "answer": "The early return keeps both lists intact.",
     "parts": [
       {"file": "web/src/list.ts", "lines": [18, 26], "title": "Bulk transfer",
        "text": "The guard runs before the loop in `transfer`."}
     ]}
  ]
}
```

Run `uv run --script <skill-directory>/scripts/render.py <plan.json>` from a temporary directory. Python 3.10+ with Pygments also works directly. The renderer prints a unique HTML path. It reads tracked Git changes, builds the Guide and Diff tabs and embeds the source, styles and scripts for offline use. For a patch without a local repository, use a temporary Git fixture with the correct base. For a comparison with no text changes, explain the metadata or empty diff directly.

## Verify and deliver

Check the counts against Git. Test navigation from excerpts to matching hunks and back, progress controls and source links. Verify exact diff markers, syntax colors and line numbers. At desktop and mobile widths, wrap long lines and align continuations with the first code character. Keep markers and indentation in their own column.

Show the guide inline when possible, unless the user requests a different delivery method.

1. Run `html_preview` on the generated file, then use `html_render` with the same content and the preview height. If the tools reject a local path, pass the HTML directly. For size limits, try a losslessly compacted copy. Keep all steps, diffs and controls intact.
2. Stop after a successful inline render. A preview alone does not show the guide to the user.
3. If inline rendering is unavailable or fails, open the original HTML in the default browser. If opening fails, report the error.

Always link to the original file by its absolute path and report any missing scope or verification gaps.
