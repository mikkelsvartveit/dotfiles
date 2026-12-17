---
name: linear-create
description: Create a Linear issue from the user's request and conversation, with a concise description and optional collapsed Agent notes.
disable-model-invocation: true
---

# Create a Linear issue

Use the conversation and relevant project guidance to identify the team and understand the request. Ask only if the destination or intended outcome is unclear. Leave unspecified fields at their Linear defaults.

## Write the issue

Give it a short, specific title that names the problem or desired outcome.

Write 2–4 sentences in plain language. Explain what happens today, why it matters and what should happen instead. Keep everything someone needs to understand the scope visible. Skip headings, bold labels and boilerplate. Use a short list only when it makes steps or requirements easier to follow.

Put any useful supporting detail in a single collapsed section at the end. This can include reproduction steps, evidence, code references, implementation ideas or verification notes. Distinguish hypotheses from confirmed facts. Omit the toggle when there's nothing to add. Keep secrets and customer data out of both sections.

```markdown
Changing the date range resets the selected filters. People comparing two periods have to reselect the same filters each time. Keep the filters in place until the user clears them.

>>> Agent notes

Reproduced with the region filter on the monthly report. Switching between months clears the region even when both months have matching data.

>>>
```

## File the issue

`/linear-create` authorizes creation without another confirmation. If the user only wants a draft, return the title and description without filing it.

Use Linear's `save_issue` with the team, title and description, omitting `id`. Send Markdown with real line breaks. If creation times out, check for the issue before retrying. Return the issue identifier and title linked to Linear.
