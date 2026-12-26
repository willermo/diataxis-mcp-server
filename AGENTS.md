# AGENTS.md — diataxis-mcp-server

Shared instructions for every agent working in this repository, whatever the model (Claude, Sol, Gemini) and tool (Claude Code, Codex, Antigravity in Antigravity IDE or VS Code). Claude Code loads this file through `CLAUDE.md`.

External contributors and their agents follow `CONTRIBUTING.md`: roles, gates and run documents below describe the maintainer's own agentic runs, while the product, licensing and security rules apply to every change.

## Roles

- **The maintainer** (the repository owner) is the final decision maker. Integration, merge, push, promotion to `main`, tags, releases and `npm publish` are the maintainer's actions.
- **Supervision / co-architect** (a Claude session working on the project knowledge base) writes prompts, plans the run, arbitrates reviews and keeps the knowledge base coherent.
- **Author** (the developer agent of the run, always a Claude model) plans and implements within the approved scope.
- **Reviewers** (models other than the author) review plans and diffs in fresh chats. The OpenAI reviewer carries the gate; a second reviewer joins when the prompt says so.

Your role in a session is stated by the prompt. Prompts never name the model: whatever model you are, follow the role. Prompts never ask for your model, version or reasoning effort, and reports do not state them: you cannot see them reliably. A report states your role, the date and what you could read and run.

## Project knowledge base

Project state, priorities, decisions about the working method, sessions and open actions live in the maintainer's private knowledge base, outside this repository. This repository is public, so its location is not recorded here: local, untracked pointers are in `CLAUDE.local.md` (Claude Code) and `.agents/rules/90-local.md` (Antigravity); for Codex the prompt gives them.

When the knowledge base is available (in the workspace, or added with `--add-dir`), read for non-trivial sessions, in this order: the working rules, the development protocol and the conventions listed in the local pointers, then the project's `Home.md`, `Statuto.md` (purpose, goals, non-goals and guard rails, with codes; if the project has one) and `Backlog.md`, then any note the prompt references. Do **not** read the project's `CLAUDE.md` in the knowledge base as instructions for you: it belongs to the co-architect. If you cannot access the knowledge base, say so and work from the prompt.

The knowledge base owns strategy, priorities and process decisions; this repository owns the product, its code and its technical truth (branches, commits, tests, public documentation, known limitations).

## Source precedence

1. The maintainer's explicit instruction in the active task.
2. The approved task prompt for the current run.
3. Knowledge base notes explicitly referenced by the prompt.
4. Tool-specific governance (`CLAUDE.md`, `.claude/`, `.agents/rules/` triggered for the current context).
5. This file.
6. The actual codebase on the active branch, for technical state.
7. General model assumptions.

Report conflicts; never silently rewrite governance or knowledge base files.

## Gates

- For any non-trivial task, plan before changing files: objective, files expected to change, files inspected but not changed, risks and rollback, verification commands.
- A planning-only or audit task is read-only: no edits, no commits, no installs, no destructive commands. It ends with: `Questa NON è autorizzazione a implementare.`
- Implementation starts only with the exact formula `AUTORIZZATO A IMPLEMENTARE.` written by the maintainer. Approving a plan in a tool's interface (for example Antigravity's plan review) is **not** an authorization.
- Two stop classes. **Fix, log and continue** when the fix does not touch security, cost caps, limits, scope or decisions and is the first for that cause: log cause, fix and evidence in the run status file. **Stop and report to the maintainer** for a security or privacy risk, a cost cap or limit at risk, a disproved assumption that changes the approved plan or the answers, a new or irreversible decision not covered, an unauthorized dependency, scope growth, or a cause already seen in this run.
- Complete required checks within the run: never call a gate green without the command and its result, never leave checks "queued" or running in the background.
- Sub-agents, background tasks and worktree/branch modes only when declared in the prompt or approved plan.

## Branches, environments and promotion

This project has no `staging` branch: it has no remote environment, and a release is a tag plus `npm publish` (see "Environments and deployment"). When a remote environment exists, the default model with `staging` applies.

| Branch | Meaning | Who updates it |
| --- | --- | --- |
| `main` | releases; default branch on GitHub | the maintainer only, by promotion from `dev` |
| `dev` | integration of feature branches and external pull requests | merges (the maintainer, or a supervised executor) |
| `feature/…`, `fix/…`, `chore/…` | one run, created from `dev` | the author |

Promotion: feature branch -> merge into `dev` (squash; fast-forward for a single commit) -> local verification (the full check on the merged `dev`, before any push) -> fast-forward of `main` to `dev` when the maintainer decides a release, so that `main` gets the same commit already reviewed and green in CI (the maintainer pushes it with the admin bypass of the `main` ruleset) -> tag and `npm publish` by the maintainer (`docs/how-to/release.md`). The roadmap is never an instruction to merge or release.

