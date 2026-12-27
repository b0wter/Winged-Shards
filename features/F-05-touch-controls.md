# F-05 Touch controls for testing on a phone

- **Lane:** normal
- **Depends on:** F-02
- **Status of the design:** agreed

## Goal

A tool for testing: one person with a phone can choose a tank, play rooms 1 to 7 and use everything on every tank. Two sticks on the glass act like those of a gamepad, so the rules of F-02 stay as they are. Trigger group 0 is the left mouse button, group 1 the right one (hull cannons of Broadsword and Claymore, barrier of the Bumblebee, ability of the test tank).

## Rules

- **R1 Choosing.** A touch on a tank marks it for player 1, a touch on the marked tank confirms it. Confirmed by touch, the run uses touch controls (R2 to R8). Confirmed with a key, everything is as today.
- **R2 Sticks.** A finger that lands on the left half of the screen is the left stick, on the right half the right stick, also on the black strips beside the picture. The centre is where it lands. It keeps its stick until it is lifted, and a second finger on the same half does nothing.
- **R3 Driving and aiming** follow F-02 R7 to R9, with the same thresholds.
- **R4 Firing.** Group 0 fires for as long as the right stick is pushed to its edge. Less than that only aims.
- **R5 Switch for group 1.** One tap on a button above the right stick holds the trigger of group 1, the next lets it go, so both thumbs stay free. It is only there if the tank has something in group 1, and a finger that lands on it is not a stick.
- **R6** The switch goes off by itself at a room change, and on the Bumblebee whenever the barrier goes down or cannot be raised (F-03 R2, R3, R5). So one tap is always enough to try again.
- **R7 Letting go.** At a room change F-02 R20 holds: a right stick at its edge fires only after it has left the edge once. If the browser cancels a touch or the page is hidden (a call), the sticks are let go and the switch goes off.
- **R8 Picture.** The camera follows the tank, enlarged, in every room. The tank is always in the centre, also at the edge of a room (black beyond it), so it is not under a resting thumb. The bars stay as they are.
- **R9 Page.** Touching never scrolls or zooms the page. Confirming by touch also asks for fullscreen. Where the browser does not offer it, the game starts all the same.
- **R10 What one sees.** A see-through ring and knob per stick, at its mark while at rest and under the thumb while in use. The right ring lights up while it fires, the switch while it is on. In the tank selection, from the first touch on: "Tap a tank to choose it, tap it again to confirm". Held upright: "Please turn your phone", the game goes on.

## Starting values

In pixels of the 1920 x 1080 picture. On a phone 100 px are about 6 mm.

| Value | Start | Reason |
| --- | --- | --- |
| Enlargement | 1.5 | see below |
| Stick, centre to edge | 150 px | about 9 mm |
| Fires from | 0.9 of that | aiming starts at 0.5, which leaves 60 px for aiming only |
| Marks of the sticks | (260, 780), (1660, 780) | above the bars |
| Switch | 140 px wide, at (1660, 480) | in reach of the right thumb |

**Why 1.5 and not 2.** The aim cross is 300 px from the tank, and enemies hold 300 to 400 px.

| Enlargement | Tank | Seen to the side / up and down | Part of the room |
| --- | --- | --- | --- |
| 1 (today) | 2.5 mm | everything | 100 % |
| **1.5** | 4 mm | 640 / 360 px: cross always visible, enemies at 400 px are 40 px outside | 47 % |
| 2 | 5 mm | 480 / 270 px: cross and enemies above and below are outside | 26 % |

The bolts of enemies fly 500 px, so some shots come from outside the picture at 1.5 too. **The phone is good for testing controls, tanks, hits and the barrier. Difficulty should be judged on the computer.**

## Out of scope

Settings, movable controls, co-op on a phone, groups 2 to 5 (unused today), larger bars or texts, pausing, defense mode.

## Acceptance criteria

- [ ] R1: each of the six tanks can start a run by touch alone. Confirmed with a key, the whole room shows, no sticks appear, and the existing browser tests pass.
- [ ] R2, R3: left stick straight up gives the top speed of W (within 2 %). Meanwhile the right stick at 0.7 aims where it is pushed (within 2 degrees), and the aim stays after letting go.
- [ ] R4: at 0.8 for 3 s nothing fires, at 0.95 it fires until the stick is moved back or lifted.
- [ ] R5: Broadsword: tap, the hull cannons fire while both sticks are in use; tap, they stop. Wasp and Hornet have no switch.
- [ ] R6: Bumblebee: tap, the barrier is up. When it collapses, the switch goes off. A tap above half heat leaves it off, one tap below raises the barrier.
- [ ] R7: room change with the stick at its edge and the switch on: no shot and no barrier for 3 s. A cancelled touch stops driving and firing in the next frame.
- [ ] R8: in rooms 1 to 7 the tank is within 5 px of the centre, and 1280 x 720 px of the room fit in.
- [ ] R9, R10: dragging and double tapping do not move or zoom the page. The hint shows only while upright.

## Playtest questions

| Question | If not, turn first |
| --- | --- |
| Can you aim without firing by accident, and fire without looking at your thumb? | fires from (0.9) |
| Do you see enough of the room, and is the tank large enough? | enlargement, 1.25 to 2 |
| Does tapping the switch feel right, for the barrier and for the hull cannons? | hold instead of tap, for the cannons only |

## Assumptions

| # | Assumption | Alternative |
| --- | --- | --- |
| 1 | Sticks start where the thumb lands (R2) | fixed places: needs a look at the thumb |
| 2 | Group 1 is a switch on all tanks (R5) | hold: the right thumb has to leave the aim |
| 3 | How the tank is confirmed decides about touch controls (R1) | recognising the device: unreliable for laptops with a touchscreen |
| 4 | The first tank is marked from the start, so one touch confirms it (R1) | an extra touch for this tank |
