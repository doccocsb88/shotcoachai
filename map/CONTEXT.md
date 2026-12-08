# How to walk this map

Walk on demand (L0 → L1 → cluster `_index.md` → 1 card). Keep one read slice under ~8,000 tokens; never load all of `objects/` at once.

## Source-of-truth & universes

Code wins over comments and markdown docs. Cards cite `path:line` and never duplicate full specs.

| Universe | Meaning | Editing rule |
|---|---|---|
| `live` | Wired and active in production flows | Implement and cite against these |
| `leftover` | Still wired on a secondary/transition path | Touch only if that path is explicitly in scope |
| `ghost` | Zero references in `src/` (dead stubs or legacy files) | Do **not** implement against these |

## Conventions

- Card filenames use `kebab-case.md`.
- Every `_index.md` is generated — never hand-edited: `python3 -I map/_tools/index.py <folder>`.
- Verify every link from repo root: `python3 -I map/_tools/links.py . --skip node_modules --skip graphify-out --skip ios --skip android --skip demos --skip screenshots`.
