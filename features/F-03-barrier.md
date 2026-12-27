# F-03 Barrier: hull-fixed shield that builds up heat

- **Lane:** normal
- **Depends on:** F-01, F-02
- **Status of the design:** draft. Buildable as it is, on the assumptions at the end of this file, which the user has not confirmed yet

## Goal

One tank can hold up a barrier that stops every shot from the front, while the team shoots out from behind it. The carrier decides **where to face, when to raise it and when to let go before it collapses**. The others decide **whether to stay in its cover or to use the attention it draws**. It is the first strong ability of the vision and the first real role: a tank with little firepower that makes the others stronger.

## What exists

| Today | Source |
| --- | --- |
| Heat is only a budget: equipment that costs more than what is left does not fire. Heat stops at the maximum, and nothing else happens there | `src/entities/Player.ts:108-127` |
| Heat falls all the time, by the cooling of the tank and its heat exchangers | `src/entities/Tank.ts:153-159` |
| Abilities have a slot, heat per use, an icon and a place in the bars, but no effect. They can only be triggered, not held | `src/entities/AbilityEquipment.ts`, `src/entities/templates/Abilities.ts` |
| Trigger groups report what is held, without the groups that are silent after a room change (F-02 R20) | `src/entities/Player.ts:129-137` |
| The Bumblebee ("Support") has one weapon, which makes no heat, and two heat exchangers that cool nothing. Trigger group 1 is free | `src/entities/templates/PrefitTanks.ts:86-98` |
| A shot damages only the tank it touches. The explosion of a missile is only a picture, so there is no damage with a radius | `src/entities/Projectile.ts:105-117`, `src/entities/Missile.ts:121-127` |
| Enemies only have the light laser (20 energy, one bolt every 0.67 s) and aim at the centre of their target | `src/entities/templates/Enemies.ts`, `src/entities/Enemy.ts:136-146` |

## Rules

### Who carries it

- **R1** The Bumblebee carries the barrier generator, in place of one of its two shield generators. It is trigger group 1: right mouse button, or LT on a gamepad. No other tank has one.

### Raising, holding, collapsing

- **R2** The barrier is up for as long as the trigger is held. It appears in the frame of the press and disappears in the frame of the release. It can be raised if the generator is not destroyed, the barrier is not collapsed (R5) and more heat is free than raising costs. If a press comes too early, nothing happens, and holding on does not raise it later: that takes a new press.
- **R3** It also goes down when the tank has no input device any more (F-02 R11), when the room changes (F-02 R20), and when the generator or the tank is destroyed. After that, too, it takes a new press.
- **R4** Heat goes into the same budget as that of the weapons, and the tank keeps cooling meanwhile:
  - raising costs 15 heat, once;
  - holding costs 25 heat per second;
  - every stopped shot costs 0.3 heat per point of its damage. All four damage types are added up, without multipliers. For shots of teammates, the damage counts after the friendly fire factor (0.33).
- **R5** When the heat reaches the maximum while the barrier is up, for whatever reason, it **collapses**. The shot that caused it is still stopped. It can be raised again when the heat has fallen to half of the maximum. Letting go before that has no such penalty, and a barrier that is down does not collapse: then only the free heat counts (R2). A collapse does nothing else to the tank, and it stays when the room changes.

### What it stops

- **R6** The barrier is a straight line, 160 px long, across the direction of the hull. Its middle is 60 px in front of the centre of the tank. It moves and turns with the hull, not with the turret. All measures start at the centre of the tank, so they do not depend on the size of its body.
- **R7** It stops every shot whose centre crosses the line from the front to the back, no matter who fired it, also missiles and shots that pierce. The front is the side away from the carrier. A stopped shot disappears and damages nobody. What counts is the movement as seen from the barrier: it also stops a shot that it is driven or turned into.
- **R8** Every other shot flies on:
  - shots from the back to the front, from the carrier and from everybody else. They cost no heat;
  - shots past the ends of the line. They can still hit whoever is behind it;
  - shots that are already behind the line when it is raised, and shots that start behind it or exactly on it.
