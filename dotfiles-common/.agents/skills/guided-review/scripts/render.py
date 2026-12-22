# /// script
# requires-python = ">=3.10"
# dependencies = ["pygments>=2.17,<3"]
# ///
"""Render a guided review from a JSON plan and local Git comparisons."""

import hashlib
import json
import re
import subprocess
import sys
import tempfile
from html import escape
from pathlib import Path
from urllib.parse import quote, urlsplit

from pygments.lexers import TextLexer, get_lexer_for_filename
from pygments.token import Comment, Keyword, Name, Number, Operator, String
from pygments.util import ClassNotFound

TEMPLATE = Path(__file__).resolve().parents[1] / "assets" / "review.html"


def url(value):
    if not value:
        return ""
    if urlsplit(value).scheme not in ("http", "https"):
        raise ValueError("Use HTTP or HTTPS links")
    return escape(value)


def highlight(lexer, text):
    colors = [(Comment, "comment"), (Keyword, "key"), (String, "str"),
              (Name.Function, "fn"), (Name.Class, "fn"), (Name.Builtin, "fn"),
              (Name.Tag, "key"), (Name.Attribute, "fn"), (Operator, "op"), (Number, "op")]
    chunks = []
    for _, token, value in lexer.get_tokens_unprocessed(text):
        css = next((color for kind, color in colors if token in kind), None)
        safe = escape(value)
        chunks.append(f'<span class="{css}">{safe}</span>' if css else safe)
    result = "".join(chunks)
    if re.sub("<[^>]*>", "", result) != escape(text):
        return escape(text)
    return result


def block(rows, lexer, old=False):
    side = 0 if old else 1
    numbers = [r[side] for r in rows if r[side] is not None]
    target = next(i for i, r in enumerate(rows) if r[2] != " ")
    margin = min((len(s) - len(s.lstrip(" \t")) for _, _, _, s in rows if s.strip()), default=0)
    lines = []
    for left, right, marker, text in rows:
        code = text.lstrip(" \t")
        indent = text[:len(text) - len(code)]
        style = {"+": "add", "-": "del", " ": "ctx"}[marker]
        lines.append(
            f'<div class="line {style}"><small>{left or ""}</small><small>{right or ""}</small>'
            f'<span class="prefix">{marker}<span class="trim">{indent[:margin]}</span>{indent[margin:]}</span>'
            f'<span class="src">{highlight(lexer, code)}</span></div>'
        )
    return dict(start=numbers[0], end=numbers[-1], old=old, html="".join(lines),
                target=rows[target][:2])


def read_rows(patch):
    left = right = None
    rows = []
    for line in patch.split("\n"):
        if line.startswith("@@ "):
            if left is not None:
                raise ValueError("Multiple hunks in source. Increase the Git context limit.")
            left, right = map(int, re.match(r"@@ -(\d+)(?:,\d+)? \+(\d+)", line).groups())
        elif left is not None and line and line[0] in " +-":
            mark = line[0]
            rows.append((None if mark == "+" else left, None if mark == "-" else right, mark, line[1:]))
            left += mark != "+"
            right += mark != "-"
    return rows


