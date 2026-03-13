# cmdcap release guide

This project is currently local-install only. Use these steps to cut a release with accurate docs and basic safety checks.

## Release checklist

1. Confirm version intent (for now: manual semver in `package.json`).
2. Update `CHANGELOG.md`:
   - Move shipped notes from `Unreleased` into the target version section.
   - Add release date.
3. Ensure `README.md` still matches actual support scope (Fish + Ghostty only).
4. Run verification commands.
5. Create a signed/annotated tag (if your workflow requires signing).
6. Push commit and tag.
7. Publish release notes from `CHANGELOG.md`.

## Pre-release checks

Run from repo root:

```bash
bun test
bash -n bin/cmdcap
fish -n fish/conf.d/cmdcap.fish fish/functions/lastout.fish fish/functions/lastmeta.fish
```

Quick command existence sanity check:

```bash
command -v bun
command -v bash
command -v fish
command -v script
command -v python3
```

If any command is missing, stop and fix environment before tagging.

## Release flow (example)

```bash
# 1) Edit package.json and changelog
# 2) Run checks above

git add README.md CHANGELOG.md docs/release.md package.json
git commit -m "release: cut v0.1.0"
git tag -a v0.1.0 -m "v0.1.0"
git push origin main
git push origin v0.1.0
```

Adjust branch name if you do not release from `main`.

## Post-release checks

- `git show vX.Y.Z --stat` includes expected docs/code.
- Fresh local install still works from current `README.md` steps.
- `lastout` and `lastmeta` work in a new Ghostty Fish session.