- **R9** What comes first on the way of the shot counts: a tank in front of the line is hit, a tank behind it is protected. A shot never does both, and the result does not depend on the length of a step (30, 60 or 144 steps per second). So a shot hits every tank that its path touches, also between two steps. The body counts, not the centre: a tank whose centre is less than about 44 px behind the line (58 px diagonally) reaches through it and is hit. Whoever is level with the carrier or further back is always completely behind the line.
  One exception, for firing next to a teammate: in the first 64 px of its flight, a shot does not hit a tank whose centre is level with the point where it was fired or further back, seen in the direction of flight. So firing away from somebody never hurts them, also in contact. Whoever is further forward is hit as before.
- **R10** Only shots are stopped. Tanks of both sides drive through, nobody's view is blocked, and walls do not shorten the line. Whoever is in contact with the carrier in front (56 px, F-01 R8) has its centre behind the line, so its shots are not stopped. Getting too close costs the protection.

### The carrier and the others

- **R11** While the barrier is up, the top speed (forwards and in reverse) and the hull rate of the carrier are 60 % of the normal values. Acceleration, braking and turret rate stay. A tank that is faster at that moment slows down at its braking rate. The lower top speed counts everywhere, also at walls (F-01 R7).
- **R12** Turret, weapon and shield of the carrier work as always. It can fire out like everybody else.
- **R13** Enemies do not react to the barrier: they choose their target as before (F-02 R15) and keep firing at it. No enemy carries one.
- **R14** With one player the same rules apply. The five other tanks, the enemies and the rooms stay as they are after F-02, except for what R9 changes for every tank and enemy:
  - a shot that only cuts a corner of a tank (10 px of its way at most) can miss today, depending on the step, and always hits from now on;
  - a shot that reaches two tanks in the same step hits the one that comes first, not the one that comes first in a list;
  - a shot fired away from a tank in contact never hits it (QA-03-r1-1). Today that happens now and then, because the bodies are squares and the muzzle can already be inside.

## Starting values

All values are hypotheses.

| Value | Today | Start | Reason |
| --- | --- | --- | --- |
| Bumblebee, shield generators | 2 (200 points) | 1 (100 points) | gives up protection from all sides for protection in front |
| Bumblebee, maximum heat / cooling | 120 / 18 per s | the same | today nothing uses them |
| Raising | | 15 heat | makes holding cheaper than tapping for every single bolt, so it is about position, not reflexes |
| Holding | | 25 heat per s | net 7 per s after cooling |
| Stopped shot | | 0.3 heat per point of damage | 6 per laser bolt |
| Ready again after a collapse | | at half the maximum, 60 heat | 3.3 s of cooling |
| Length / distance from the centre | | 160 px / 60 px | see below |
| Speed and hull rate while up | 70 px/s, 120 degrees/s | 42 px/s (reverse 25), 72 degrees/s | facing becomes a commitment, close to the Claymore's 60 degrees/s |

**How long it lasts** from 0 heat = (120 - 15) / (25 - 18 + 9 per shooter). One light laser fires 20 damage every 0.67 s, which makes 9 heat per s:

| Shooters | 0 | 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- | --- |
| Until it collapses, s | 15 | 6.6 | 4.2 | 3.1 | 2.4 |

- **As cover:** a Claymore behind it needs 6.4 s to destroy a Bulwark from the front (F-01). Against the Bulwark alone the barrier lasts 6.6 s, against a second shooter it does not.
- **On the way:** without hits it covers about 600 px (15 s at 42 px/s). The team then arrives with a hot tank.
- **Tapping:** for one shooter, holding costs net 25 x 0.67 + 6 - 12 = 10.7 heat per bolt. Raising it anew for every bolt costs 15 + 6 - 12 = 9 plus 25 per second of holding, so it is more expensive from 0.07 s on.
- **A salvo of a teammate** from the front (heavy autocannon, 20 x 15 damage) costs 300 x 0.33 x 0.3 = 30 heat.

