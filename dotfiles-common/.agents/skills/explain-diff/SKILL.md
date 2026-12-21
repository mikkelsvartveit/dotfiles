---
name: explain-diff
disable-model-invocation: true
description: Use when the user asks to explain or walk through a diff, branch, commit, range, or pull request. Open a syntax-highlighted HTML walkthrough in the default browser.
---

# Explain a diff

Explain what changed and why. Leave the repository unchanged.

## Understand the change

Use the requested comparison and respect any exclusions. With no target, compare the working tree with the merge base of HEAD and the repository’s default branch. Include staged and unstaged changes.

Check the diff statistics and read any linked issue or pull request description. Read the surrounding code. Trace callers and consumers when a change affects an interface or data format. Verify claims against the code and flag anything you cannot verify.

## Write the walkthrough

Start with the problem the change solves. Use short, numbered sections in the order that best explains the change. Introduce dependencies before their uses and group related edits across files.

For each section, identify the source file and quote only the relevant changed lines. Preserve the original text and `+` and `-` markers. Explain the effect, the reason for the change, and any important edge cases or unchanged behavior. For tests, connect the setup and expected result to the behavior they verify.

Use ASD-STE100 Simplified Technical English. Write short, active sentences with one topic each. Use at most 20 words for instructions and 25 for descriptions. Use repository terms consistently and format identifiers as inline code. Prefer prose. Omit filler, trivial edits, and repetitive summaries.

## Deliver the walkthrough

Save a uniquely named, standalone HTML file in the system temporary directory. Escape source text and embed styles so the file works offline.

Use syntax highlighting for each source language. Color tokens such as keywords, strings, and comments independently of addition and deletion colors. Verify that the rendered snippets preserve the source and diff markers and show token-level highlighting.

Open the file in the system default browser. Reply with a link to its absolute path. If opening fails, include the error and keep the file available.
