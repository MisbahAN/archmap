# Conventions

## Code
- Ponytail (full): smallest complete change, nothing speculative.
- TypeScript strict, `noUncheckedIndexedAccess`, no `any`, no `@ts-ignore`. ESM only. Biome only.
- Should read hand-written: clean, minimal, no AI slop.
- Clear boring names. Maps named keyToValue, e.g. `pathToFile`.
- Comments only explain why, in one line. Doc comments only on exported API.
- A known shortcut: `// shortcut: <the limit>, <when to upgrade>`.
- A new dependency gets a one-line justification in the PR. If 20 lines do it, write the 20 lines.
- Extractors never throw. One bad file never kills a run. Same input gives same output: sort everything.
- Never cut: validation at trust boundaries, error handling that prevents data loss, security, accessibility.

## Tests
- No big unit suite. One small fixture project per language with expected graph output.
- Pack smoke test on all three OSes. Vitest only for AI provider code.
- Tests never hit the network.

## Git and PRs
- Commits and PR titles: 3–8 words, Conventional Commits, lowercase.
- Plain commits: no trailers (even co-author), no AI attribution.
- PR body: What / Why / Check / Skipped-risks, phone-readable, ends with `Closes #n`.
- Branches: `feature/x`, `bug/x`, `chore/x`, `docs/x`. One issue, one branch, one PR under ~300 lines.
- Squash merge after CI is green and CodeRabbit comments are handled. Never force-push main.
- Add a changeset when users would notice the change.

## Numbers
- Every number on the site, in the README or in a report is measured. Never invent one.
- No telemetry, ever. Never an API key in a flag or in generated output.
- The site's example report, `docs/report.png` and the og image are built after the version bump, with the published version, so the number matches. A changed og image gets a new file name.
