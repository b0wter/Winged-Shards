# F-02 Local co-op: up to three players on one screen

- **Lane:** normal
- **Depends on:** F-01
- **Status of the design:** agreed in the main points. The user has confirmed the numbers 3 (for now) and 9 at the end of this file, the smaller assumptions there are still open

## Goal

Two or three people play the campaign together on one screen. The decision this adds is **who holds the enemy's attention and who gets behind it**, without either of them standing in the other's line of fire. It is the first test of teamwork, roles and deadly friendly fire from the vision.

## What exists

| Today | Source |
| --- | --- |
| The number of players is fixed to 1 in every scene | `src/scenes/BaseScene.ts:12-14` |
| The gamepad class returns zeros | `src/input/GamePadInput.ts:8-20` |
| Rooms create a keyboard and mouse input for the first player only | `src/scenes/GameplayScene.ts:156` |
| Tank selection for several players: each tank can be taken once. After player 1 has confirmed, nobody else can change (C28). A stick value between -1 and 0 would loop forever in the step to the next tank | `src/scenes/TankSelectionScene.ts:127-153` |
| Six trigger groups, two of them used by the current tanks | `src/entities/Player.ts:107-124` |
| Every campaign room has three start points, 96 px or more apart. All tanks start facing right | `public/maps/campaign_01_room_*.json`, `GameplayScene.ts:241` |
| The bars of a second player overlap the weapons of the first | `src/scenes/GameplayScene.ts:224-227` |
| An exit needs every player that is left | `src/scenes/GameplayScene.ts:352-362` |
| The run ends when no player is left. A destroyed player would be back in the next room with 0 structure, and still stand in rooms visited before, because every room has its own tank objects | `src/scenes/GameplayScene.ts:480-493,269-281` |
| The view is meant to be shared, but is not a clean sum: if one player stands high, the others see over walls too, and tiles lit by one player let the next one see further | `src/scenes/GameplayScene.ts:199-213,458-477` |
| Enemies pick their target with a wrong distance and no real sorting (C19) | `src/ai/DefaultEnemyAi.ts:102-121` |
| Friendly fire works, a browser test covers it | `tests/browser/combat.spec.js` |

## Rules

### Joining and choosing a tank

- **R1** Player 1 always uses keyboard and mouse and is always part of the run. Players 2 and 3 use one gamepad each. The team is formed in the tank selection. Nobody can join later.
- **R2** Pressing A on a gamepad that has no player joins as the next free number, up to 3. This press does nothing else, however long it is held. More gamepads are ignored.
- **R3** A new player starts on the first tank that nobody else has. A and D, or the left stick to the left and right, move the choice by one tank per push. The stick makes a step at 0.5 and has to come back below 0.3, or go over to the other side, before the next one. Tanks of other players are skipped, so each tank exists once per team. At the end of the row the choice stays where it is.
- **R4** Q, E, F or G (as today), or A on the gamepad, confirms the choice. The same again takes it back. A confirmed choice cannot be moved. What one player confirms never affects what the others can do.
- **R5** B on the gamepad, or unplugging it, removes that player from the selection. Players with a higher number move up and keep their tank and gamepad. Whenever somebody leaves, for whatever reason, the confirmations of all others are taken back, also one given in the same frame. So the run never starts because somebody dropped out.
- **R6** The run starts when every player who has joined has confirmed, with the same short delay as today. From that moment on nobody can join, change or leave.

### Gamepad controls

- **R7** Layout, for gamepads the browser reports with the standard layout. Other gamepads are read the same way, and the browser console names them:

  | Control | Does | Keyboard and mouse |
  | --- | --- | --- |
  | Left stick up / down | drive forwards / backwards along the hull | W / S |
  | Left stick left / right | turn the hull | A / D |
  | Right stick | aim | mouse |
  | Right trigger (RT) | trigger group 0 | left button |
  | Left trigger (LT) | trigger group 1 | right button |
  | Right bumper (RB) | trigger group 2 | Q |
  | Left bumper (LB) | trigger group 3 | E |
  | A | trigger group 4 | F |
  | X | trigger group 5 | G |

  The first four groups can be used without taking a thumb off the sticks.
