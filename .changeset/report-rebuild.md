---
"@misbahan/archmap": minor
---

Rebuild the HTML report. Diagrams are laid out by the CLI and drawn as plain SVG, so a 56-file repo's report drops from 3.76 MB to 121 KB and nothing is scaled down. Modules are grouped by top folder, tests are hidden until you ask, hovering a module shows what it imports, and the data flow tab is now an import tree.
