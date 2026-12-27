# F-02 Local co-op: up to three players on one screen

- **Lane:** normal
- **Depends on:** F-01
- **Status of the design:** draft. Buildable as it is, on the assumptions at the end of this file, which the user has not confirmed yet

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
- **R3** A new player starts on the first tank that nobody else has. A and D, or the left stick to the left and right, move the choice by one tank per push. The stick has to come back below the threshold before the next step. Tanks of other players are skipped, so each tank exists once per team. At the end of the row the choice stays where it is.
- **R4** Q, E, F or G (as today), or A on the gamepad, confirms the choice. The same again takes it back. A confirmed choice cannot be moved. What one player confirms never affects what the others can do.
- **R5** B on the gamepad, or unplugging it, removes that player from the selection. Players with a higher number move up and keep their tank and gamepad.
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
- **R8** The two axes of the left stick count separately. Each has a dead zone. Above it, the input grows evenly from 0 to full: input = (deflection - dead zone) / (1 - dead zone). Half input means half the target speed (F-01 R4) and half the hull rate.
- **R9** The right stick aims in the direction it is pushed, seen on the screen, once it is pushed past its threshold. Below it, the last aim direction stays, even while the hull turns. After entering a room, for the first time or again, the aim is straight ahead of the hull until the stick is used. The aim is always 300 px away from the tank.
- **R10** Triggers count as pressed from their threshold on. Like the mouse buttons, all triggers and buttons act for as long as they are held.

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
- **R16** The room changes when the centres of all players that count are in the same exit. Everyone counts whose tank is left and has an input device, and at least one player must count. If the last one missing is destroyed or loses the gamepad, the room changes at once. As today, the exit through which the team came in works only after somebody has left it.
  If nobody counts (player 1 is destroyed and every tank that is left has lost its gamepad), nothing changes: no exit opens, none becomes usable, and the run goes on. As soon as somebody counts again, the rule applies as usual.
- **R17** Dead is dead. A destroyed tank stays gone for the rest of the run: it does not appear in new rooms, and it is no longer there in rooms visited before (without explosion or wreck). It does not count for anything, and its controls do nothing. The others play on. The run ends when nobody is left, as today.
- **R18** With one player, everything is as F-01 leaves it: controls, start, bars, enemies, exits. This also holds without a gamepad, and in browsers without gamepad support. Only three things look different:
  - The tank selection has a line that invites others to join.
  - The bars no longer fade in and out with the picture of the room.
  - Enemies right next to a wall keep their distance instead of pushing (R15, assumption 10). R19 also applies, but with one player it should hardly ever show.
- **R19** An enemy never moves more than 16 px into a wall. If its next step would lead further, for example because it slides along a tank, it does not take it and stands still until its way is free. It keeps turning and firing meanwhile. A step that leads back out of the wall is always allowed.

## Starting values

All values are hypotheses.

| Value | Start | Reason |
| --- | --- | --- |
| Left stick, dead zone per axis | 0.2 | worn sticks rest at up to about 0.15, and driving straight should not need a perfect thumb |
| Left stick, step in the tank selection | 0.5 | a clear push |
| Right stick, threshold | 0.5 | a released stick can swing past the centre and must not turn the aim |
| Triggers, pressed from | 0.3 | a light pull |
| Distance of the aim | 300 px | between the distance enemies hold (300 to 400 px) and the range of the bullets (400 px) |
| Enemy switches target below | half the distance | see below |
| Enemies into a wall, at most | 16 px | the route search still finds a way from there, further in it does not (`src/scenes/GameplayScene.ts:150`) |
| Bars start at x | 32 / 662 / 1292 px | 630 px each. The widest plate (one ability, a weapon shown as destroyed) needs about 618 px |

**Aiming.** An enemy is 64 px wide. At 350 px that is 5 degrees to each side, which a thumb can hold. So there is no aim assist yet.

**Why enemies keep their target.** If they always took the nearest player, whoever tries to get behind them would get their attention on the way. With "half the distance", a Bulwark fighting player 1 at 350 px ignores player 2 down to 175 px. That gives a clear role to both, and the reward is large (F-01, Bulwark):