**Whom it covers.** Largest angle between the hull and an enemy at which shots aimed at the centre of a tank are stopped = arctan(80 / distance of that tank behind the line):

| Tank | Angle to each side |
| --- | --- |
| the carrier | 53 degrees, more than the front arc of F-01 (45) |
| a teammate 64 px behind the carrier, almost touching | 33 degrees |
| a teammate 100 px behind the carrier | 27 degrees |
| a teammate 64 px beside the carrier | 15 degrees on the outer side |

So staying close is rewarded, and enemies at different angles get around it.

**Firing out:** a teammate directly behind the carrier hits the carrier. Its line of fire has to pass about 45 px or more beside the centre of the carrier (half the body, half the shot, spread). So the places to fire from are beside the carrier or diagonally behind it.

**The body** is a square of 64 px that does not turn. Its corners reach 45 px from the centre. The largest shot in use, the small missile (24 x 12 px), touches it when its centre is 58 px away at most. With 60 px the line is in front of that in every direction, also with a smaller body. Only the fusion gun (44 x 44 px), which no tank carries, could touch a corner first.

**What the Bumblebee gives up:** without the barrier, one light fighter destroys it from the front with 13 bolts in 8 s (today 18 bolts in 11 s), from the rear with 9 bolts in 5 s. This includes the recharge of the shield, 2 points per s and generator.

## Feedback

Simple shapes, no new pictures. The barrier has the colour of its player.

- **Up:** a line 5 px thick over the whole length, with a short stroke towards the tank at each end, so that the edges are easy to see. It is drawn above the tanks and below ring and aim.
- **Shot stopped:** a white circle (radius 10 px) at the point of the crossing for 100 ms, and the line flashes white for 50 ms.
- **Close to collapse:** from 75 % heat (90) on, the line blinks five times per second.
- **Collapse:** the line breaks into five pieces that drift apart and fade within 400 ms.
- **Collapsed:** a cross like an X (two strokes of 28 x 5 px, colour of the player, thin dark outline) stands where the middle of the line was, until it can be raised again. So teammates see that they have no cover. The ends of the line disappear with it. The shape tells it apart from everything else at a tank, which orange strokes did not (QA-03-r1-2).
- **Bars:** the place for abilities shows a frame with a simple drawing of the barrier (a line in front of a dot). Below it stands UP, or READY if a press would raise it. While it is collapsed, the drawing is dimmed and the seconds until it is ready count down on it. While it is down and too little heat is free to raise it (0.8 s at most), the drawing is dimmed without a text. If the generator is destroyed, the drawing is dark red without a text, the colour of destroyed weapons. The heat bar stays as it is.
- **Speed:** needs no sign, the tank moves more slowly.

## Out of scope

- Enemies that get around a barrier, wait for its collapse or carry one.
- A barrier for other tanks, a choice of equipment, several barriers in one team.
- Pushing or stopping tanks with it, ramming, reflecting shots.
- Effects of overheating on weapons or movement.
- Damage with a radius. If it is added one day, it needs its own rule here.
- A different body for tanks (backlog), armour per side (F-04), sound.
- Other changes to the Bumblebee, for example a second weapon.

**F-04:** a stopped shot never reaches the tank, so points per side change nothing in these rules.

### Size

One feature in two steps that each leave the game playable:

1. **The barrier works:** holding, heat, collapse, stopping shots, the changed Bumblebee, a plain line (R1 to R10, R12 to R14).
2. **It can be read and felt:** slower driving (R11), all of the feedback, the bars.

## Acceptance criteria

Tolerances as in F-01 (0.05 s, 2 px, 1 degree), heat 1 point. "Bolts" are shots of the light laser, fired at the centre of the target from 300 px. If nothing else is said, the hull faces 0 degrees and the shield of the Bumblebee is empty. The heat of stopped shots comes on top of holding and cooling (net 7 per s). Exact limits (105, 61 and 60 heat) are rule checks, because the tank cools between two frames.

