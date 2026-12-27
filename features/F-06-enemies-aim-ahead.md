# F-06 Enemies aim ahead of a moving target

- **Lane:** normal
- **Depends on:** F-01, F-04
- **Status of the design:** agreed

## Goal

Today, driving across the line of fire avoids every shot, so neither armour nor barrier matters while a tank moves. With this feature, some enemies expect a tank **to go on as it did in the last second**. The decision is: **evade, or take the hit well?**

- **Evade:** cross the line of fire and change direction again and again. That gives up ground, and it shows the weak side at a right angle.
- **Take it well:** turn a corner towards the enemy (F-04 R12), or raise the barrier. That is safe to drive with, but most shots hit.

Only a real change of movement helps, and heavy tanks have to decide on it early. Speed alone does not protect any more, and reflexes hardly do: a Broadsword needs 0.5 s to get out of the way of a shot that flies for 0.9 s.

## What exists

The game before F-06, with the lines of that time. In this file, "today" and "before" mean that state.

| Before F-06 | Source |
| --- | --- |
| Enemies look at the current position of their target and fire where they look | `src/ai/DefaultEnemyAi.ts:79`, `src/entities/Enemy.ts:121-129,148` |
| Their bolts fly at 400 px/s for up to 500 px, one every 0.67 s | `LightLaser` in `src/entities/templates/Projectiles.ts` and `Weapons.ts`, doubled in `src/entities/Weapon.ts:127` |
| Light fighters turn at 120 degrees/s, the Bulwark at 30 | `src/entities/templates/Enemies.ts` |
| At 350 px, 27 px/s across the line of fire avoid every bolt. All tanks reach 60 to 90 | calculated: half of the hit area (23.5 px) / 0.875 s |

## Rules

- **R1 Memory.** An enemy that aims ahead remembers how its target moves: a velocity that follows the real one with a delay, memory += (real - memory) x (1 - e^(-time / memory time)). What counts is the real movement in the room, not the input: a tank that pushes against a wall stands still.
- **R2 Aim.** It aims at the point where its shot meets the target if the target goes on with the remembered velocity. The speed is that of the projectile of its first weapon. It is not less exact on purpose: all mistakes come from the memory.
- **R3 New target.** The memory starts at 0 whenever the enemy gets a target: for the first time, after a change of target (F-02 R15), and when it sees its target again. So its first shots go to where the target is.
- **R4 Walls.** If a wall is between the enemy and the point of R2, it aims at the target itself.
- **R5** Only the direction in which it looks and fires changes. The rate at which it turns, its distance, its way, its choice of targets and backing off stay as they are and use the current position of the target.
- **R6 Who does it** is a value per type of enemy: the memory time, or none. At the start **the light fighter aims ahead and the Bulwark does not**. So one punishes driving straight on, the other standing still and coming straight at it, and a mixed group asks for more than one answer. The Bulwark also stays the enemy that is worth driving around.
- **R7** The rules can be calculated without Phaser and give the same result at 30, 60 and 144 frames per second.

## Starting values

| Value | Start | Why |
| --- | --- | --- |
| Memory time, light fighter | 1.0 s | driving straight on does not protect any more, a change every 2 to 3 s about as well as before |
| Memory time, Bulwark | none | as today |

**Why no "aims ahead only by 70 %":** at 350 px, 60 % is enough to hit every heavy tank that drives straight on, and 80 % every fast one. In between, the smallest change of the value turns "never" into "always". The memory time has no such jump.

How long a change from full speed forwards to backwards protects, at 350 px (calculated, one bolt every 0.67 s):

| Memory time | Claymore, Broadsword | Bumblebee | Wasp, Hornet |
| --- | --- | --- | --- |
| **1.0 s** | 2.0 s, 3 bolts | 2.3 s, 3 bolts | 2.8 s, 4 bolts |
| 1.5 s | 2.7 s, 4 bolts | 3.0 s, 4 to 5 bolts | 3.7 s, 5 to 6 bolts |

So fast tanks keep their advantage, but have to use it. Stopping protects a Broadsword for 1.4 s. At 200 px, a change only protects it for 1.1 s: distance is worth something.

Share of the bolts that hit a tank crossing at 350 px, before -> with F-06 (measured):

| It | Broadsword | Wasp |
| --- | --- | --- |
| stands, or changes direction every 0.5 s | 100 -> 100 % | 100 -> 100 % |
| changes every 1 s | 82 -> 55 % | 37 -> 20 % |
| changes every 2 s | 38 -> **30 %** | 17 -> 16 % |
| changes every 3 s | 26 -> 39 % | 14 -> 15 % |
| changes every 6 s | 15 -> 70 % | 8 -> 55 % |
| drives straight on | 0 -> 100 % | 0 -> 100 % |

- **A heavy tank has one good rhythm, about 2 s each way.** Shorter, it hardly gets moving, longer, the enemy has learned the direction. A Wasp has it easier: anything from 1 to 3 s works, and it is hit half as often.
- **Changing every 1 to 2 s protects better than before,** because after a change the memory leads the enemy to the wrong side. That is fine: it rewards a movement that is planned, and driving straight on was the better answer before.

## What it changes elsewhere