| Weapon | From the front | From behind |
| --- | --- | --- |
| Heavy autocannon | 6.4 s | 0.5 s |
| Multi Laser | 20 s | 6.9 s |

**The risk that balances it.** Exactly behind the enemy, player 2 stands in player 1's line of fire, and 27 bullets in the front or 14 in the rear destroy a Broadsword. The rear arc begins at 135 degrees: there, 200 px from the enemy, player 2 is 141 px beside that line. So there is a safe spot, and it has to be driven to.

**Difficulty.** Two or three players meet the same enemies as one. The rooms get easier, which is accepted: rooms and enemies are test material.

## Feedback

- **Tank selection:** one line per player below the tanks, in the player's colour: how to choose, confirm and leave, or "ready". While there is room for more: "Gamepad: press the bottom button (A or cross) to join".
- **Whose tank:** the lines on hull and turret and the ring from F-01 have the player's colour, as today.
- **Aim on a gamepad:** there is no mouse pointer, so a small cross (8 px, player colour) shows where the player aims, 300 px from the tank. The ring from F-01 shows where the turret points, at the same distance.
- **Bars:** with two or more players, a strip in the player's colour (6 px wide, as high as the bars) stands left of each player's bars. The place belongs to the player number and never changes.
- **Destroyed tank:** its bars stay in every room, dimmed to 30 %, with "TANK DESTROYED" across them.
- **Lost gamepad:** "NO GAMEPAD, PRESS A BUTTON" across the bars.
- **Exit:** while some but not all players that count are in an exit, it shows how many, for example "1 / 2".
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
- [ ] R3: holding the stick at -0.7 or at 1 for 1 s moves one step. The step skips tanks of other players.
- [ ] R4 (C28): after player 1 has confirmed, player 2 can still change and confirm. The run starts only then.
- [ ] R5: when player 2 leaves with B or is unplugged, player 3 becomes player 2 with the same tank, and the run can start without the one who left.
- [ ] R7, R10: each of the six controls fires its trigger group and no other. A trigger at 0.2 does nothing, at 0.35 it fires.
- [ ] R8: the left stick at 0.15 does nothing. Pushed up fully, a Claymore reaches 60 px/s, at 0.6 it reaches 30 px/s. Pushed fully to the side it turns at 60 degrees/s, at 0.6 at 30 degrees/s.
- [ ] R9: right stick down turns the turret to the bottom of the screen. After letting go, the turret keeps this direction while the hull turns by 90 degrees. A push of 0.4 changes nothing. After a room change the turret points forward until the stick is used.
- [ ] R11: a gamepad that disappears while stick and trigger are held: a Claymore at full speed stands still after 0.6 s, and no new salvo starts.
- [ ] R12: a button on another gamepad, or on the same one plugged in again, takes over the tank without firing. With three players, player 2 destroyed and player 3 without a gamepad: a button on player 2's gamepad changes nothing. After it has been unplugged and plugged in again, a button takes over player 3's tank.
- [ ] R13: in all seven campaign rooms three tanks start at least 90 px apart, and each can drive away.
- [ ] R14: with two players at different heights in room 3, the lit tiles are exactly the tiles each of them lights alone, added together.
- [ ] R15: an enemy with player 1 at 350 px keeps facing player 1 while player 2 stands at 200 px, and turns to player 2 at 170 px. It then stays with player 2 at 200 px. When its target goes behind a wall, it turns to the other player.
- [ ] R15, enemies next to a wall (QA-01-r3-1): room 5, Wasp at (1856, 526), light fighters at (1856, 470) and (1856, 580), the Wasp cannot be destroyed and does not fire. Driving to the left, it is at least 70 px away from its starting point within 5 s (calculated about 2 s, including half a turn; not measured).
- [ ] R19: player 1's tank stands next to a long wall, and a light fighter on its way to player 2 slides along it towards the wall. In no frame is the fighter more than 16 px inside the wall (tolerance 1 px). When player 1 drives away, the fighter moves on towards player 2.
- [ ] R16: one of two players in the exit for 3 s changes nothing and shows "1 / 2". With both in it, the room changes. If player 2 is destroyed or has no gamepad, player 1 alone is enough. With player 1 destroyed and player 2 without a gamepad in the exit, the room does not change and the run goes on. It changes once a gamepad has taken over the tank. Three tanks fit into every exit at the same time.
- [ ] R17: player 2 is destroyed in room 2. Room 3, and room 1 on return, contain only player 1's tank. Player 2's bars are dimmed in all of them. When player 1 is destroyed too, the defeat screen follows. The same works with player 1 destroyed first.
- [ ] F-01 R12 with a real second player: a bullet takes 6.2 hull from an unshielded teammate in the front and 12.4 in the rear.
- [ ] The bars of three players do not overlap and stay on the screen, also with weapons shown as destroyed.
- [ ] Two players, one of them on a simulated gamepad, play from room 1 to room 2 without errors in the browser.

