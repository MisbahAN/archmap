# Changelog

## 0.4.3

- System design counts a string only when it is passed to a call, so lists of names, text built for display and policy constants no longer draw arrows.
- It finds a React app in a subfolder, a Vercel Go function, and ClickHouse and MongoDB Atlas databases, and puts health-check services under dev tools.

## 0.4.2

- System design only counts a store or API the code really uses: a real import, a client call, a connection string or a called address. Names in regexes, strings, lists, examples, docs and benchmarks no longer count.
- Next.js apps show up, and the browser arrow points at the line that returns the page.
- Copy Mermaid works inside VS Code.

## 0.4.1

- The System design tab, with proof for every box and arrow.
- The report follows VS Code's light or dark theme and runs under a strict content security policy.
- Export JSON works through a save dialog.
- The report header shows the extension's own version.
- An icon, a license, a homepage and keywords.
- A warning with an Open Folder button when no folder is open.

## 0.1.0

- First version: the module map, imports, schema and API tabs, and an optional Copilot summary.
