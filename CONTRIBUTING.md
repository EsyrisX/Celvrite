# Contributing to Celvrite

Repository: <https://github.com/EsyrisX/Celvrite>.

Thank you for your interest in Celvrite. This guide explains how the project is
built, the checks every change must pass, and the rules that protect users'
documents. The technical design is described in [`ARCHITECTURE.md`](ARCHITECTURE.md)
and the progress in [`ROADMAP.md`](ROADMAP.md) (both in French, like the code
comments).

## Getting started

Prerequisites:

- [Rust](https://rustup.rs): the version is pinned by `rust-toolchain.toml`
  (rustup installs it automatically, with `clippy` and `rustfmt`).
- Node.js 20 or later and [pnpm](https://pnpm.io) 10.
- The system dependencies of Tauri 2: see
  <https://tauri.app/start/prerequisites/> (on Debian or Ubuntu:
  `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `librsvg2-dev`,
  `libayatana-appindicator3-dev`).

```bash
pnpm install --frozen-lockfile
pnpm tauri dev        # run the application with hot reload
```

## Required checks

A change is ready only when all of these pass:

```bash
pnpm check                                        # typecheck, lint, format, TypeScript tests, bundle check
cd src-tauri && cargo test                        # Rust tests
cd src-tauri && cargo clippy --all-targets -- -D warnings
cd src-tauri && cargo fmt --check
```

The CI runs the same checks on Linux, Windows and macOS for every push and pull
request (`.github/workflows/ci.yml`). Passing tests and a successful build are not
a validation of the behavior: each phase is also tested by hand on Windows before
it is considered done.

Other useful commands:

```bash
pnpm tauri build --config src-tauri/tauri.unsigned.json  # release binaries and installers (no update signatures)
UPDATE_FIXTURES=1 pnpm vitest run tests/fixtures.test.ts      # regenerate formatted-mode references, then review the diff
UPDATE_FIXTURES=1 pnpm vitest run tests/export-html.test.ts   # regenerate export references, then review the diff
pnpm notices                                      # regenerate THIRD-PARTY-NOTICES.md after a dependency change
```

## How work is organized

- Development goes **phase by phase**, each phase split into small tasks with an
  identifier (`L1`, `M2`, `D3`...). A phase or a step never starts without the
  maintainer's approval.
- **One commit per task**, with a prefix and the task identifier:
  `feat(L3): ...`, `fix(M1): ...`, `docs(D2): ...`, `test:`, `ci:`, `chore:`.
- **Every bug fix starts with a test that reproduces the bug** (it must fail before
  the fix).
- No silent `TODO` and no placeholder code: what is not done is written in
  `ROADMAP.md` with its known limits.
- Do not rewrite what works without a reason, and never remove a feature of the
  specification (the full list is in `ROADMAP.md`).
- Check the current versions of packages and crates before adding them, and use
  the current Tauri 2 APIs.
- User-visible changes get an entry in `CHANGELOG.md`.

## Data safety rules

These rules are not negotiable. Any change that touches one of them must come with
a test.

1. A document is marked “saved” only after a **successful** write, and only for the
   version that was actually written (`snapshot` / `markSaved`).
2. Every write to disk goes through the atomic write of `src-tauri/src/fs_ops.rs`.
3. Switching between source mode and formatted mode **without editing** never
   changes a single byte of the Markdown. Formatted mode serializes the document
   only if it was modified.
4. Changing modes never clears the “modified” indicator.
5. When in doubt, or after an error, closing is refused rather than losing work.
6. A file that cannot be read back faithfully (not UTF-8) is refused, never
   corrupted.

## Code conventions

- Strict TypeScript, no framework (native DOM), no `any`, no `@ts-ignore`.
- All calls to `invoke` live in `src/ipc/`, typed. The front end has no direct
  access to the disk or to dialogs: no `fs` or `dialog` permission in
  `src-tauri/capabilities/`. Any new permission must be justified.
- Only `src/editor/` imports CodeMirror or Milkdown. Milkdown is never imported
  statically from code loaded at startup: only with `import()` (the bundle check of
  `pnpm check` fails otherwise).
- Rust errors reach the front end as `{ kind, path, detail? }`; the readable message
  is built in TypeScript. A new `kind` is added in `error.rs`, in `src/ipc/index.ts`
  and in the tests.
- `cargo clippy -D warnings` with no exception.

## Interface texts and languages

The interface is available in **French and English**.

- Every text shown to the user is in `src/i18n/`: `fr.ts` is the reference
  dictionary and `en.ts` has exactly the same shape. Nothing is hard-coded in
  components, including `aria-label`, `title` and placeholders.
- **Always update both dictionaries together.** The compiler rejects a missing key,
  an extra key or a function with different parameters, and the tests check that
  no text is empty and that each translation uses the same parameters.
- A text with a value is a function (`(name: string) => ...`). Numbers and dates
  are formatted with `toLocaleString` and the locale of the dictionary.
- The tests run with a French system language
  (`tests/helpers/language-setup.ts`); see `tests/i18n-english-dom.test.ts` to test
  the English interface.

## Anonymity of contributions

The repository is public. Contributions are made under a pseudonym and contain no
personal information.

- Configure Git with your pseudonym and the private address that GitHub provides
  (Settings > Emails > “Keep my email addresses private”):

  ```bash
  git config user.name "YourPseudonym"
  git config user.email "ID+YourPseudonym@users.noreply.github.com"
  ```

- No real name, employer, school, city, user name or personal path in code,
  comments, commit messages, documents, test files, screenshots or file metadata.
  Use neutral examples (`/home/user/notes.md`, `notes.md`).
- Screenshots are taken in a clean session (no personal files, window titles or
  paths) and their metadata is removed.

## Tests and reference files

- TypeScript: Vitest, in `tests/`. Rust: `#[cfg(test)]` modules in each file.
- Markdown round trips use reference files in `tests/fixtures/` (each `NAME.md` and
  the expected `NAME.rich.md` after an edit in formatted mode). They are excluded
  from Prettier: their exact bytes matter.
- `docs/demo.md` covers all the supported syntax and is written in the canonical
  form of formatted mode: `tests/demo-doc.test.ts` checks that it is restored
  byte for byte. Keep it that way if you edit it.
- Performance tests use `tests/helpers/perf.ts` (median of several runs, margin in
  CI); never a threshold on a single measurement.

## Pull requests

- `main` is always the latest published version. Work happens on one branch per
  version, `version/<X.Y.Z>` (larger features on `feature/<name>`, merged into a
  version branch): open your pull request against the branch of the next version,
  not against `main`.
- Keep a pull request to one task, with the checks above passing.
- Describe what changed, how you tested it, and the known limits.
- If the change affects what users see, update `CHANGELOG.md`, both dictionaries,
  and `README.md` if needed.

By contributing, you agree that your contribution is released under the MIT
License of the project. The name and logo of Celvrite are not covered by that license
(see [`assets/brand/TRADEMARKS.md`](assets/brand/TRADEMARKS.md)).