## Playtest questions

Two people, keyboard and mouse plus one gamepad, in Firefox. One takes the Claymore, the other the Wasp, through rooms 1 and 2, then swap.

**Before you start: open the game as `http://localhost:8000` or over `https`.** Firefox offers gamepads only there. Opened from another computer as `http://<server>:8000`, the game sees no gamepad at all, and pressing A does nothing. That is a rule of the browser, not a fault of the game. From another computer, a tunnel helps: `ssh -L 8000:localhost:8000 <server>`, then open `http://localhost:8000` there.

**First, what only a real gamepad can show** (2 minutes):

| Question | If not |
| --- | --- |
| Does every control do what the table in R7 says? | note the name of the gamepad from the browser console. The layout depends on browser and model |
| Does the tank stand still when you let go, and drive straight when you want it to? | dead zone of the left stick, 0.2 to 0.3 |
| Does the aim stay where it was when you let go? | threshold of the right stick, 0.5 to 0.7 |
| Unplug it during a fight and plug it in again: is it clear what to do? | text and place of the message, then a pause instead of R11 |

**Then the game:**

| Question | If not, turn first |
| --- | --- |
| Can you hit on the gamepad about as well as with the mouse? | nothing to turn yet: the next step would be a small aim assist, a few degrees |
| Did one of you keep the Bulwark busy while the other got behind it, and did you talk about it? | the switch distance: a third instead of half |
| Did friendly fire make you mind the line of fire, without constantly getting in each other's way? | friendly fire factor, see F-01 |
| Do you always know which tank is yours, and why the exit does not open? | width of the lines on the tank, then the size of the exit text |
| Does it run as smoothly with two players as with one? | how often the view is calculated (every 333 ms) |

Three players can only be tested with simulated gamepads for now, unless there is a second gamepad. Whether three tanks have enough space in the rooms and exits stays open until then.

## Assumptions to confirm

Decided without the user, chosen so that they are easy to change.

| # | Assumption | Alternative and what it affects |
| --- | --- | --- |
| 1 | Player 1 always has keyboard and mouse (R1) | everyone chooses a device: tank selection only |
| 2 | Joining only in the tank selection (R1, R2) | joining in every room: needs a tank choice during the run |
| 3 | The stick steers like the keyboard: up is forwards along the hull (R7) | up is up on the screen: easier to learn, but reversing would need a button, and run or reverse is the core of F-01 |
| 4 | The turret keeps its direction in the room when the stick is let go (R9) | it returns to straight ahead |
| 5 | A lost gamepad does not stop the game, and its tank does not hold up the team at the exit (R11, R16) | pause until a gamepad is back: fairer because dead is dead, but there is no pause yet |
| 6 | A destroyed player watches until the run ends (R17) | depends on the ideas for recovery that the user will share |
| 7 | Enemies keep their target until somebody is twice as close (R15) | always the nearest, or whoever does the most damage |
| 8 | Every tank once per team (R3, as today) | the same tank twice |
| 9 | The number of enemies does not depend on the number of players | more enemies per player: maps |
| 10 | Enemies right next to a wall keep their distance instead of pushing, also with one player (R15). In an inner corner, one enemy can still lock in a tank that cannot fire. That is accepted for now | enemies make way for any tank they touch: also solves the corner, but needs a new behaviour, and enemies could be pushed around |
| 11 | The gamepad of a destroyed player takes over a waiting tank only after it has been unplugged and plugged in again (R12) | the first press is enough: quicker, but a destroyed player can take a teammate's tank by accident while that teammate is reconnecting |
