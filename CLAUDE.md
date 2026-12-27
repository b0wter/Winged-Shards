# Winged Shards

An exploration of Phaser, not a finished game: a tactical top-down co-op shooter with tanks or mechs, where movement is an important decision. `design/vision.md` says what it is meant to become.

Keep answers to the user concise unless the user asks for detail or an explanation. Present open decisions as a numbered list with a suggestion each; the user answers by number.

## Where things live

| Folder | Contents | Written by |
| --- | --- | --- |
| `design/vision.md` | The vision: the source of truth for every design | user (`game-designer` records the user's decisions) |
| `design/reviews/` | Reviews from December 2026: a snapshot, cited by finding ID (A1, C6, ...) | main session, only the "Fixed since this review" list |
| `features/` | One file per feature (`F-NN-*.md`) plus `README.md`: index, backlog and decision log | `game-designer` (the Status and Waiting on columns and the backlog: main session) |
| `architect/` | Designs and ADRs, plus `INDEX.md` | `game-architect` |
| `src/`, `tests/`, `public/maps/` | Code, checks and maps | `game-engine-developer` |
| `qa/` | QA reports per feature and round, plus `INDEX.md` | `game-qa-engineer` |
| `docs/` | The published build (GitHub Pages) | `npm run build`, only when publishing |

## Delivery workflow

The main session orchestrates: it picks the lane, starts each agent with the right files, routes findings, reviews diffs, commits, and keeps the Status and Waiting on columns in `features/README.md` current. It does not write feature files, architecture, code or QA reports itself. Features go one at a time, in the build order of `features/README.md`.

### Pick a lane by risk

| Lane | Use for | Steps |
| --- | --- | --- |
| **Small** | Tuning values, wording, bug fixes with an obvious fix, minor QA follow-ups | The developer makes the change, adds a one-line note to the affected feature file or ADR if a recorded value or decision changes, and runs `npm run check` and the browser tests it affects. The main session reviews the diff and commits. No architect, no QA round. |
| **Normal** | A new feature | 1. `game-designer` writes the feature file; the user answers its open questions. 2. `game-architect` writes a short design (one to two pages). 3. `game-engine-developer` builds it. 4. One `game-qa-engineer` pass. 5. The user plays it. |
| **Foundation** | What later features build on or what is hard to undo: the engine-free game rules, state across rooms, network co-op, engine upgrades | The normal lane, plus: the user agrees to the architecture before code is written, the work is split into steps that each leave the game playable, and QA at effort high compares the game before and after. |

When unsure, take the lower lane and move up if the work turns out riskier.

### Roles

1. **Design** - `game-designer` turns an idea into a feature file: the decision it gives the player, numbered rules, starting values, what is out of scope, acceptance criteria and playtest questions. All values in the game are placeholders until they have been playtested: agents choose sensible ones and do not ask the user about single numbers.
2. **Architecture** - `game-architect` writes decisions and constraints to `architect/`: module boundaries, interfaces, who owns state, what runs every frame, trade-offs. It does **not** write test names, helper signatures or step-by-step work orders. Effort: high for a feature's first design, medium for revisions. Skip this step if the feature raises no structural question.
3. **Implementation** - `game-engine-developer` builds it. The feature file sets the rules and values, the architecture sets the decisions; on details the developer decides and lists every deviation and open choice in the report instead of stopping. It stops only when a rule or decision is wrong or missing and the choice matters. Rules that work without Phaser get a check in `tests/`.
4. **QA** - `game-qa-engineer` checks the acceptance criteria, runs `npm run check` and `npm run test:browser`, tests the running game, and writes a report to `qa/` with a row in `qa/INDEX.md`. Effort medium, high in the foundation lane. A follow-up round reviews only the diff and the routed findings.
5. **Playtest** - the user plays the feature, guided by its playtest questions. QA can show that a rule works, only playing shows that it feels right. Changes to values go through the small lane; if the idea itself does not work, the feature goes back to `game-designer`.
6. **Interface review (on request)** - `senior-ui-designer` (global agent) reviews the HUD and menus and writes a proposal to `architect/UI-<topic>.md`. Point it at `src/interface/`, `src/scenes/TankSelectionScene.ts` and screenshots; it is a Phaser canvas, not HTML and CSS.

### Decision

- **Ready** means no Blocker or Major finding is open. Minor findings stay listed in the QA report and the Waiting on column, and are fixed in the small lane, the next time the feature is touched or in a batch.
- Otherwise route each Blocker or Major finding to its **Route** and run a follow-up QA round.
- **Done** means QA says ready and the user has played it and is happy with it.

Escalate to the user instead of looping when a finding needs a design decision (vision and feature file are silent or contradict each other), or when the same finding survives two fix rounds.

### Documents: one home per fact

- **Vision:** what the game is meant to become. **Feature file:** rules, scope and acceptance criteria. **Architecture doc:** only the decisions that the code and checks do not make obvious. **ADR:** only for a decision someone might later question.
- Current values live in `src/entities/templates/`. The feature file states the starting values and why; after tuning, the code is right.
- Do not copy a fact into a second document; link to it.
- The user's design decisions go in the decision log of `features/README.md`; those that change the direction of the game also go in the vision. `architect/INDEX.md` lists documents and open technical questions.
- Live documents hold the current state only. Superseded text goes in `architect/history/<doc-name>.md`, which agents do not read unless they need the history.

## Naming

- Features: `features/F-NN-<slug>.md`. Rules are numbered R1, R2, ... inside the file and never renumbered; cite them as `F-01 R3`.
- Architecture: `architect/F-NN-<slug>.md` for a feature's design, `architect/ADR-NNN-<slug>.md` for decisions.
- QA: `qa/F-NN-<slug>-rN.md`, where N is the review round (r1, r2, ...). Findings: `QA-NN-rN-<n>`.

## Checks, commits and publishing

- `npm run check` runs the type check, lint, the rule checks and a trial build outside the project. It must pass before every commit.
- `npm run test:browser` plays the game in Firefox and Chromium (about three minutes). It must pass before a commit that changes the behaviour of the game. A feature that the player can see or control adds or updates a test in `tests/browser/`.
- Firefox on Linux is the main platform. Check rendering and input there first.
- The main session keeps the development server on port 8000 for the user. Agents use it, but never stop it. The computer is old (16 GB): do not run more than a few browsers at once.
- The main session commits to `master` when a step is finished: design documents, then code with its checks, then the QA report. Never commit files of the user that are unrelated to the feature.
- Push and publish only when the user asks. Publishing: `npm run build`, play the build once in Firefox, commit `docs/`, push.
