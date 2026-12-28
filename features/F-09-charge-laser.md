# F-09 Charge laser: hold, drive, let go

- **Lane:** normal
- **Depends on:** [ADR-003](../architect/ADR-003-projectile-flight.md) (factor for the damage), F-01, F-04
- **Status of the design:** agreed

## Goal

A weapon that gets stronger the longer its trigger is held, for the **Hornet**, in place of its Laser Shotgun. The Hornet charges behind a corner, comes out, fires one strong shot and backs off again. The decision: **when do I show myself, and with how much charge?** Holding on for the right moment costs heat, and a tank that gets too hot fires by itself. Every exit from cover is a commitment to one shot.

The Wasp keeps its Multi Laser and its role. They ask for opposite things:

| | Wasp, Multi Laser | Hornet, charge laser |
| --- | --- | --- |
| Hits by | keeping the target in sight and firing on | one shot at the right moment |
| Lives from | speed (90 px/s), getting around the enemy | cover, a shield of 100 and twice the hull |
| Meanwhile | exposed all the time | exposed for the way out and back |
| Out of heat after | 2 s of firing | about 7 s of holding |

## What exists

| Now | Source |
| --- | --- |
| A weapon only hears that its trigger is held, never that it is let go. What is held already fires again and again | `handleTriggers` in `src/entities/Player.ts` |
| Triggers that are held through a room change or a change of the gamepad stay silent until they are let go (F-02 R12, R20) | `stillSilent` in `src/rules/input.ts` |
| The Fusion Gun fires one second after the press. That is a delay and no charge, and no tank carries it | `initialDelay` in `src/entities/templates/Weapons.ts` |
| The Hornet has one weapon, the Laser Shotgun: 5 bolts, 15 degrees apart, 100 energy and 10 heat every 0.67 s, up to 300 px. All five only hit up to about 75 px, beyond 115 px it is one, and light fighters hold 300 to 400 px | `LightHoverTank` in `src/entities/templates/PrefitTanks.ts` |
| Its heat (100, cools 11 per s with the heat exchanger) hardly ever matters | `src/entities/templates/Tanks.ts`, `HeatExchangers.ts` |

## Rules

- **R1** The Hornet carries the charge laser in its turret in place of the Laser Shotgun (group 0: left mouse button, RT). The Laser Shotgun then belongs to no tank until equipment can be chosen.
- **R2** Pressing starts the charge, if the weapon is ready and its first heat fits in. If the trigger is already held when the weapon gets ready, the charge starts then. A press whose first heat does not fit is used up: it takes a new press.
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
| Full charge | 1.5 s | about as long as the way back into cover |
| Damage, tap / full | 20 / 120 energy | a tap is one bolt of a light laser. A full one destroys a light fighter from the front (72 needed) at angles from 37 degrees on |
| Heat | 4 at the press, then 25 per s | full: 41.5, minus 16.5 that the tank cools meanwhile |
| Pause after a shot | 0.5 s | |
| Bolt | 600 px/s, range 500 px, 23 x 9 px | one shot has to hit, so it is faster than other bolts (400 px/s). The range is beyond the 300 to 400 px of light fighters |
| Hardpoint, ammunition | medium, none | like the Laser Shotgun |

- **Holding on:** a cold Hornet can hold for 6.9 s until it fires by itself (25 - 11 = 14 heat per s net), one at half heat for 3.3 s. If its heat exchanger is destroyed, 5.1 s.
- **Out of cover and back:** from 60 px behind a corner it takes about 1.1 s to come out and 2 s to back off, with the front to the enemy. One full charge on every such round (about 4 s) is just what the tank can cool. Whoever stays out and fires full charges is at the limit after 4 or 5 shots.
- **Charging on the way round a Bulwark** (the idea for the Wasp) does not fit here: the Hornet needs 9 s for that (F-01) and can hold for 6.9 s. It works if the charge starts on the second half of the way.
- **A light fighter needs 0.8 s of charge.** More is wasted on it. Whoever knows that shows up more often.
- **Damage per second,** all shots hitting: full charges 60, at the limit of the heat 32. Taps 40 without a limit, so out in the open with a hot tank, tapping is better.