- **R8** The two axes of the left stick count separately. Each has a dead zone. Above it, the input grows evenly and is full from 0.7 on: input = (deflection - 0.2) / (0.7 - 0.2), at most 1. So a round stick pushed diagonally, where each axis reaches about 0.7, gives full speed and full turning at once, like W and D on the keyboard. Half input means half the target speed (F-01 R4) and half the hull rate.
- **R9** The right stick aims in the direction it is pushed, seen on the screen, once it is pushed past its threshold. Below it, the last aim direction stays, even while the hull turns. After entering a room, for the first time or again, the aim is straight ahead of the hull until the stick is used. The aim is always 300 px away from the tank.
- **R10** Triggers count as pressed from their threshold on. Like the mouse buttons, all triggers and buttons act for as long as they are held. R20 has the exception for room changes.

### Losing a gamepad

- **R11** When a gamepad is unplugged during the run, its tank gets no input any more from that frame on: it rolls to a stop (F-01 R5), starts no new salvo (one that is running ends as usual), and keeps its aim. The game goes on. Enemies treat the tank like any other.
- **R12** The first press of any button on a gamepad without a player takes over a tank that has lost its own. This includes the old gamepad after it has been plugged in again. If two tanks are waiting, the lower player number goes first. The button does nothing else until it has been released.
  The gamepad of a player whose tank is destroyed still belongs to that player, so pressing its buttons takes over nothing. Unplugging it sets it free: plugged in again, it can take over a waiting tank like any other. So a gamepad can be handed on deliberately, but not by accident.

### In the room

- **R13** Player 1 starts at the first start point of the room, player 2 at the second, player 3 at the third, all facing right as today. When the team returns to a room, each tank stands where it left it.
- **R14** The team sees what each player left would see alone, added together. Nobody sees more because of where a teammate stands. A destroyed tank sees nothing.
- **R15** Enemies choose their target like this. What they do with a target stays as today, distances are from centre to centre:
  - An enemy **sees** a player when no wall stands between the player's centre and its own centre, nor between the player's centre and the middle of any of its four edges. An edge whose middle touches a wall or is inside one does not count. If its centre has a clear line but an edge that counts does not, it sees the player only **partly**.
  - Without a target, an enemy takes the nearest player it sees.
  - It keeps its target as long as it sees it, and switches only when another player it sees is closer than **half** the distance to the target.
  - When it loses sight of the target, it takes the nearest player it sees. If it sees nobody, it drives to where it last saw the target, as today. If it sees players only partly, it drives towards the nearest of them.
- **R16** The room changes when the centres of all players that count are in the same exit. Everyone counts whose tank is left and has an input device, and at least one player must count. If the last one missing is destroyed or loses the gamepad, the room changes at once.
  An exit works only if at least one of the players in it has been 64 px or more away from it since the team entered the room (from the centre of the tank to the edge of the exit). So the exit through which the team came in does not lead straight back: not after a tiny step, and not because the one who drove ahead is lost. Whoever drives back into it takes along those who waited there.
  If nobody counts (player 1 is destroyed and every tank that is left has lost its gamepad), nothing changes: no exit opens, none becomes usable, and the run goes on. As soon as somebody counts again, the rule applies as usual.
- **R17** Dead is dead. A destroyed tank stays gone for the rest of the run: it does not appear in new rooms, and it is no longer there in rooms visited before (without explosion or wreck). It does not count for anything, and its controls do nothing. The others play on. The run ends when nobody is left, as today.
- **R18** With one player, everything is as F-01 leaves it: controls, start, bars, enemies, exits. This also holds without a gamepad, and in browsers without gamepad support. Only these things are different:
  - The tank selection has a line that invites others to join.
  - The bars no longer fade in and out with the picture of the room.
  - Enemies right next to a wall keep their distance instead of pushing (R15, assumption 10). R19 also applies, but with one player it should hardly ever show.
  - An enemy no longer sees the player along the edge of a wall if the line runs through the wall (R15).
  - A trigger that is held during a room change has to be pressed again, and shots in the air are gone (R20).
  - The way back through the entrance opens only after 64 px instead of after the smallest step (R16). Who waits in it for 3 s gets a text (Feedback, Exit).
