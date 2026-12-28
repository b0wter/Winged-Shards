# Features

Each `F-NN-*.md` file is one feature: goal, rules, starting values, out of scope, acceptance criteria and playtest questions. `design/vision.md` is the source of truth; the workflow is described in `CLAUDE.md`.

- The table order is the build order. Check **Depends on** before starting.
- **Status** and **Waiting on** are kept by the main session. Values: `planned` (no feature file yet), `design`, `architecture`, `implementation`, `qa rN`, `playtest`, `done`.

## Index

| ID | Title | Lane | Depends on | Status | Waiting on |
| --- | --- | --- | --- | --- | --- |
| [F-01](F-01-movement.md) | Movement: slow turret, inertia, weaker rear armour | foundation | | playtest | user: play it with the new hit areas (R16), the smaller body (R17) and the glow of the shield |
| [F-02](F-02-local-coop.md) | Local co-op: up to three players on one screen | normal | F-01 | playtest | user: play it, best with a gamepad (stick along the hull, or bumpers for forwards and reverse?), confirm the smaller assumptions in the feature file |
| [F-03](F-03-barrier.md) | Barrier: hull-fixed shield that builds up heat | normal | F-01, F-02 | playtest | user: play it, confirm the smaller assumptions in the feature file |
| [F-04](F-04-armour-per-side.md) | Armour per side: own hull points for front, left, right and rear | foundation | F-01, F-02 | playtest | user: is the sine rule (R12) too strong? Merged into `master` |
| [F-05](F-05-touch-controls.md) | Touch controls for testing on a phone | normal | F-02 | done | |
| [F-06](F-06-enemies-aim-ahead.md) | Light fighters aim ahead of a moving target | normal | F-01, F-04 | playtest | user: play it. Merged into `master` |
| [F-07](F-07-rocket-and-swarm.md) | Rocket and swarm: two weapons with an engine | normal | [ADR-003](../architect/ADR-003-projectile-flight.md), F-03, F-04 | playtest | user: play swarm and Lance (merged into `master`). Do hits on teammates annoy, is the Lance too sluggish, is a Bulwark from far away too easy (QA-07-r1-6), are the aiming marks too short for the cannon (QA-07-r1-5)? |
| [F-08](F-08-recoil.md) | Recoil: the turret jumps, the tank is pushed | normal | F-01, F-04, F-07 | playtest | user: play it (merged into `master`). Is the rocking of the Claymore easy to see? May recoil push a tank through a door (QA-08-r1-2)? |
| [F-09](F-09-charge-laser.md) | Charge laser: hold, drive, let go | normal | [ADR-003](../architect/ADR-003-projectile-flight.md), F-01, F-04 | playtest | user: play it (merged into `master`). Is the weak shot of a hot Hornet all right? Developer: the small findings of QA (branch `f-09-input`) |

F-01 is in the foundation lane because it brings the first game rules that run without Phaser, which network co-op will need later.

F-04 comes last for now: it keeps the agreed order and can use what playing F-01 to F-03 shows about facing. Each side gets its own hull points (decided on 27 Dec 2026). That changes the state kept between rooms, hence the foundation lane, and the interface, which has to show the points of every side for up to three players.

## Backlog

Known issues that no feature covers yet. IDs refer to [the code review](../design/reviews/code-review.md).

- **C6**, what F-01 R8 leaves open: enemies still drive through each other, and no tank can push another one out of the way.
- **Shots at walls**: the box of a shot does not turn with it either, so a bolt that flies downwards is stopped by a wall up to 11 px beside it. Seen in the code, not yet in the game.
- **Short clicks**: a mouse button that is pressed and released between two frames fires nothing (older than F-02).
- **Ammunition**: tanks keep their ammunition between rooms, so the Bumblebee has 36 missiles for the whole campaign and no second weapon. After that, only its barrier (F-03) is left. Stays that way until there are supply stops, see "Ideas for later".
- **Room 6 to room 1** is one-way: room 1 has no exit to room 6. The user leaves it like that for now (27 Dec 2026).
- **Gaps in the walkable areas of rooms 1 to 5**: some corners there have no walkable area, so enemies find no route to 0.3 to 1.7 % of the places a tank can reach (0.2 to 1.6 % with the old body). Rooms 6 and 7 have no gaps. An enemy that sees a tank there stands still and keeps firing, one that loses sight of it gives up. So such a corner is a safe place to hide. The doorway in room 1 at x 1568 to 1664 is probably part of this. Suggestion: extend the walkable areas in the maps up to 32 px from the walls, small lane. The check can then use the walkable area itself, at most 16 px outside. (F-01 R17)
- C17, C18, C20, C21, C23 to C25, C27, C32 to C34 and C36 to C39, lower severity.

