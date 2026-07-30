#!/usr/bin/env bash
set -euo pipefail

if [[ "${1:-}" == "--" ]]; then
  shift
fi

phase="${1:-}"
if [[ ! "$phase" =~ ^[1-9][0-9]*$ ]]; then
  echo "Usage: DATABASE_URL=... pnpm handoff:commit -- <completed-phase-number>" >&2
  exit 64
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL must be set so the migration and Prisma validation gate can run." >&2
  exit 64
fi

if [[ -z "$(git branch --show-current)" ]]; then
  echo "Refusing to commit from detached HEAD. Create or switch to a phase handoff branch first." >&2
  exit 65
fi

handoff="docs/implementation/phase-${phase}-handoff.md"
if [[ ! -f "$handoff" ]]; then
  echo "Missing required handoff: $handoff" >&2
  exit 66
fi

if ! rg -Fq "Phase ${phase} — complete." docs/implementation/current-state.md; then
  echo "current-state.md must declare Phase ${phase} complete before handoff commit." >&2
  exit 66
fi

if ! git diff --check; then
  echo "Whitespace errors must be resolved before the quality gate." >&2
  exit 67
fi

pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm db:deploy
pnpm prisma:validate
git diff --check

git add -A
if git diff --cached --quiet; then
  echo "No staged changes to commit." >&2
  exit 68
fi

git commit -m "chore(handoff): verify Phase ${phase}"