- **R19** An enemy never moves more than 16 px into a wall. If its next step would lead further, for example because it slides along a tank, it does not take it and stands still until its way is free. It keeps turning and firing meanwhile. A step that leads back out of the wall is always allowed.
- **R20** Nobody fires into a new room without a new press. Everything that fires a trigger group (trigger, button, mouse button or key) and is held when the team enters a room, for the first time or again, does nothing until it has been released once. This includes the start of the run. Each control counts separately, and the automatic repeat of a held key is not a new press. The same holds for mouse and keyboard when the page loses its focus or is hidden: that is not letting go, so a charge is lost without a shot (F-09 R7).
  What a weapon still had to fire when the room changes is lost, also if it was triggered in the very same frame. It goes on neither in the new room nor after a return. Its ammunition and heat are spent.
  Shots that are in the air when the team leaves a room, its own and those of enemies, are gone too. They do not explode, and they are not there any more after a return ([ADR-003](../architect/ADR-003-projectile-flight.md)).
  Driving and aiming are not affected: sticks act at once, driving keys behave as before F-02.

## Starting values

All values are hypotheses.

| Value | Start | Reason |
| --- | --- | --- |
| Left stick, dead zone per axis | 0.2 | worn sticks rest at up to about 0.15, and driving straight should not need a perfect thumb |
| Left stick, full input from | 0.7 per axis | what a round stick reaches on the diagonal. It also gives full speed on worn sticks that only reach 0.95 |
| Left stick, step in the tank selection | 0.5, ready again below 0.3 | a clear push. The gap keeps a trembling stick from making several steps |
| Way back through the entrance opens from | 64 px | one tank: nobody drives that far by accident |
| Right stick, threshold | 0.5 | a released stick can swing past the centre and must not turn the aim |
| Triggers, pressed from | 0.3 | a light pull |
| Distance of the aim | 300 px | between the distance enemies hold (300 to 400 px) and the range of the bullets (400 px) |
| Enemy switches target below | half the distance | see below |
| Enemies into a wall, at most | 16 px | the route search still finds a way from there, further in it does not (`src/scenes/GameplayScene.ts:150`) |
| Bars start at x | 32 / 662 / 1292 px | 630 px each. The widest plate (one ability, a weapon shown as destroyed) needs about 618 px |

**Aiming.** The hit area of an enemy is a rectangle that turns with it (F-01 R16). With half a bolt added, an enemy that shows its front leaves 3 to 4 degrees to each side at 350 px and about 6 degrees at 200 px. A light fighter seen from the side leaves only 2.5 and 4.5 degrees. For a thumb that is tight, but should be possible. So there still is no aim assist, the playtest decides.

**Why enemies keep their target.** If they always took the nearest player, whoever tries to get behind them would get their attention on the way. With "half the distance", a Bulwark fighting player 1 at 350 px ignores player 2 down to 175 px. That gives a clear role to both, and the reward is large (F-04, How long a fight lasts):

| Weapon | From the front | From behind |
| --- | --- | --- |
| Heavy autocannon | 6.4 s | 0.5 s |
| Multi Laser | 20 s | 5.0 s |

These times, and all numbers of bullets and points per hit in this file, hold for hits at a right angle. Flatter hits do less ([F-04 R12](F-04-armour-per-side.md)).

**The risk that balances it.** Exactly behind the enemy, player 2 stands in player 1's line of fire, and 27 bullets in the front or 14 in the rear destroy a Broadsword. From 200 px, one salvo at the centre of a Bulwark is only enough within about 27 degrees of straight behind (F-04 R1 and R12), so at most about 90 px beside that line. So there is a safe spot, but it is close to the line and has to be driven to.

**Difficulty.** Two or three players meet the same enemies as one. The rooms get easier, which is accepted: rooms and enemies are test material.

## Feedback

- **Tank selection:** one line per player below the tanks, in the player's colour: how to choose, confirm and leave, or "ready". While there is room for more: "Gamepad: press the bottom button (A or cross) to join before the run starts".
- **Whose tank:** the lines on hull and turret and the ring from F-01 have the player's colour, as today.
- **Aim on a gamepad:** there is no mouse pointer, so a small cross (8 px, player colour) shows where the player aims, 300 px from the tank. The ring from F-01 shows where the turret points, at the same distance. Near the edge of the room both come closer: they stay on their line, but never less than 32 px from the edge of the room, where the bars do not cover them. Only the drawing changes, not the aim. The ring of player 1 stays as in F-01.
- **Bars:** with two or more players, a strip in the player's colour (6 px wide, as high as the bars) stands left of each player's bars. The place belongs to the player number and never changes.
- **Destroyed tank:** its bars stay in every room, dimmed to 30 %, with "TANK DESTROYED" over the bar of the structure ([F-04](F-04-armour-per-side.md)).
- **Lost gamepad:** "NO GAMEPAD, PRESS A BUTTON" in the same place.
- **Exit:** while some but not all players that count are in an exit, it shows how many, for example "1 / 2". If all of them have been in it for 3 s without a break and it does not work because nobody has been 64 px away (R16), the same sign says in two lines "DRIVE OUT / AND BACK IN". The 3 s keep it from appearing at every arrival, the two lines keep it on the screen at the exits near the edge.
- **Enemy target:** no sign of its own. Enemies face their target.