| All shots hit | Laser Shotgun, up to 75 px | Laser Shotgun, 115 to 300 px | Charge laser, full, first one charged in cover, up to 500 px |
| --- | --- | --- | --- |
| Light fighter, front (72 raw needed) | 1 trigger, at once | 4 triggers, 2.0 s | 1 shot, at once |
| Bulwark, rear (342) | 4 triggers, 2.0 s | 18 triggers, 11.3 s | 3 shots, 4.0 s |
| Bulwark, front (782) | 8 triggers, 4.7 s | 40 triggers, 26 s | 7 shots, about 16 s (heat) |

So the Hornet gives up its strength right next to an enemy, and gets one at the distance at which it really fights.

- **Teammates:** a full charge does 40 to them. That does not destroy an undamaged tank, but the rear of a Broadsword is gone and it loses a fifth of its structure.

## Feedback

- **At the muzzle,** for everybody to see: a small bright ball in the blue of the bolts that grows with the charge (radius 2 to 7 px). When the charge is full, it flashes white once and then keeps its size.
- **Close to firing by itself:** from 80 % heat on, the ball blinks five times per second, like the barrier (F-03). That is about 1.4 s before the shot.
- **The bolt** is drawn larger with the charge, up to 1.6 times. Its hit area stays the same.
- **Bars:** while charging, the bar of the weapon fills up and is white when it is full. In the pause it shows the cooldown as today.

## Out of scope

A charge for other weapons, slower driving or turning while charging, letting a charge go without firing, bolts that pierce or recoil at full charge, enemies that charge or react to a charge, sound.

## Acceptance criteria

- [ ] R3, rule check: held for 0, 0.75, 1.5 and 3 s, the damage is 20, 70, 120 and 120. The same with 30, 60 and 144 steps per second (within 2 %).
- [ ] R3: the bolt leaves in the frame after letting go, where the turret points then. While the trigger is held, nothing is fired.
- [ ] R4: a Hornet at 0 heat has 25 heat after 1.5 s of charging (within 2), and nothing is added by the shot.
- [ ] R5: held from 0 heat, it fires by itself after 6.9 s (within 0.3) with full damage, from 50 heat after 3.3 s. Holding on after that does nothing for 5 s, a new press charges again.
- [ ] R2: at 97 heat, a press does nothing.
- [ ] R2, R6: pressed again during the pause and held, the next charge starts 0.5 s after the shot.
- [ ] R7: with a full charge, neither a room change nor letting go in the new room fires. The next press charges from the beginning. The same after returning to the first room.
- [ ] R7: when the gamepad disappears during a charge, nothing fires, also not when another gamepad takes over. When the weapon is destroyed during a charge, nothing fires and the ball disappears.
- [ ] One full charge destroys a light fighter 400 px away from the front at a right angle, one of 0.5 s does not. Three full ones destroy a Bulwark from behind.
- [ ] R9: a stopped full charge costs the barrier of a teammate 12 heat, a tap 2.
- [ ] Mouse, RT and the right stick on touch all charge and fire. A click shorter than 0.1 s fires a tap.
- [ ] All other tanks fire as before, the Wasp with its Multi Laser too. Rooms 1 to 3 can be played with the Hornet without errors in the browser.

## Playtest questions

| Question | If not, turn first |
| --- | --- |
| Did you charge in cover and come out for one shot? | damage of a full charge, 120 to 150 |
| Did you ever let go early on purpose, or fire later than you wanted to? | heat while holding, 25 to 30 per s |
| Did you see without looking at the bars how far the charge was? | size of the ball, 7 to 10 px |
| Was it clear why it fired by itself? | the blinking, from 80 to 65 % heat |
| With a hot Hornet: from about 82 heat on, a held trigger fires by itself within a second (R5), from 96 on a press does nothing and gives no sign (R2). Was that all right, and did you understand it? | nothing to turn at first: a sign at the tank when a press does not fit in, a new rule |
| Did a missed full charge annoy you more than it should? | speed of the bolt, 600 to 750 px/s |
| Hornet and Wasp: did you drive them differently? | full charge, 1.5 to 2 s, with the damage at 150 |

## Assumptions

| # | Assumption | Alternative |
| --- | --- | --- |
| 1 | The Hornet keeps its speed, armour, shield and heat exchanger | less cooling instead of more heat for the weapon: the same effect, but it changes the tank for every later weapon |
| 2 | Hold to charge, let go to fire (R3) | one press starts it, it fires when full: like the Fusion Gun, no decision while it charges |
| 3 | At the maximum heat it fires by itself (R5) | the charge is lost: harsher, but never hits a teammate |
| 4 | Holding costs heat, but not speed (R4, R8) | slower while charging, like the barrier: more commitment, but coming out of cover would take too long |