- [ ] R1: the Bumblebee has 100 shield points and cools 18 heat per s. The right mouse button and LT raise the barrier, no other control does.
- [ ] R2, R4: raised at 0 heat, it is at 15 at once and at 50 after 5 s without hits. After the release it is gone in the next frame, and the heat falls by 18 per s. A press at 115 heat does nothing, also when it is held for 2 s. Rule check: at 105 it cannot be raised, just below it can.
- [ ] R7: bolts from 0, 45 and -45 degrees do not hurt the carrier and cost 6 heat each. Bolts from 60, -60, 90 and 180 degrees hurt it and cost no heat for the barrier. The same with the hull at 30, 45 and 170 degrees.
- [ ] R7, teammate: a Broadsword 100 px behind the carrier is not hurt by bolts aimed at it from 0, 20 and -20 degrees, but by those from 35 and -35 degrees.
- [ ] R7, movement: a rule check shows that a shot is stopped if the line is turned or driven over it from the front, and is not if the line moves over it from behind.
- [ ] R8: a Claymore 100 px behind and 60 px beside the carrier fires a salvo of its heavy autocannon straight ahead, through the barrier. All 20 bullets come out in front, and they cost no heat. The missiles of the carrier fly out as well.
- [ ] R4, R7: a salvo of the heavy autocannon of a teammate 200 px in front, fired at the carrier, hurts nobody and costs 30 heat.
- [ ] R9: with steps of 1/30, 1/60 and 1/144 s, no shot between 200 and 600 px/s gets through the line, and none is stopped that hits a tank in front of it first. A shot that cuts 5 px of the corner of a tank hits it with all three (R14).
- [ ] R9, reaching through: a teammate 60 px beside the carrier is protected from a bolt from 0 degrees if its centre is 50 px behind the line, and is hit if it is 30 px behind it.
- [ ] R9, firing away (QA-03-r1-1): a Wasp with its hull at 45 degrees fires straight ahead, a teammate stands at 90, 120, 150 and 180 degrees from the line of fire, 56.5, 60 and 66 px away. The teammate loses nothing. At 0 degrees and 56.5 px all three bolts hit it. "Level" includes rounding errors. The same for the missile of the Bumblebee at 100 to 260 degrees.
- [ ] R10: a Bulwark (it does not back off) 56 px in front of the carrier hurts it through the raised barrier. Players and enemies drive through the line without being slowed by it. An enemy sees and targets the carrier as without a barrier.
- [ ] R5: a bolt that arrives at 116 to 118 heat is stopped, and the barrier collapses. The bolt after it hurts the carrier. With the trigger still held it does not come back. A new press at 70 heat does nothing, one at 55 raises it. From the collapse to 60 heat it takes 3.3 s. Rule checks: at 61 heat it is still collapsed, at 60 it is ready, and a barrier that is down does not collapse at 120.
- [ ] R11: with the barrier up, the Bumblebee reaches 42 px/s forwards and 25 px/s in reverse and turns at 72 degrees/s. Raised at 70 px/s, it is at 42 px/s after 0.4 s. At a wall, the limits of F-01 R7 hold with 42 instead of 70 px/s. After the release, all normal values are back.
- [ ] R3, room change: held on mouse or LT through a room change, the barrier is down in the new room for 3 s. A new press raises it. A collapse lasts through the change, and so does the heat (within 5 points, because the tank keeps cooling).
- [ ] R3, gamepad: when the gamepad disappears, the barrier is down in the next frame. When another gamepad takes over with LT held, it stays down until LT is pressed again.
- [ ] R3, destroyed: if the generator is destroyed while the barrier is up, the next bolt hurts the carrier. If the carrier is destroyed, the next bolt aimed at a teammate 100 px behind it hurts the teammate.
- [ ] R13, R14: the tests of F-01 and F-02 pass with the same expectations for the other tanks. In room 1, enemies fire at a raised barrier as they do without it.
- [ ] Feedback: line, flash, blinking from 90 heat on, collapse and the X after it are seen in Firefox for all three player colours. The bars show READY, UP and the seconds, and those of three players do not overlap. Released at 115 heat, the drawing is dimmed without a text for 0.55 s, then READY appears. A destroyed generator is dark red.
- [ ] Two players, Bumblebee on a simulated gamepad and Claymore, play from room 1 to room 2 with the barrier in use, without errors in the browser.