## Out of scope

- Recovery, repair or rearming of tanks. The user has ideas for this.
- Joining or leaving during a run, a pause, a second player on the keyboard, player 1 on a gamepad, choosing your own layout, vibration.
- Aim assist, adapting enemies to the number of players, enemies that share targets.
- The defense room: its map is larger than the screen.
- Start directions from the maps. They exist but are not used today.
- Network co-op.

### Size

One feature in three steps that each leave the game playable:

1. **Foundation:** the code is prepared for several players, the game stays the same, except that the bars no longer fade (R18).
2. **Joining:** gamepads, tank selection, start points, bars for everyone, lost gamepads and destroyed tanks (R1 to R13, R17).
3. **Between the players:** shared view, targets of the enemies, exits, enemies at walls (R14 to R16, R19).

R18 holds after every step.

## Acceptance criteria

Gamepads are simulated in the browser tests (`navigator.getGamepads`, standard layout). Tolerances as in F-01: 0.05 s, 2 px, 1 degree.

- [ ] R18: the browser tests for one player pass with the same expectations (only their access to code that has moved may change), without a gamepad and with a browser that has no `navigator.getGamepads`. The bars are where they were, without a strip.
- [ ] R2, R3: A on a gamepad joins as player 2 on the first free tank. Holding A for 1 s does not confirm. A second gamepad becomes player 3, a third one is ignored.
- [ ] R3: holding the stick at -0.7 or at 1 for 1 s moves one step. The step skips tanks of other players. A stick that changes between 0.49 and 0.51 for 20 frames moves one step. After going back to 0.2, the next push moves one more.
- [ ] R4 (C28): after player 1 has confirmed, player 2 can still change and confirm. The run starts only then.
- [ ] R5: when player 2 leaves with B or is unplugged, player 3 becomes player 2 with the same tank, and the run can start without the one who left, once everybody left has confirmed again. If player 1 has confirmed and the gamepad of player 2 is missing for one frame, the run has not started 3 s later, and player 2 can join again with A.
- [ ] R7, R10: each of the six controls fires its trigger group and no other. A trigger at 0.2 does nothing, at 0.35 it fires.
- [ ] R8: the left stick at 0.15 does nothing. Pushed up fully, a Claymore reaches 60 px/s, at 0.45 it reaches 30 px/s. Pushed fully to the side it turns at 60 degrees/s, at 0.45 at 30 degrees/s. With both axes at 0.71 it reaches 60 px/s and turns at 60 degrees/s.
- [ ] R9: right stick down turns the turret to the bottom of the screen. After letting go, the turret keeps this direction while the hull turns by 90 degrees. A push of 0.4 changes nothing. After a room change the turret points forward until the stick is used.
- [ ] Aim near the edge: with player 2's tank at x = 1760 aiming right, cross and ring are at x = 1888. At y = 900 aiming down, they are at y = 992. Aiming diagonally into a corner, the direction from the tank to the cross still is the aim.
- [ ] R11: a gamepad that disappears while stick and trigger are held: a Claymore at full speed stands still after 0.6 s, and no new salvo starts.
- [ ] R12: a button on another gamepad, or on the same one plugged in again, takes over the tank without firing. With three players, player 2 destroyed and player 3 without a gamepad: a button on player 2's gamepad changes nothing. After it has been unplugged and plugged in again, a button takes over player 3's tank.
- [ ] R13: in all seven campaign rooms three tanks start at least 90 px apart, and each can drive away.
- [ ] R14: with two players at different heights in room 3, the lit tiles are exactly the tiles each of them lights alone, added together.
- [ ] R15: an enemy with player 1 at 350 px keeps facing player 1 while player 2 stands at 200 px, and turns to player 2 at 170 px. It then stays with player 2 at 200 px. When its target goes behind a wall, it turns to the other player.
- [ ] R15, enemies next to a wall (QA-01-r3-1): room 5, Wasp at (1866, 526), light fighters at (1856, 480) and (1856, 572) (before F-01 R17: Wasp at (1856, 526), fighters at y = 470 and 580), the Wasp cannot be destroyed and does not fire. Driving to the left, it is at least 70 px away from its starting point within 5 s (calculated about 2 s, including half a turn; not measured).
- [ ] R19: player 1's tank stands next to a long wall, and a light fighter on its way to player 2 slides along it towards the wall. In no frame is the fighter more than 16 px inside the wall (tolerance 1 px). When player 1 drives away, the fighter moves on towards player 2.
- [ ] R16: one of two players in the exit for 3 s changes nothing and shows "1 / 2". With both in it, the room changes. If player 2 is destroyed or has no gamepad, player 1 alone is enough. With player 1 destroyed and player 2 without a gamepad in the exit, the room does not change and the run goes on. It changes once a gamepad has taken over the tank. Three tanks fit into every exit at the same time.
- [ ] R16, entrance, in room 2: player 1 drives 100 px out of the entrance, players 2 and 3 stay in it. When player 1 is destroyed, the room has not changed 3 s later. The same when player 2 drives ahead and loses the gamepad while the others wait. If player 1 comes back into the entrance instead, the room changes. With one player: 40 px out (from the edge of the exit to the centre of the tank) and back in changes nothing, 80 px out and back in changes the room.
- [ ] Closed entrance (QA-02-r2-1): one player who stays at the start point of room 4 sees no text after 2 s and "DRIVE OUT / AND BACK IN" after 3.5 s. It disappears when the tank leaves the entrance. With two players, one of them outside, the sign shows "1 / 2". When that one is destroyed, the text appears 3 s later. At the two exits of room 1 it is completely on the screen.
- [ ] R20, held triggers: player 1 (Broadsword) holds both mouse buttons, player 2 (Claymore) RT, LT and the left stick up, while the room changes to room 2. Held for 8 s more (longer than any cooldown), neither fires, nobody loses a point, and player 2's tank drives. After letting go and pressing again, both fire. The same on returning to room 1. A key of a trigger group that is held and keeps sending repeated `keydown` events triggers nothing.
- [ ] R20, running salvo: a heavy autocannon triggered 0.2 s before the room change, and one triggered in the very frame of the change, fire nothing more: not in the new room, and not within 3 s after returning.
- [ ] R17: player 2 is destroyed in room 2. Room 3, and room 1 on return, contain only player 1's tank. Player 2's bars are dimmed in all of them. When player 1 is destroyed too, the defeat screen follows. The same works with player 1 destroyed first.
- [ ] F-01 R12 with a real second player: a bullet takes 6.2 points from the side of an unshielded teammate that it hits, in the rear as in the front.
- [ ] The bars of three players do not overlap and stay on the screen, also with weapons shown as destroyed.
- [ ] Two players, one of them on a simulated gamepad, play from room 1 to room 2 without errors in the browser.

