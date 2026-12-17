---
name: linear-create
description: Create a Linear issue from the user's request and conversation, with a concise description and optional collapsed Agent notes.
disable-model-invocation: true
---

# Create a Linear issue

Use the conversation and relevant project guidance to identify the team and understand the request. Ask only if the destination or intended outcome is unclear. Leave unspecified fields at their Linear defaults.

## Write the issue

Give it a short, specific title that names the bug, problem, or feature request.

Write 2–4 sentences in plain language. Explain what happens today, why it matters and what should happen instead. Keep everything someone needs to understand the scope visible. Use limited formatting.

Provide as much detail as you can in a single collapsed section at the end. This can include reproduction steps, evidence, code references, implementation ideas or verification notes. Distinguish hypotheses from confirmed facts. Omit the toggle when there's nothing to add.

```markdown
Changing the date range resets the selected filters. People comparing two periods have to reselect the same filters each time. Keep the filters in place until the user clears them.

>>> Agent notes

Steps to reproduce:

1. Open the monthly report and set the region filter to "Nordics".
2. Change the date range from November to December.
3. The region filter resets to "All regions".

Confirmed: this happens even when both months have data for the selected region, so it isn't caused by an empty result.

Likely cause (unverified): `DateRangePicker` in `src/reports/filters.tsx` calls `resetFilters()` in its `onChange` handler. That looks intended for switching between reports, not for changing dates within one.

Possible fix: only reset filters when the report changes, and keep them when the date range changes. If a selected value doesn't exist in the new period, keep the filter and show the empty state.

To verify: repeat the steps above and confirm the region stays selected. Check that switching to another report still clears filters.

>>>
```

## File the issue

`/linear-create` authorizes creation without another confirmation. If the user only wants a draft, return the title and description without filing it.

Use Linear's `save_issue` with the team, title and description, omitting `id`. Send Markdown with real line breaks. If creation times out, check for the issue before retrying. Return the issue identifier and title linked to Linear.
