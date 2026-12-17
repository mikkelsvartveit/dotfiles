---
name: html
description: Generate a self-contained HTML explainer page that teaches a topic, then open it in the browser.
argument-hint: "[topic]"
disable-model-invocation: true
---

# HTML explainer

Build a single local HTML page that teaches the topic below, then open it in the browser.

**Topic:** $ARGUMENTS

If the topic is empty, explain whatever the conversation has been about most recently.

## 1. Understand before writing

- Read the real code, docs or data behind the topic first. Every claim, name and snippet on the page must match the source, so quote actual function names, types and file paths.
- Work out what the reader is confused about and teach that. Start from what they already know (the conversation shows this) and build up step by step.

## 2. Structure

- An `<h1>` title plus a one-line lede saying what the page covers.
- Numbered `<h2>` sections, each introducing **one** concept and building on the previous one. Usually 4–8.
- Define every piece of jargon where it first appears. Avoid terms the source doesn't use; if you have to coin one, say so.
- Show real code in `<pre><code>`, kept short: just the lines that matter, with `…` for the rest.
- End with the file paths involved, so the reader can find the source.

## 3. Make it interactive where that helps

When the concept has states, inputs or before/after behavior, add a live demo instead of describing it:

- Toggles (segmented buttons with `aria-pressed`) that switch scenarios, plus a visual that updates (chart, table, diagram).
- A small JS model that **mirrors the real logic** in simplified form. Say on the page that it's a simplified mirror with made-up data.
- A short verdict line under the demo, explaining what the current state shows.
- Show the intermediate data (computed values, the object passed to a library) next to the visual, so cause and effect are visible.

Skip interactivity for purely conceptual topics. A clear diagram (inline SVG) or table is often enough.

## 4. Technical rules

- One self-contained `.html` file. CSS and JS inline.
- External scripts only from `cdnjs.cloudflare.com` with an exact pinned version (e.g. `highcharts/11.4.8`). Use none if inline SVG/JS will do.
- Colors as CSS custom properties on `:root`, redefined for dark mode under `@media (prefers-color-scheme: dark)`. Give `body` an explicit background. Libraries that take colors in JS (charts) should read the tokens via `getComputedStyle` and re-render on color-scheme change.
- Readable layout: max width ~860px, 16px side gutter, no horizontal page scroll (wrap wide tables/code in `overflow-x: auto`).
- System font stack, monospace for code. Clean and calm, not flashy.
- Accessible basics: semantic HTML, keyboard-usable controls with visible focus, color is never the only signal.

## 5. Save and open

- Write the file to the session scratchpad directory if the system prompt lists one, otherwise `/tmp`. Use a short descriptive kebab-case filename, e.g. `production-overlay.html`.
- Open it: `open <path>` on macOS, `xdg-open <path>` on Linux.
- Don't publish it as an Artifact unless asked.

## 6. Report

Reply briefly, with:
- the full absolute path of the file
- a short list of what the sections cover
- what to try in the interactive part, if there is one
- that you haven't viewed the rendered page yourself, so they should say if anything looks off
