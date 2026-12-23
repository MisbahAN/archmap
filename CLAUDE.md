# archmap

Open-source CLI that parses a codebase with tree-sitter and writes an HTML report, `archmap.md` and a JSON graph. pnpm + Turborepo monorepo. Spec of record: `docs/archmap-instructions.md`.

@CONVENTIONS.md

## Rules
- Ponytail (full) is on for all coding work.
- **Plain commits only.** No trailers of any kind, no session links, no "Generated with Claude" in commits or PRs. CI fails if one slips in.
- PR body follows `.github/pull_request_template.md`.
- Stop and ask Misbah before: publishing anything (npm, VS Code, Open VSX), the first production deploy, changing repo visibility, branch protection or secrets, buying anything, deleting branches, force-pushing, dropping something from the definition of done.
- Misbah does all logins, 2FA and tokens. Never ask for a secret in chat.
- Progress lives in GitHub issues (milestone `v0.1.0`, board `archmap v0.1`).

## Commands
- Check: `pnpm biome:check && pnpm typecheck && pnpm build`