## Playtest questions

Two people, keyboard and mouse plus one gamepad, in Firefox. One takes the Claymore, the other the Wasp, through rooms 1 and 2, then swap.

**Before you start: open the game as `http://localhost:8000` or over `https`.** Firefox offers gamepads only there. Opened from another computer as `http://<server>:8000`, the game sees no gamepad at all, and pressing A does nothing. That is a rule of the browser, not a fault of the game. From another computer, a tunnel helps: `ssh -L 8000:localhost:8000 <server>`, then open `http://localhost:8000` there.

**In the tank selection, player 2 presses A first, then player 1 confirms.** Otherwise the run starts with one tank. Nobody can join later, only reloading the page helps.

**First, what only a real gamepad can show** (2 minutes):

| Question | If not |
| --- | --- |
| Does every control do what the table in R7 says? | note the name of the gamepad from the browser console. The layout depends on browser and model |
| Does the tank stand still when you let go, and drive straight when you want it to? | dead zone of the left stick, 0.2 to 0.3 |
| Can you steer finely enough, and drive and turn at the same time as well as on the keyboard? | full input of the left stick, from 0.7 to 0.85: finer, but slower on the diagonal |
| Does it feel right that the left stick steers along the hull: up is forwards, down is reverse? | the user's idea: a bumper each for forwards and reverse, RB and LB, and the left stick only turns the hull. A bumper only knows full speed or nothing. Its trigger groups (2 and 3, not used by any tank today) would need other buttons |
| Does the aim stay where it was when you let go? | threshold of the right stick, 0.5 to 0.7 |
| Unplug it during a fight and plug it in again: is it clear what to do? | text and place of the message, then a pause instead of R11 |

