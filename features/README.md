# Features

Each `F-NN-*.md` file is one feature: goal, rules, starting values, out of scope, acceptance criteria and playtest questions. `design/vision.md` is the source of truth; the workflow is described in `CLAUDE.md`.

- The table order is the build order. Check **Depends on** before starting.
- **Status** and **Waiting on** are kept by the main session. Values: `planned` (no feature file yet), `design`, `architecture`, `implementation`, `qa rN`, `playtest`, `done`.

## Index

| ID | Title | Lane | Depends on | Status | Waiting on |
| --- | --- | --- | --- | --- | --- |
| [F-01](F-01-movement.md) | Movement: slow turret, inertia, weaker rear armour | foundation | | playtest | user: play it, confirm the architecture and the revised R7; minor: QA-01-r3-2 |
| [F-02](F-02-local-coop.md) | Local co-op: up to three players on one screen | normal | F-01 | implementation | step 2 of 3; user: confirm the architecture and the assumptions in the feature file |
| F-03 | Barrier: hull-fixed shield that builds up heat | normal | F-01, F-02 | planned | |
| F-04 | Armour per side: own hull points for front, side and rear | foundation | F-01 | planned | |

F-01 is in the foundation lane because it brings the first game rules that run without Phaser, which network co-op will need later.

F-04 comes last for now: it keeps the agreed order and can use what playing F-01 to F-03 shows about facing. Each side gets its own hull points (decided on 27 Dec 2026). That changes the state kept between rooms, hence the foundation lane, and the interface, which has to show the points of every side for up to three players. Still open for its feature file: whether left and right are separate, and whether the doubled damage in the rear (F-01 R11) stays once the rear has its own points.

## Backlog

Known issues that no feature covers yet. IDs refer to [the code review](../design/reviews/code-review.md).

- **C6**, what F-01 R8 leaves open: enemies still drive through each other, and no tank can push another one out of the way.
- **Enemies stuck at walls**: enemies do not collide with walls. With two players, one that slides along a tank can end up about 20 px inside a wall and stay there, probably because it finds no route from there (measured in F-01, step 2). With one player it did not happen in 78 attempts. Has to be solved in F-02.
- **Locked in by enemies** (QA-01-r3-1): an enemy that touches a tank but has one edge at a wall takes the player for hidden and keeps pushing instead of backing off. Two of them can hold a tank that cannot fire until it is destroyed. Belongs to F-02.
- **Body of the tanks**: every tank and enemy has a body of 64 x 64 px that does not turn (`src/entities/PhysicalEntity.ts`), but the image of the Claymore is only 44 x 40 px. Tanks stop 10 to 12 px before a wall, get caught on corners that they do not touch (exactly head-on also with the revised F-01 R7), and are hit by shots that visibly miss. Suggestion: a circle of about 48 px in diameter for all. This changes balance: dodging gets easier, and the contact distance (F-01 R8) has to be checked with it. Best after the first playtest of F-01 and before F-03, because the barrier has to fit the body.
- **C28**: with several players, nobody can change their tank any more once player 1 has chosen. Belongs to F-02.
- **Gamepad**: `src/input/GamePadInput.ts` only returns zeros. Belongs to F-02.
- **Short clicks**: a mouse button that is pressed and released between two frames fires nothing (older than F-02).
- **Ammunition**: tanks keep their ammunition between rooms, so the Bumblebee has 36 missiles for the whole campaign and no second weapon. Stays that way until there are supply stops, see "Ideas for later".
- **Room 6 to room 1** is one-way: room 1 has no exit to room 6. The user has to say whether that is meant as a shortcut.
- C17 to C27, C29 to C34 and C36 to C39, lower severity.

## Ideas for later

- **Supply stops**: places where tanks can rearm.
- **Recovery of destroyed tanks**: the user has ideas and will share them. Until then, dead is dead.
- **Defense mode**: so far a quick test, but worth following up. It needs rules (what is defended, waves with an end, C15). The bars already stay on the screen when the camera moves.

## Decision log

Newest first. One entry per decision by the user, with the features it affects.

- **27 Dec 2026, one screen**: all local players share one screen. (F-02)
- **27 Dec 2026, dead is dead**: destroyed tanks do not come back for now. The user has ideas for recovery and will share them later. (F-02)
- **27 Dec 2026, exits and team size**: the room changes only when all players are in the exit. Up to three players should be possible. (F-02)
- **27 Dec 2026, barrier and shots**: the team can shoot out from behind the barrier, everything from the front is stopped. (F-03)
- **27 Dec 2026, barrier and heat**: heat is the limit, "good for now". Holding the barrier up costs heat, every blocked shot adds more, and it collapses when the tank overheats. It is up for as long as a button is held, which is new: today abilities can only be triggered. (F-03)
- **27 Dec 2026, separate armour per side**: every side gets its own hull points, not one pool with multipliers. The interface needs an update for this. (F-04)
- **27 Dec 2026, rearming**: supply stops will be added later. (no feature yet)
- **27 Dec 2026, armour per side**: the hull will later get different strengths for front, side and rear. F-01 already tells the three apart. (F-04, F-01)
- **27 Dec 2026, friendly fire in the rear**: teammates' hits in the rear count double too, because friendly fire should be deadly. The factor of a third stays as a placeholder until two players can test it. (F-01, F-02)
- **27 Dec 2026, hull turn rates**: hulls turn about half as fast as before, so that facing is a commitment. (F-01)
- **27 Dec 2026, Bulwark**: a sturdy, slowly turning test enemy replaces one light fighter in room 1. (F-01)
- **27 Dec 2026, defense mode**: it was only a quick test and is an idea for later. (no feature yet)
- **27 Dec 2026, build order**: movement comes first, then the second local player, then the barrier. (F-01 to F-03)
- **26 Dec 2026, friendly fire**: players can hit each other.
- **26 Dec 2026, changing rooms**: tanks keep the exact state they are in, including ammunition and destroyed equipment.