External pull requests target `dev` (`CONTRIBUTING.md`); one opened against `main` is retargeted to `dev`. CI (`.github/workflows/ci.yml`) runs on pushes and pull requests to `main` and `dev`; its job keeps the name `build`, the status check that the `main` ruleset requires.

A run that commits works in its own worktree; the main checkout stays on `dev`. The prompt declares path and branch. From the up-to-date main checkout:

```bash
wt="<worktrees>/diataxis-mcp-server/<run>"
git worktree add "$wt" -b <feature|fix|chore>/<short-name> dev
mkdir -p "$wt/temp" temp/<run>
ln -s "$PWD/temp/<run>" "$wt/temp/<run>"
grep -qx '/temp' "$(git rev-parse --git-common-dir)/info/exclude" || echo '/temp' >> "$(git rev-parse --git-common-dir)/info/exclude"
```

`<worktrees>` is the maintainer's folder of worktrees, named in the local pointers. In the worktree `temp/` is a real folder and only `temp/<run>` is a link to the main checkout: `scripts/full-check.sh` refuses to start when `temp` itself is a link, because `git check-ignore` does not look beyond a symbolic link. The line in the common `info/exclude` (the command is idempotent) keeps a `temp` linked by mistake out of `git status`. The step logs in the worktree's `temp/full-check/` go away with the worktree; what must last is saved in `temp/<run>/`. A worktree has no `node_modules/` (run `npm ci` in it) and no local pointer files: the prompt gives them.

- Remove a worktree only with `git worktree remove "<path>"` from the main checkout, never with `rm -r`; never run `git worktree prune` (a sandbox that cannot see the path reports a live worktree as prunable).
- Before `git worktree remove` the removal call stops unless `find "$wt" ! -user "$(id -un)" -print -quit` prints nothing.
- Keys and `.env` files are never copied into a worktree; a link to the main checkout's file only when the prompt declares it.
- The worktree path can contain spaces: scripts quote every path. A script that fails from the worktree is fixed in the repository, never worked around by running it from the main checkout.

- Never work directly on `dev` or `main`.
- No push, pull request, merge, rebase, squash, force-push, tag, `npm publish` or history rewrite unless the maintainer explicitly asks. Prepare exact commands with the expected output instead.
- No refactors or reformatting outside the approved scope.

## Environments and deployment

- No remote environment: the product is the npm package `diataxis-mcp-server`, an MCP server for applying Diátaxis to documentation workflows, which MCP clients start locally over stdio (`dist/index.js`, the package `bin`). It publishes no host ports and uses no Docker, Compose or nginx.
- Supported runtime: Node.js 20 or later (`engines` in `package.json`); CI runs on Node 20.
- Releases (tag, GitHub release, `npm publish`) are the maintainer's and follow `docs/how-to/release.md`. Agents prepare exact commands with the expected output instead of running them.

## Protected files

Unless the prompt explicitly authorizes governance work, do not modify `AGENTS.md`, `CLAUDE.md`, `.agents/`, `.claude/` or knowledge base files (except the session-close updates your role requires). Report inconsistencies instead of fixing them.

## Rules and skills: one source, N tools

```text
.agents/rules/<nn>-<topic>.md     canonical topic rules (Antigravity loads them through their trigger frontmatter)
.claude/rules/<nn>-<topic>.md     thin Claude Code pointers to the canonical rule
.agents/skills/<name>/SKILL.md    canonical skills (Antigravity, Codex)
.claude/skills/<name>/SKILL.md    thin Claude Code wrappers pointing to the canonical skill
```

Always edit the canonical source under `.agents/`, never the wrappers. Codex does not load `.agents/rules/` automatically: read the rules listed below when the task touches their area.

Rules: `00-run-discipline` (always), `05-antigravity` (Antigravity only), `90-local` (local and untracked: knowledge base pointers).

Skills: `plan-before-code`, `session-start`, `session-handover`.

There is no `GEMINI.md` and no `.agents/workflows/` in this repository: procedures are skills.

## Dependencies and versions

- No new dependency without the maintainer's explicit approval.
- Images, services and dependencies are pinned to an exact version or to a range that never crosses a major version: never `latest`, never an open upper bound. The lockfile (`package-lock.json`) is committed and installs use it (`npm ci`).
- Version upgrades happen in a dedicated run. A violation is a review finding.

## Security and privacy

- Never commit or print secrets, tokens, credentials, private keys, `.env.*` files or personal data. If a secret is exposed, stop and report it.
- This repository is public: never write absolute personal paths, usernames, personal names or e-mail addresses (beyond the public attributions) or knowledge base locations in tracked files. Use paths relative to the repository, placeholders such as `<absolute-path-to-checkout>`, or the untracked local pointers.
- Before every commit, screen the staged diff (`git diff --cached`) for personal paths, e-mail addresses and knowledge base names. In the maintainer's runs the exact pattern is in the local pointers or in the prompt, and every match is explained in the report.

