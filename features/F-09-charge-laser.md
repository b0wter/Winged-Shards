# F-09 Charge laser: hold, drive, let go

- **Lane:** normal
- **Depends on:** [ADR-003](../architect/ADR-003-projectile-flight.md) (factor for the damage), F-01, F-04
- **Status of the design:** draft. The question of F-07 (may new weapons replace old ones?) applies here too

## Goal

A weapon that gets stronger the longer its trigger is held, on the fastest tank. The Wasp charges on the way and fires when it has arrived. The decision: **let go now for a small hit, or hold on, get to a better side and risk that the tank overheats?** It makes the Wasp the tank that gets behind enemies, instead of one more that keeps firing.

## What exists

| Now | Source |
| --- | --- |
| A weapon only hears that its trigger is held, never that it is let go. What is held already fires again and again | `handleTriggers` in `src/entities/Player.ts` |
| Triggers that are held through a room change or a change of the gamepad stay silent until they are let go (F-02 R12, R20) | `stillSilent` in `src/rules/input.ts` |
| The Fusion Gun fires one second after the press. That is a delay and no charge, and no tank carries it | `initialDelay` in `src/entities/templates/Weapons.ts` |
| The Wasp has one weapon, the Multi Laser: 3 bolts, 60 energy and 15 heat every 0.67 s. After 4 salvos it is limited by its heat (50, cools 8 per s) | `HoverScout` in `src/entities/templates/PrefitTanks.ts` |

## Rules

- **R1** The Wasp carries the charge laser in its turret in place of the Multi Laser (group 0: left mouse button, RT).
- **R2** Pressing starts the charge, if the weapon is ready and its first heat fits in. If the trigger is already held when the weapon gets ready, the charge starts then.
- **R3** Letting go fires one bolt in the direction of the turret at that moment (F-01 R3). Its damage grows evenly with the time held, from the damage of a tap to six times as much at full charge. Holding longer adds nothing.
- **R4** The charge costs heat for as long as the trigger is held, also after it is full. The tank keeps cooling meanwhile. The shot itself costs nothing more.
- **R5** When the heat reaches the maximum, the weapon **fires by itself** with the charge it has. That can hit a teammate. After that it takes a new press, like a collapsed barrier (F-03 R2).
- **R6** After every shot there is a short pause. Then R2 applies again.
- **R7** The charge is lost without a shot, and the heat stays, when
  - the room changes. In the new room, a held trigger does nothing until it has been let go once (F-02 R20), and letting it go does not fire;
  - the tank has no input device any more (F-02 R11). A lost gamepad is not the same as letting go;
  - the weapon or the tank is destroyed.
- **R8** Charging changes nothing about driving and turning.
- **R9** Friendly fire, sides and angle, barrier: as for every shot, with the damage of the charge.

**Gamepad:** letting go means that RT falls below its threshold (0.3, F-02 R10). **Touch:** needs nothing new. The charge runs while the right stick is at its edge and fires when the stick comes back or is lifted. The aim stays then (F-05 R3).

## Starting values

All values are hypotheses.

| Value | Start | Reason |
| --- | --- | --- |
| Full charge | 1.5 s | |
| Damage, tap / full | 20 / 120 energy | a tap is one bolt of a light laser. A full one destroys a light fighter from the front (72 needed) at angles from 37 degrees on |
| Heat | 4 at the press, then 13.3 per s | full: 24. Damage per heat stays at 5, before 4 |
| Pause after a shot | 0.5 s | |
| Bolt | 600 px/s, range 500 px, 23 x 9 px | one shot has to hit, so it is faster than other bolts (400 px/s) |
| Ammunition | none | like the other lasers |

- **Holding on:** a cold Wasp can hold for about 8.5 s until it fires by itself (13.3 - 8 = 5.3 heat per s net), one at half heat for about 4 s. Driving round a Bulwark takes 6 s (F-01). So arriving with a charge takes a cool tank.
- **A light fighter needs 0.8 s of charge.** More is wasted on it. Whoever knows that fires more often.
- **Damage per second,** all shots hitting: taps 40, full charges 60, at the limit of the heat 40. The Multi Laser: 90 for 2 s, then 32.