**Then the game:**

| Question | If not, turn first |
| --- | --- |
| Can you hit on the gamepad about as well as with the mouse? | nothing to turn yet: the next step would be a small aim assist of about 3 degrees, only for gamepads. Not larger hit areas, they would bring back hits that look like misses |
| Did one of you keep the Bulwark busy while the other got behind it, and did you talk about it? | the switch distance: a third instead of half |
| Did friendly fire make you mind the line of fire, without constantly getting in each other's way? | friendly fire factor, see F-01 |
| Right after entering a room you stand in a row, one behind the other. Did nobody hit a teammate there? | the start direction: facing into the room (upwards in rooms 2 to 5), so that nobody stands in the line of fire |
| Drive into the next room with W held: does the tank do what you expect? | held driving keys act at once, like the sticks |
| Do you always know which tank is yours, and why the exit does not open? | width of the lines on the tank, then the size of the exit text |
| Does it run as smoothly with two players as with one? | how often the view is calculated (every 333 ms) |

Three players can only be tested with simulated gamepads for now, unless there is a second gamepad. Whether three tanks have enough space in the rooms and exits stays open until then.

## Assumptions to confirm

Decided without the user, chosen so that they are easy to change.

| # | Assumption | Alternative and what it affects |
| --- | --- | --- |
| 1 | Player 1 always has keyboard and mouse (R1) | everyone chooses a device: tank selection only |
| 2 | Joining only in the tank selection (R1, R2). The run starts as soon as everybody who has joined has confirmed, even if somebody else still wanted to join (R6) | joining in every room: needs a tank choice during the run. Or a countdown of a few seconds in which A still joins: makes every start slower, also with one player |
| 4 | The turret keeps its direction in the room when the stick is let go (R9) | it returns to straight ahead |
| 5 | A lost gamepad does not stop the game, and its tank does not hold up the team at the exit (R11, R16). In the corridor of room 5 (64 px wide) such a tank blocks the way to room 6. That is accepted: it is the only such place, any gamepad without a player can take the tank over, and the way back stays open | pause until a gamepad is back: fairer because dead is dead, but there is no pause yet. Or tanks that can be pushed (C6 in the backlog) |
| 6 | A destroyed player watches until the run ends (R17) | depends on the ideas for recovery that the user will share |
| 7 | Enemies keep their target until somebody is twice as close (R15) | always the nearest, or whoever does the most damage |
| 8 | Every tank once per team (R3, as today) | the same tank twice |
| 10 | Enemies right next to a wall keep their distance instead of pushing, also with one player (R15). In an inner corner, one enemy can still lock in a tank that cannot fire. That is accepted for now | enemies make way for any tank they touch: also solves the corner, but needs a new behaviour, and enemies could be pushed around |
| 11 | The gamepad of a destroyed player takes over a waiting tank only after it has been unplugged and plugged in again (R12) | the first press is enough: quicker, but a destroyed player can take a teammate's tank by accident while that teammate is reconnecting |
| 12 | A trigger held during a room change has to be pressed again, also with one player (R20) | no friendly fire for some seconds after entering: also covers new presses, but softens the deadly friendly fire |
| 13 | The team still starts in a row, one behind the other (R13). Who presses the trigger anew there is responsible for the shot | tanks start facing into the room: nobody stands in the line of fire, but the start changes for one player too |
| 14 | The entrance leads back only when somebody drives back into it, after having been 64 px away (R16) | everybody has to have left it: a scout who comes back could not take along those who waited |
| 15 | When somebody leaves the tank selection, everybody else confirms again (R5) | a lost gamepad keeps its place for a few seconds: no second press, but the others wait for somebody who may be gone |

**Decided by the user on 27 Dec 2026:**

- number 3, for now: the stick steers like the keyboard, up is forwards along the hull (R7). The user has to test it and might want the bumpers for forwards and reverse (Playtest questions);
- number 9: the number of enemies does not depend on the number of players.
