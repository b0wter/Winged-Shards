# Features

Each `F-NN-*.md` file is one feature: goal, rules, starting values, out of scope, acceptance criteria and playtest questions. `design/vision.md` is the source of truth; the workflow is described in `CLAUDE.md`.

- The table order is the build order. Check **Depends on** before starting.
- **Status** and **Waiting on** are kept by the main session. Values: `planned` (no feature file yet), `design`, `architecture`, `implementation`, `qa rN`, `playtest`, `done`.

## Index

| ID | Title | Lane | Depends on | Status | Waiting on |
| --- | --- | --- | --- | --- | --- |
| [F-01](F-01-movement.md) | Movement: slow turret, inertia, weaker rear armour | foundation | | design | answers of 27 Dec 2026 to be worked in |
| F-02 | Second local player | normal | F-01 | planned | |
| F-03 | Barrier: hull-fixed shield that builds up heat | normal | F-01, F-02 | planned | |

F-01 is in the foundation lane because it brings the first game rules that run without Phaser, which network co-op will need later.

## Backlog

Known issues that no feature covers yet. IDs refer to [the code review](../design/reviews/code-review.md).

- **C6**: tanks drive through each other. Needs a rule for who gives way.
- **C10**: homing missiles can pick a target behind a wall.
- **C14**: a burst keeps firing after its tank is destroyed.
- **C16**: the exits of campaign room 6 look swapped. Room 5 leads into it from the left, but the left exit goes to room 1 and the right one back to room 5.
- **C28**: with several players, nobody can change their tank any more once player 1 has chosen. Belongs to F-02.
- **Gamepad**: `src/input/GamePadInput.ts` only returns zeros. Belongs to F-02.
- **Ammunition**: tanks keep their ammunition between rooms, so the Bumblebee has 36 missiles for the whole campaign and no second weapon. Needs a way to rearm, or another loadout.
- C17 to C27, C29 to C34 and C36 to C39, lower severity.

## Ideas for later

- **Defense mode**: so far a quick test, but worth following up. It needs rules (what is defended, waves with an end, C15) and bars that stay on the screen when the camera moves (A4).

## Decision log

Newest first. One entry per decision by the user, with the features it affects.

- **27 Dec 2026, build order**: movement comes first, then the second local player, then the barrier. (F-01 to F-03)
- **26 Dec 2026, friendly fire**: players can hit each other.
- **26 Dec 2026, changing rooms**: tanks keep the exact state they are in, including ammunition and destroyed equipment.