## Playtest questions

For later: only after F-01 and F-02 have been played, because the barrier builds on their driving and on playing together.

**Alone,** with the Bumblebee in room 1:

| Question | If not, turn first |
| --- | --- |
| Can you see at a glance whether it is up, about to collapse or collapsed? | the blinking: from 60 % heat instead of 75 % |
| Did you let go in time to save it, instead of always holding until it collapses? | ready again after a collapse: at a quarter of the heat instead of half |
| Does it help you to get closer or away, although one side stays open? | speed while up, 60 to 80 % |

**With two,** the Bumblebee (one of you) and the Claymore, rooms 1 and 2, then swap:

| Question | If not, turn first |
| --- | --- |
| Did you agree on where to face and when to move? | the length of the line: 160 to 200 px if the second tank found no cover, 120 px if you never had to talk |
| Was it fun to be the carrier, or did you only hold a button for the other one? | nothing to turn: then the carrier needs more to do, for example a better weapon. Please tell us what was missing |
| Did it last long enough to be worth the slow approach, and not so long that you only stood there? | heat per stopped shot, 0.3 to 0.2 or 0.4 |
| Did the one behind it also leave the cover, for example to get behind an enemy? | enemies that react to the barrier would be the next feature |

Also watch whether the team simply stays behind the barrier at the entrance and shoots everything from there. Enemies keep their distance and do not go around it, so this could work too well. The first thing to turn would be the heat for holding, 25 to 30 per s.

And watch whether a teammate is hit although the tank looks covered. The body (64 px) is larger than the picture (35 to 48 px), so it reaches through the line earlier than it seems (R9). The first thing to turn would be the body of the tanks (backlog), not the barrier.

## Assumptions to confirm

Decided without the user, chosen so that they are easy to change.

| # | Assumption | Alternative and what it affects |
| --- | --- | --- |
| 1 | The barrier is fixed to the hull (R6, listed as a proposal in the vision) | it follows the turret: easier to aim, but then the direction of the hull hardly matters |
| 2 | The Bumblebee carries it and gives up a shield generator for it (R1). It is the support tank, its heat is unused, and with its weak weapon it needs a teammate | the Claymore, instead of its two medium autocannons: closer to Reinhardt, but the tank with the strongest gun would also have the best cover |
| 3 | The carrier can fire while it is up (R12) | it cannot, like Reinhardt: a clearer choice, but alone the barrier would be of little use |
| 4 | The carrier is slower meanwhile, 60 % (R11) | full speed: easier to keep the team together, but no commitment |
| 5 | A straight line that stops only shots (R6, R10) | an arc that also covers the sides, or a wall that tanks cannot pass: needs collisions |
| 6 | Shots of teammates from the front are stopped too and cost a third of the heat (R4, R7) | they pass and hurt whoever is behind: more dangerous, but it contradicts "everything from the front is stopped" |
| 7 | After a collapse it comes back at half the heat, with a new press (R5) | after a fixed time: easier to learn, but the heat exchangers would not matter |
| 8 | Enemies ignore it (R13) | they get around it: a feature of its own, probably the next one worth doing |
| 9 | Shots hit everything on their path, so shots at the corner of a tank hit a little more often, for everybody (R9, R14) | hits stay as they are today: nothing changes for the other tanks, but a shot could hit a tank behind the line in the same step in which it crosses it |