| All shots hit | Multi Laser | Charge laser, full, first one charged on the way |
| --- | --- | --- |
| Bulwark, rear (342 raw needed) | 6 triggers, 5.0 s | 3 shots, 4.0 s |
| Bulwark, front (782) | 14 triggers, 20 s | 7 shots, about 13 s |
| Light fighter, front (72) | 2 triggers, 0.7 s | 1 shot, at once |

- **Teammates:** a full charge does 40 to them. That does not destroy an undamaged tank, but the rear of a Broadsword is gone and it loses a fifth of its structure.

## Feedback

- **At the muzzle,** for everybody to see: a small bright ball in the blue of the bolts that grows with the charge (radius 2 to 7 px). When the charge is full, it flashes white once and then keeps its size.
- **Close to firing by itself:** from 80 % heat on, the ball blinks five times per second, like the barrier (F-03).
- **The bolt** is drawn larger with the charge, up to 1.6 times. Its hit area stays the same.
- **Bars:** while charging, the bar of the weapon fills up and is white when it is full. In the pause it shows the cooldown as today.

## Out of scope

A charge for other weapons, slower driving or turning while charging, letting a charge go without firing, bolts that pierce or recoil at full charge, enemies that charge, sound.

## Acceptance criteria

- [ ] R3, rule check: held for 0, 0.75, 1.5 and 3 s, the damage is 20, 70, 120 and 120. The same with 30, 60 and 144 steps per second (within 2 %).
- [ ] R3: the bolt leaves in the frame after letting go, where the turret points then. While the trigger is held, nothing is fired.
- [ ] R4: a Wasp at 0 heat has 12 heat after 1.5 s of charging (within 1), and nothing is added by the shot.
- [ ] R5: held from 0 heat, it fires by itself after 8.6 s (within 0.3) with full damage. Holding on after that does nothing for 5 s, a new press charges again.
- [ ] R2, R6: pressed again during the pause and held, the next charge starts 0.5 s after the shot.
- [ ] R7: with a full charge, neither a room change nor letting go in the new room fires. The next press charges from the beginning. The same after returning to the first room.
- [ ] R7: when the gamepad disappears during a charge, nothing fires, also not when another gamepad takes over. When the weapon is destroyed during a charge, nothing fires and the ball disappears.
- [ ] One full charge destroys a light fighter from the front at a right angle, one of 0.5 s does not. Three full ones destroy a Bulwark from behind.
- [ ] R9: a stopped full charge costs the barrier of a teammate 12 heat, a tap 2.
- [ ] Mouse, RT and the right stick on touch all charge and fire. A click shorter than 0.1 s fires a tap.
- [ ] The other five tanks fire as before. Rooms 1 to 3 can be played with the Wasp without errors in the browser.

## Playtest questions

| Question | If not, turn first |
| --- | --- |
| Did you charge on the way and fire from a better side? | full charge, 1.5 to 2 s, with the damage at 150 |
| Did you ever let go early on purpose? | damage of a tap, 20 to 30 |
| Did you see without looking at the bars how far the charge was? | size of the ball, 7 to 10 px |
| Was it clear why it fired by itself? | the blinking, from 80 to 65 % heat |
| Did a missed full charge annoy you more than it should? | speed of the bolt, 600 to 750 px/s |

## Assumptions

| # | Assumption | Alternative |
| --- | --- | --- |
| 1 | The Wasp gets it | the Hornet, instead of the Laser Shotgun: slower, but with twice the heat |
| 2 | Hold to charge, let go to fire (R3) | one press starts it, it fires when full: like the Fusion Gun, no decision while it charges |
| 3 | At the maximum heat it fires by itself (R5) | the charge is lost: harsher, but never hits a teammate |
| 4 | Holding costs heat, but not speed (R4, R8) | slower while charging, like the barrier: more commitment, but the Wasp lives from its speed |