- **Facing (F-04):** the corner keeps its strength. A Broadsword to and fro at 30 degrees takes about as many hits as before, and with 2 s each way it lasts longer, because some of the bolts after a change miss. Before -> with F-06 (measured, 24 runs each):

  | Each way | 1.5 s | 2 s | 3 s |
  | --- | --- | --- | --- |
  | Hits until it is destroyed | 23.6 -> 24.0 | 23.3 -> 23.9 | 24.4 -> 21.7 |
  | Time from the first hit | 15.2 -> 16.2 s | 15.8 -> 19.0 s | 19.9 -> 18.6 s |

  For comparison, with F-06 (calculated from the shares above): crossing with a change every 2 s about 18 s, every 3 s about 14 s, standing with the front to the enemy 6.7 s, straight on 5.3 s. **So taking the hit well is as good as the best evasion, and forgives a wrong rhythm.** What that means for the sine: F-04, What the edge decides.
- **Cover:** an enemy that loses sight of a tank forgets its movement (R3), so a pillar buys about a second. The memory is younger than 1 s in 12 % of the time in which a light fighter has a target, in room 6 with its pillars in 22 % (measured). That stays: it is a reason to choose a position.
- **Barrier (F-03):** it gets its value back. Its carrier is slow and drives evenly, so it is hit reliably, but in front. Until now, driving sideways protected better.
- **Two or three players:** only the target of an enemy is expected, the others can drive straight on and around it. The one who is shot at does the evading. Whoever takes over gets about a second for free (R3).
- **Enemies still show their front:** aiming ahead turns them by 13 degrees at most, which costs 3 % of the damage they take.

## Feedback

No new sign at first. Enemies have no turret, so the nose of a light fighter visibly points ahead of a moving tank: 9 degrees for a Broadsword, 13 for a Wasp, which is 60 to 80 px at 350 px. When the tank changes direction, the bolts pass where it would have been.

## Out of scope

Getting around a tank, aiming at a broken side or protecting the own one, reacting to a barrier, working together, leading the target into a wall, enemies with turrets, other weapons or numbers of enemies.

## Acceptance criteria

- [ ] R2, rule check: target 350 px to the right of the enemy, remembered velocity 65 px/s downwards: it aims 9.35 degrees down, at a point 57.6 px below the target. With a velocity straight towards or away from the enemy, or none: 0 degrees.
- [ ] R1, R7, rule check: a target that suddenly moves at 65 px/s is remembered with 41 px/s after 1 s and 56 after 2 s (within 2 %), with 30, 60 and 144 steps per second.
- [ ] In the game, one light fighter at 350 px and a Broadsword: of 10 bolts, at least 9 hit if it stands, and at least 9 if it has been crossing at full speed for 3 s. After it changes from full speed forwards to backwards, the next 2 to 4 bolts miss.
- [ ] R1: a Broadsword that pushes straight against a wall is hit like one that stands.
- [ ] R3: when a second player becomes the target, the first bolt flies to where that tank is, although it is driving.
- [ ] R4: with a wall in front of the point ahead, the enemy looks at the tank.
- [ ] R5, R6: a Bulwark still misses the crossing Broadsword with 10 of 10 bolts. The tests for targets, ways and distances pass with the same expectations.
- [ ] Barrier: a Bumblebee that faces a light fighter with its barrier up and drives sideways past it at an angle loses no points while the enemy is in front of the barrier.

**Scripted fights,** the same ones before and after, with the same number of runs. To report: destroyed player tanks, average life, share of the bolts that hit, by side, for each tank. Before F-04 it was 33 of 39 (85 %) and 14.9 s. **The result should lie between that and the state before F-06** (decision 2).

Measured in four sets, before -> with F-06: 105 -> 110 of 156 destroyed (67 -> 71 %), 18.3 -> 17.4 s on average, Wasp 24.9 -> 22.5 s, Claymore 16.2 -> 14.5 s. That lies between the two, but the difference of 0.9 s is smaller than its uncertainty (1.1 s). **The scripts say little about this feature,** because they change direction all the time, which is the right answer to it. It gets harder for whoever drives straight on, and only playing shows how often that is.

## Playtest questions

| Question | If not, turn first |
| --- | --- |
| Did you change direction on purpose, and did it help? With a heavy tank, try short and long ways: about 2 s each way should be best | memory time, 1.0 to 1.5 s |
| Did you notice that light fighters shoot ahead of you, without being told? | a thin line from the enemy to where it aims, just before it fires |
| Did you sometimes decide to take the hits well instead of evading? | memory time, 1.0 to 0.7 s |
| Could you still do something else than evade all the time? | the pause between the shots of light fighters, 0.67 to 0.8 s |
| Did light fighters also shoot ahead of you between the pillars of room 6? | R3: losing sight for less than 0.3 s does not reset the memory |

**If the game gets too hard,** the memory time comes first (1.5 s). It does not help whoever drives straight on. If that is what feels unfair, take the pause between the shots.

## Decided by the user

1. **Driving straight on does not protect at all any more** against enemies that aim ahead. It makes the change of direction the decision, and speed alone stops being an answer.
2. **The game gets harder than today, but not harder than before F-04.** Armour per side has made players last longer, and this takes a part of that back.

## Assumptions

| # | Assumption | Alternative |
| --- | --- | --- |
| 1 | Only the light fighter aims ahead (R6) | the Bulwark too, with 2 s: also dangerous for whoever drives around it |
| 2 | Exact aim, with a memory of 1 s (R1, R2) | some scatter on top: looks more natural, but hits then depend on luck |
| 3 | A new target gets a second for free (R3) | enemies know the movement at once: harder at every corner |
| 4 | No sign of its own (Feedback) | a line to where the enemy aims |