## Ideas for later

- **Supply stops**: places where tanks can rearm.
- **Shields per side**: shields with directions, like the hull in F-04. Wanted by the user, no date. In the bars, the box around the tank is then split into front, sides and rear.
- **Smoke from a broken side**: a thin trail of dark smoke from every broken side, on every tank, so that a team can aim at the same side. Agreed by the user, waits for more sturdy enemies than the Bulwark.
- **An enemy with a turret** that shows a corner on purpose, so that players have to go round it. Suggested by the designer, because flat hits (F-04 R12) only help the players so far: enemies always turn their front to their target.
- **Enemies that react to a barrier**: go around it, or wait until it collapses. Probably the next step after F-03, because a team could simply camp behind the barrier at the entrance.
- **Recovery of destroyed tanks**: the user has ideas and will share them. Until then, dead is dead.
- **A weapon that does not fire because of heat** should show it in the bars. So far it looks ready, for example the swarm above about 80 heat while the barrier is up (QA-07-r1-2), and a charge laser from 96 heat on (F-09).
- **Defense mode**: so far a quick test, but worth following up. It needs rules (what is defended, waves with an end, C15). The bars already stay on the screen when the camera moves.

## Decision log

Newest first. One entry per decision by the user, with the features it affects.

- **28 Dec 2026, shots to the side**: they only show, the tank rocks visibly. It does not skid and nothing else changes, because that might be too much to handle. "For now", so it can come back after playing. (F-08)
- **28 Dec 2026, the Lance**: agreed as designed. A fragile tank for long range, with two rocket launchers on its hull and a heavy cannon with two shells in its turret, which gets the random horizontal recoil. (F-07, F-08)
- **27 Dec 2026, Multi Laser stays**: the user likes it, so the Wasp keeps it. The charge laser replaces the Laser Shotgun of the Hornet instead, because there is hardly a use for a spread shot. The swarm replaces the single homing missiles of the Bumblebee, as planned. Replaces a part of "new weapons" below. (F-07, F-09)
- **27 Dec 2026, autocannons stay**: the user likes them, with their long salvo and their spread. So the rocket comes on a new tank and the Broadsword keeps its weapons. Autocannons get no horizontal recoil, because they already have their spread. Replaces a part of "new weapons" below. (F-07, F-08)
- **27 Dec 2026, shots to the side**: big guns should make the tank a little unstable, also when they fire sideways, and it may be funny. How is still open. (F-08)
- **27 Dec 2026, new weapons**: agreed as designed. They replace the old weapons of their tanks: rocket (Broadsword), swarm (Bumblebee), charge laser (Wasp). Recoil may cost hits, so that distance matters. Order: rocket, swarm, recoil, charge laser. (F-07, F-08, F-09)
- **27 Dec 2026, recoil**: two kinds. Horizontal recoil is random and turns the turret, weapons mounted on the hull are not affected by it. Vertical recoil pushes the tank along its hull. (no feature yet)
- **27 Dec 2026, weapons and projectiles**: a weapon only launches a projectile, and how it flies belongs to the projectile itself (speed, engine, steering). This has to be a proper abstraction and no special case for one weapon. The design in [ADR-003](../architect/ADR-003-projectile-flight.md) is accepted, it may grow later. It comes before the planned new weapons: a swarm of missiles, a rocket that ignites later, a weapon that charges, and recoil. (no feature yet)
- **27 Dec 2026, bars after playing**: the diamonds can be read, but the shield has to be bigger in the turning drawing. (F-04)
- **27 Dec 2026, numbers as a diamond**: the points in the bars stand in the shape of a diamond, because that is easier to read. Changed after a first look: the armour is the inner diamond, the shield the outer one around it (before: armour and shield next to each other in every place). A shield without zones shows its one value in all four places. (F-04)
- **27 Dec 2026, flat hits spark**: a hit that does little damage because of its angle gets a small spark along the edge. (F-04)
- **27 Dec 2026, broken sides smoke**: a broken side shows at the tank itself, for example as a thin trail of smoke. Later, once there are more sturdy enemies than the Bulwark. (no feature yet)
- **27 Dec 2026, enemies that aim ahead**: agreed as designed. Driving straight on does not protect any more against light fighters, only a change of direction does. The game should then be as hard as something between now and the time before armour per side. (F-06)
- **27 Dec 2026, strokes around the tanks**: the four strokes that show the sides of every tank are for debugging only. "They are great for testing but not to be shipped later on." Replaces the frame as part of the game. (F-04)
- **27 Dec 2026, shield in the bars**: in the same style as the armour, in two versions. A simple shield protects the whole tank and is a closed box around the drawing. An advanced shield with zones is broken up into front, sides and rear (built together with shields per side). (F-04)
- **27 Dec 2026, no phones**: the game does not have to work on phones. The touch controls are only there for some rudimentary testing on the go, so no feature takes phones into account. (F-05)
- **27 Dec 2026, armour in the bars**: a simple drawing of the tank that turns with the tank on the field, split into four parts like an X, numbers below it. Every part is filled against its own maximum, so that one sees how much is missing and what a repair would bring. The filling disappears from the outside first. Replaces the plan with four boxes. (F-04)
- **27 Dec 2026, flat hits do less damage**: "just to try it", the damage of a hit is multiplied by the sine of the angle between shot and edge: 100 % at a right angle, 0 % if it flew along the edge. No chance involved. Replaces "glancing hits" below, and becomes part of F-04 as a step of its own after the points per side. (F-04)
- **27 Dec 2026, driving by touch**: the user has tried the touch controls on a phone. Shooting is fine, driving along the hull is not understandable ("spinning in circles all the time"). Now the stick points to where the tank should go on the screen (confirmed after another try: "much better now"). (F-05 R3)
- **27 Dec 2026, phone**: the user is mostly on a phone and needs touch controls for testing, without extensive changes. (F-05)
- **27 Dec 2026, side of a hit**: the side that is actually hit takes the damage, so the edge of the hit area that a shot enters decides, not its direction. (F-04 R1, F-01 R10)
- **27 Dec 2026, glancing hits, more precise**: hits at a flat angle might bounce off without damage or do less, because sloped armour is more effective. Still not part of F-04. (no feature yet)
- **27 Dec 2026, armour per side**: build it as planned, before enemies that aim ahead: a plan of the tank with four numbers in the bars, four strokes around every tank (since then only for debugging, see above), a broken side only exposes the structure. (F-04)
- **27 Dec 2026, driving**: sliding along walls and the 44 px body stay, the user will test them later. (F-01 R7, R17)
- **27 Dec 2026, hit areas**: they stay rectangles for now, no pixel perfect hits. (F-01 R16)
- **27 Dec 2026, barrier**: fixed to the hull, 60 % speed and ignored by enemies, kept for testing. (F-03)
- **27 Dec 2026, gamepad**: the stick steers along the hull for now. The user has to test it and might want the bumper buttons for forwards and reverse. (F-02)
- **27 Dec 2026, number of enemies**: the same for one, two and three players. (F-02)
- **27 Dec 2026, architecture**: agreed for movement, co-op and armour per side. (F-01, F-02, F-04)
- **27 Dec 2026, structure**: the structure has no directions, a tank has one pool for all sides. (F-04)
- **27 Dec 2026, shields per side**: shields will get directions as well, "eventually". Not part of F-04. (F-04, no feature yet)
- **27 Dec 2026, glancing hits**: later, the angle at which a shot meets the hull will count, for a chance of glancing hits. Not part of F-04. (F-01 R10 and R16, no feature yet)
- **27 Dec 2026, shield**: the shield has the same collision as the hull. The circle was only the simplest way to build it and was never meant to stay. Instead, the tank glows slightly while its shield is online. (F-01 R16, F-04)
- **27 Dec 2026, hit area is a rectangle**: instead of a circle, every tank and enemy gets a rectangle that turns with the hull and is never larger than the picture. Pixel perfect would be the ideal, but is probably too expensive for now (measured later: affordable, not decided). Replaces the round hit area. (F-01 R16, F-02, F-03)
- **27 Dec 2026, body for driving**: square collision shapes that fit the tanks, no circles. Assumed by the designer: one square of 44 px for all that does not turn, and a contact distance of 48 px. (F-01 R17, R8)
- **27 Dec 2026, points per side**: front, left, right and rear each have their own points, set per tank. The front keeps the points of today, so a tank has more in total. (F-04)
- **27 Dec 2026, same damage from all sides**: no doubled damage any more, neither for hull nor structure. Different points per side take its place. Replaces "friendly fire in the rear" below. Built with step 1 of F-04. (F-04, F-01 R11 and R12)
- **27 Dec 2026, barrier**: the Bumblebee carries it and can fire meanwhile, "yes for now". (F-03)
- **27 Dec 2026, room 6 to room 1**: stays without a way back for now.
- **27 Dec 2026, hit area**: shots that visibly miss must not hit: "I'd rather have a few hits not register than too many". Every tank and enemy gets a round hit area no larger than its picture, separate from the body for driving. The radii are placeholders. (F-01 R16, F-02 to F-04)
- **27 Dec 2026, hits in our own code**: the game decides itself what a shot hits, along its whole way, instead of Phaser. (F-03 assumption 9)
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
