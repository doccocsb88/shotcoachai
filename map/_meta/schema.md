# System Map Schema

Closed node types: `object` and `process`. Slug style: `kebab-case.md`.

## `object` card

Required YAML frontmatter:
- `type: object`
- `cluster: studio-flows | pose-library | navigation-shell | monetization-growth | backend-platform`
- `universe: live | leftover | ghost`
- `status: stub | verified | stale`
- `description:` one-line summary for `_index.md`
- `entity:` owning source file path
- When `status: verified`: `verified_at: YYYY-MM-DD` and `commit: <sha>`

Required sections (per [object template](../_templates/object.md)):
1. One-sentence summary (include product vs code name if they differ)
2. `## Why this shape`
3. `## Shape` + `Citations:` (`path:line`)
4. `## Connected to` (`owns`, `owned-by`, `joins`, `looks-like-but-is-not`)
5. `## If you change this` (`Hits`, `Does not hit` — first-order only)
6. `## Surfaces`
7. `## See` (relative links to source files)

## `process` card

Required YAML frontmatter:
- `type: process`
- `status: stub | verified | stale`
- `description:` one-line summary for `_index.md`
- `consumes:` list of relative `.md` links to `../objects/...`
- `produces:` list of relative `.md` links to `../objects/...`
- When `status: verified`: `verified_at: YYYY-MM-DD` and `commit: <sha>`

Required sections (per [process template](../_templates/process.md)):
1. One-sentence movement summary
2. `## Input → Movement → Output`
3. `## Why this shape`
4. `## Steps` (numbered, citing `path:line`)
5. `## If you change this` (`Hits`, `Does not hit`)
6. `## Surfaces`
7. `## See` (links to object cards and source files)