def read_repo(repo, files, sources):
    def git(*args):
        return subprocess.check_output(
            ["git", "--literal-pathspecs", *args], cwd=repo["root"]
        ).decode("utf-8", errors="replace")

    def resolve(ref):
        return git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}").strip()

    base = resolve(repo["base"])
    head = resolve(repo["head"]) if repo.get("head") else ""
    diff = ["diff", "--no-color", "--no-ext-diff", "--no-textconv", "--find-renames",
            "--ignore-submodules=none", base]
    if head:
        diff.append(head)
    paths = repo.get("paths", [])
    items = iter(git(*diff, "--name-status", "-z", "--", *paths).split("\0")[:-1])
    for status in items:
        before = next(items)
        path = next(items) if status.startswith("R") else before
        name = repo["name"] + "/" + path
        if name in files:
            raise ValueError(f"Duplicate file key {name}. Use distinct repository names.")
        patch = git(*diff, "-U9999999", "--", *dict.fromkeys([before, path]))
        rows = read_rows(patch)
        try:
            lexer = get_lexer_for_filename(path)
        except ClassNotFound:
            lexer = TextLexer()
        sources[name] = rows, lexer
        spans = []
        for i, row in enumerate(rows):
            if row[2] == " ":
                continue
            if spans and i - 3 <= spans[-1][1]:
                spans[-1][1] = i + 4
            else:
                spans.append([max(0, i - 3), i + 4])
        blocks = []
        for start, end in spans:
            subset = rows[start:end]
            b = block(subset, lexer, not any(r[1] for r in subset))
            b["changes"] = [r[:2] for r in subset if r[2] != " "]
            blocks.append(b)
        remote = repo.get("github", "").rstrip("/")
        pr = repo.get("pr", "")
        files[name] = dict(
            repo=escape(repo["name"]), path=escape(path), status=status,
            before=escape(before), sha=head[:8] or "working tree",
            url=url(f"{remote}/blob/{head}/{quote(path)}") if remote and head else "",
            oldUrl=url(f"{remote}/blob/{base}/{quote(before)}") if remote else "",
            pr=url(pr + "/files#diff-" + hashlib.sha256(path.encode()).hexdigest()) if pr else "",
            plus=sum(r[2] == "+" for r in rows), minus=sum(r[2] == "-" for r in rows),
            blocks=blocks, meta=escape(patch.strip()) if not rows else "",
        )


def guide(plan, sources):
    steps = []
    for s in plan["steps"]:
        parts = []
        for item in s["parts"]:
            name = item["file"]
            rows, lexer = sources[name]
            old = bool(item.get("old"))
            start, end = item["lines"]
            side = 0 if old else 1
            indexes = [i for i, row in enumerate(rows) if row[side] is not None and start <= row[side] <= end]
            if len(indexes) != end - start + 1 or not indexes:
                raise ValueError(f"Invalid range {name} {start}–{end}")
            i, j = indexes[0], indexes[-1] + 1
            while i and rows[i - 1][side] is None:
                i -= 1
            while j < len(rows) and rows[j][side] is None:
                j += 1
            if all(row[2] == " " for row in rows[i:j]):
                raise ValueError(f"No change in {name} {start}–{end}")
            parts.append(dict(file=name, title=escape(item["title"]), text=escape(item.get("text", "")),
                              **block(rows[i:j], lexer, old)))
        if not parts:
            raise ValueError("Each step needs a code excerpt")
        steps.append(dict(title=escape(s["title"]), lead=escape(s["lead"]), q=escape(s["question"]),
                          a=escape(s["answer"]), group=escape(s.get("group", "Implementation")), parts=parts))
    if not steps:
        raise ValueError("Add at least one guide step")
    return steps


def main():
    plan = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    files, sources = {}, {}
    for repo in plan["repos"]:
        read_repo(repo, files, sources)
    if not files:
        raise ValueError("No changes in this comparison")
    steps = guide(plan, sources)
    links = {escape(k): url(v) for k, v in plan.get("links", {}).items()}
    for repo in plan["repos"]:
        if repo.get("pr"):
            links[escape(repo["name"])] = url(repo["pr"])
    data = json.dumps([files, steps, plan["title"], links], ensure_ascii=True).replace("<", r"\u003c")
    digest = hashlib.sha256(data.encode()).hexdigest()[:20]
    page = TEMPLATE.read_text(encoding="utf-8").replace("REVIEW_ID", digest).replace("DATA_HERE", data)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", prefix="guided-review-", suffix=".html", delete=False) as f:
        f.write(page)
        print(Path(f.name).resolve())


if __name__ == "__main__":
    main()