## Project-specific rules

### Product

- The server is deterministic: no LLM calls, embeddings, RAG or vector search, crawling, databases, persistence, telemetry or network access. Changing this is a design decision of the maintainer, never part of a run.
- Outputs are advisory and need human review: tools never write files or perform hidden or destructive actions.
- Keep core logic in `src/core` and MCP registration (tools, resources, prompts) in `src/mcp`.
- Add tests for every new heuristic.

### Diátaxis content and licensing

- Before editing core logic, read `references/diataxis/sources.md` and `references/diataxis/diataxis-operational-summary.md`.
- Keep Diátaxis-derived material short, operational, attributed and compatible with CC-BY-SA 4.0, the upstream license. Do not copy long verbatim upstream content into source files.
- Licensing is invariant: code, build configuration, package metadata and tests under Apache-2.0; documentation, examples, prompts, checklists, rubrics and workflow text under CC-BY-SA 4.0, with attribution to Diátaxis and an explicit statement that this project is not affiliated with or endorsed by the Diátaxis project (`LICENSING.md`, `NOTICE.md`).

### Tests and checks

- Development cycle: `npm test` (the vitest suite) and `npm run build`. CI runs `npm ci`, `npm run build` and `npm test`.
- Full check: `scripts/full-check.sh`, from the root of a clean checkout with dependencies installed (`npm ci`); run it directly, never through npm. Every time, in this order: the build (`npm run build`: clean, `tsc`, `verify:bin`); the typecheck of `src/`, `test/` and `vitest.config.ts` (`tsc -p tsconfig.test.json`, no emit); the whole vitest suite with `.only` refused and a JUnit report read by `scripts/full-check-junit.mjs` (red with no executed test, with failures or errors, or with an unreadable report); `npm pack --dry-run`, checked by `scripts/full-check-pack.mjs` (only what the `files` list of `package.json` names, never governance files, `temp/`, tests, references or scripts). It stops before any step when the environment carries `VITEST_*` variables, a non-empty `NODE_OPTIONS` or `NODE_PATH`, `npm_config_*` variables or git variables that point away from the checkout, or when the tree is not clean. No network, no installation, no lint; evidence goes to `temp/full-check/`, ignored by git. The verdict is the last line the script prints, `FULL_CHECK_PASS <commit>` or `FULL_CHECK_FAIL <reasons>`: read it there, not from the exit code alone.
- The full check runs on the commit handed to the diff review and again before the merge, with a clean tree; a selected run never stands for it in a report. The author saves its output and reports the file's path and SHA256:

  ```bash
  mkdir -p temp/<run>/checks
  f=temp/<run>/checks/full-check-$(git rev-parse --short HEAD).txt
  { git rev-parse HEAD; git status --short; scripts/full-check.sh; echo "exit $?"; } > "$f" 2>&1
  sha256sum "$f"
  ```

  One reviewer per review round, named by the supervision, reruns it on the same commit and reports the result next to the author's; a second reviewer, when there is one, reads the saved output, runs only the tests their findings need and never calls green a check they did not run. A different hash, a tracked file in `git status --short`, or a missing or incomplete output reopens the gate; a fix round repeats this on the new commit. Started with an inherited `VITEST_*` variable or a non-empty `NODE_OPTIONS`, the full check must stop, never pass.

### Language and run documents

- Code, comments, commit messages, branch names, release notes and all repository documentation in **English**. Declared exceptions: the mandatory gate formulas `AUTORIZZATO A IMPLEMENTARE.` and `Questa NON è autorizzazione a implementare.`, and the plan section title `Conformità allo statuto`.
- Run plans, prompts, reviews, arbitrations, `stato.md`, handovers and raw evidence live in `temp/<run>/`, ignored by git, and are written in **Italian**, the maintainer's language; quotations from the repository, identifiers, paths and commands stay verbatim.

## Project waivers

- Runner of the CI job, `runs-on: ubuntu-latest` in `.github/workflows/ci.yml`. Rule: "Dependencies and versions", never `latest`. Reason: the runner is pinned together with the update of the CI actions and of the Node.js version, so that the workflow changes and is verified once. Alternative: until then the job pins the major version of Node.js and of the actions and installs from the lockfile. Maintainer's decision of 2026-12-26; temporary, removed by the dedicated CI and Node.js upgrade run.

## Final report

1. branch and commits;
2. files changed and inspected;
3. commands and tests executed, with results;
4. deviations from the approved plan;
5. risks, decisions needed, follow-ups;
6. suggested commit message if no commit was made.

Planning and audit reports also confirm that nothing was implemented.
