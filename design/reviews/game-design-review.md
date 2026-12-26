# Game design review: Winged Shards

- Date: 2026-12-26
- Scope: the working tree on `master` including uncommitted changes: templates, combat rules, AI, HUD code and the map JSON. IDs with C refer to `code-review.md`, IDs with A to `architecture-review.md`. Costs (S, M, L) come from `potential-review.md` unless marked as my estimate.
- Method: reading and arithmetic. The game was not run. Statements marked **hypothesis** concern feel or behaviour in play and need a playtest.
- Decided by the user: the double update (C1) is a mistake and will be fixed. The ammo refill (C2) is also a mistake: a room change keeps every tank in exactly the state it is in. Open: the values after the C1 fix (6a) and campaign or defense first (6b).

## Verdict

The combat model is worth building on: three defence layers, damage types, heat and hull-mounted against turret-mounted weapons can produce good decisions. Today they rarely do. Each tank carries one damage type, there is one enemy, heat limits only one of five tanks, and most ammo cannot run out. Rooms ask for nothing and give nothing, so there is no reason to fight and no end to reach.

The next step is not more systems. Fix the combat bugs, give rooms a goal and a reward, then add two enemy roles that make the existing damage types matter. Do this in the campaign and build defense mode on top of it later. Because state now carries over, a way to recover ammo and hull has to arrive together with the C2 fix.

## 1. The game as it plays today

**Loop:** choose one of six fixed tanks, drive through rooms of 4 to 7 identical fighters, die or stop playing. The campaign holds 42 fighters. The shortest way to the last room (1, 2, 3, 7) passes 24 of them, and no rule stops the player from driving past.

| Decision | Real today? | Why |
|---|---|---|
| Which tank | yes | Speed, layers and weapons differ clearly. It is also the only loadout decision, because prefits are fixed. |
| Where to stand | partly | Range and walls matter. Bugs C3 and C4 blur it. |
| Where to point the hull | yes, on two tanks | Broadsword and Claymore carry their second weapon group in the hull. Aiming it means driving towards or away from the target, which conflicts with strafing. This is the best tension in the game. |
| Which weapon to fire | no | No prefit lets the player choose between damage types, and nothing discourages holding both buttons. |
| When to stop firing | Wasp only | See heat in section 3. |
| Which enemy first | no | All enemies are the same. |
| Fight or leave | no | Leaving is free and fighting pays nothing. |
| Push on or recover | false choice | Shields refill for free by waiting. Hull never returns. |

**Missing for a complete loop:** a condition to finish a room, a reward that changes the next room, an end, and a restart that does not feel like a crash (A3).

## 2. Strengths and weaknesses by system

| System | Strength | Weakness |
|---|---|---|
| Loadout and hardpoints | Size, type, position and trigger group are a full loadout grammar. Hull against turret mounting creates a real trade-off. | No player choice. Size and type are not checked. Two heat exchangers on the Bumblebee cool a weapon that makes no heat. |
| Damage and layers | Shield / hull / structure multipliers are clear: physical 0.66 / 1.25 / 1.00, energy 1.25 / 0.66 / 1.00, explosion 0.80 / 1.00 / 1.25 (`DamageType.ts:6-20`). Damage carries over cleanly since today's fix. | The player cannot switch type in a fight, so the multipliers only matter when choosing a tank. All enemy damage is energy. |
| Structure damage | Each hit on structure can destroy equipment with a chance of damage / maximum (`Player.ts:150-163`). Over a full structure bar this adds up to about one lost item: dramatic. | No repair, and it can take the only weapon (Wasp, Hornet, Bumblebee), which leaves the player helpless. |
| Heat | A hard limit (no shot without budget) is easy to understand. | Irrelevant for ballistic and missile tanks. A refused shot gives no signal (`Player.ts:68`). |
| Ammo | Per-trigger counting is simple. | Autocannon tanks carry about eleven times what the campaign needs, the missile tank too little. |
| Weapons | Distinct rhythms: salvo, stream, cone, homing. | Autocannons beat most lasers in damage per heat by a factor of 5 to 9. Several unused weapons would be strictly better than the used ones. |
| Tanks | Clear differences in speed and layers. | The test tank is first in the list (`PrefitTanks.ts:91`) and trivialises the game. Shield tanks start with no shield (C12). |
| Enemies | One readable behaviour, holds a band of 300 to 400 px. | One role, no telegraph, no group behaviour. It stands still in its band and does not lead its aim. |
| Rooms and encounters | Short, one screen each, with branches. | All exits open from the start, little difficulty curve. Rooms 4, 5 and 6 are detours without a reward. |
| Line of sight and height | Fog plus the question marks for lost enemies support tactical play. | Height changes only the view and is flat in most rooms, so it is not a decision. |
| HUD and feedback | Own layers, heat and ammo have numbers, cooldowns have bars. | Damage dealt, enemy hull and structure, refused shots and empty magazines are nearly invisible. Bolts vanish on impact without an effect (`Projectile.ts:148-151`). No sound. C9 can hide the HUD. |

## 3. Balance arithmetic

### Formulas

- Cycle = cooldown + initial delay + (shots - 1) x delay (`Weapon.ts:45`). Checked against game time, so **C1 does not change fire rates**.
- Raw per trigger = shots x projectiles x damage. Sustained DPS = raw / cycle.
- Heat-limited DPS = DPS x min(1, cooling / heat per second).
- Raw damage needed for a layer = points / multiplier.
- Ammo falls by one per **trigger**, not per projectile (`Weapon.ts:173`).
- Enemies fire at half rate: `cooldownModifier = 2` (`Weapon.ts:125`).

All figures assume full accuracy and ignore flight time and frame rounding.

**What C1 doubles:** hull turning, shield recharge, player cooling, enemy turning and enemy cooling. **Not affected:** movement speed, cooldowns, projectiles and missile turning.

### Weapons

Source: `templates/Weapons.ts` (line in brackets), `Projectiles.ts`, `Missiles.ts`. P, E, X, H are physical, energy, explosion, heat.

| Weapon | Size | Raw per trigger | Cycle | Raw DPS | Heat/s | Raw per heat | Triggers | Total raw |
|---|---|---|---|---|---|---|---|---|
| Light Laser (8) | S | 20 E | 333 ms | 60 | 12 | 5 | no limit | |
| Triple Tap (25), unused | S | 60 E | 794 ms | 76 | 15.1 | 5 | no limit | |
| Multi Laser (42) | M | 60 E | 666 ms | 90 | 22.5 | 4 | no limit | |
| Laser Shotgun (68), all 5 pellets | M | 100 E | 666 ms | 150 | 15 | 10 | no limit | |
| Laser Shotgun, 1 pellet at range | M | 20 E | 666 ms | 30 | 15 | 2 | no limit | |
| Fusion Master (85), unused | S | 200 E + 50 H | 4000 ms | 63 | 12.5 | 5 | no limit | |
| Boom (102), unused | M | 135 P | 1520 ms | 89 | 0.7 | 135 | 50 | 6,750 |
| Revolver (121), unused | M | 45 P | 4.6 s for 6 | 59 (burst 225) | 6.5 | 9 | 36 | 1,620 |
| AC5 light (142) | S | 75 P | 3700 ms | 20 | 0.5 | 37.5 | 200 | 15,000 |
| AC medium (161) | M | 150 P | 4860 ms | 31 | 1.0 | 30 | 100 | 15,000 |
| AC heavy (174) | L | 300 P | 6070 ms | 49 | 2.0 | 25 | 35 | 10,500 |
| SML-1 (187) | S | 5 P + 20 X + 5 H | 1500 ms | 20 | 0 | no heat | 36 | 1,080 |
| SML-4H (206), unused | S | 4 missiles, 120 | 1500 ms | 80 | 0 | no heat | 15 | 1,800 |
| SML-3D (225), unused | S | 3 missiles, 90 | 1500 ms | 60 | 0 | no heat | 15 | 1,350 |
| Test laser (60) | M | 60 E | 100 ms | 600 | 0 | no heat | no limit | |

The pellets of the Laser Shotgun are 15 degrees apart. Against a 64 px target all five hit up to about 125 px, three up to about 200 px, and one beyond that. Its reach ends at about 360 px centre to centre, inside the enemy's band of 300 to 400 px.

### The light fighter

40 shield, 20 hull, 10 structure, 175 px/s (`templates/Enemies.ts:47-50`). Raw damage needed per layer:

| Type | Shield | Hull | Structure | Total | Projectiles |
|---|---|---|---|---|---|
| Energy | 32.0 | 30.3 | 10.0 | 72.3 | 4 bolts |
| Physical | 60.6 | 16.0 | 10.0 | 86.6 | 6 bullets |
| SML-1 | 2.0 missiles | 0.7 | 0.3 | 3.1 | 4 missiles |

Fighter output: 20 energy every 666 ms, so **30 raw DPS**. That is 37.5/s against shield, 19.8/s against hull and 30/s against structure. It makes 6 heat/s and cools 10, so heat never limits it.

### Tanks: damage

"Written" is the template value, "in effect" includes C1. Kill time runs from the first to the last shot.

| Tank | Raw DPS before heat | Heat/s | Cooling written / in effect | DPS after heat, written / in effect | Kill time, one fighter |
|---|---|---|---|---|---|
| Broadsword | 90 | 3.1 | 5 / 10 | 90 / 90 | 0.15 s |
| Claymore | 111 | 4.0 | 7 / 14 | 111 / 111 | 0.15 s |
| Wasp | 90 | 22.5 | 4 / 8 | **16 / 32** | 0.67 s |
| Bumblebee | 20 | 0 | 18 / 36 | 20 / 20 | 4.5 s |
| Hornet, 5 pellets | 150 | 15 | 11 / 22 | 110 / 150 | one trigger |
| Hornet, 1 pellet | 30 | 15 | 11 / 22 | 22 / 30 | 2.0 s |

As written, the Wasp opens with four triggers in about 2.5 s (two kills), then gets one every 3.75 s. In effect it is one every 1.9 s. Seven fighters take it about 40 s as written and 20 s in effect. The Broadsword needs about 6 s for the same seven at full accuracy.

### Tanks: survivability

Raw damage a tank absorbs with full layers (`Tanks.ts:13-14, 36-37, 80-81, 103-104, 128-129`; 100 shield per small generator, `ShieldGenerators.ts:11`). In brackets: with an empty shield, as at the start of a run (C12).

| Tank | Shield / hull / structure | Against energy | Against physical | Time against one fighter |
|---|---|---|---|---|
| Broadsword | 0 / 100 / 50 | 202 | 130 | 6.7 s |
| Claymore | 0 / 140 / 70 | 282 | 182 | 9.4 s |
| Wasp | 200 / 50 / 35 | 271 (111) | 378 | 9.0 s (3.7 s) |
| Bumblebee | 200 / 65 / 50 | 309 (149) | 405 | 10.3 s (4.9 s) |
| Hornet | 100 / 100 / 35 | 267 (187) | 267 | 8.9 s (6.2 s) |

- Divide by the number of attackers: against all four fighters of room 1 a Broadsword lasts 1.7 s if every shot hits.
- Two small generators give 4 shield/s as written and 8 in effect. That cancels 11 % or 21 % of one fighter. A full recharge takes 50 s or 25 s.
- Since only shield returns, a Broadsword can take about 10 bolts in the **whole campaign**. A tank with two generators can absorb 160 raw damage again after every pause.

**Dodging:** bolts fly at 400 px/s and are aimed at the current position (`Enemy.ts:116-124`). From 350 px a bolt needs about 0.77 s, and moving 37 to 44 px sideways avoids it. That takes 48 to 57 px/s, and the slowest tank drives 60. A steady strafe should therefore dodge almost everything from inside the enemy's preferred band (**hypothesis**). C4 hides this today by pulling enemies in close.

### Outliers and dominant choices

1. **Heat is a rule for one tank.** Broadsword, Claymore and Bumblebee never reach their limit, even with written values. In effect the Hornet does not either.
2. **Heavy autocannon.** One salvo of 20 bullets holds enough damage for 3.3 fighters, costs 12 heat and reaches about 445 px. For killing speed, Broadsword and Claymore dominate.
3. **Autocannon ammo is decorative.** Broadsword and Claymore each carry 40,500 raw damage. The campaign needs about 3,640.
4. **Bumblebee is the opposite.** 36 missiles kill at most 9 fighters, at 20 DPS and with no second weapon. Only the refill bug keeps it going.
5. **SML-4H replaces SML-1 outright:** same slot and heat, four times the DPS, more total damage. Five of them on a Bumblebee would give 400 DPS without heat. Do not hand it out unchanged.
6. **Boom** nearly matches the Multi Laser in DPS at 3 % of its heat.
7. **Waiting is the best defence** for shield tanks: free, safe and dull.
8. **Fixing C4 will hurt the Hornet.** Fighters would back off at 175 px/s and the Hornet drives 80, so it could never reach its three-pellet range in the open. The fix needs a slower retreat speed (spec B).

## 4. Possibilities

| Direction | Decision it adds | Interaction with existing systems | Smallest version worth a playtest | Cost |
|---|---|---|---|---|
| **Campaign with goal and reward** | Repair or rearm? Take a detour or finish? | Gives ammo, hull and lost equipment a price | Locked exits, one service per cleared room, an end after room 7 | S to M, plus C2/A1 |
| **Enemy roles** | Which target first, with which weapon? | Uses damage types, layers and range | Two templates and mixed prefits | S, after C4 and C11 |
| **Unused weapons** | Which button now? | Makes heat and damage type a choice within a fight | Triple Tap on the Broadsword as second damage type | S |
| **Sound and feedback** | None, but makes all others readable | Hits, refused shots, incoming fire | Six cues: fire, hit on shield, hit on hull, refused shot, equipment lost, room clear | S |
| **Abilities** | When to spend heat on survival? | Competes with weapons for heat | One dash or shield pulse on its own key | S for the base, S each |
| **Defense mode** | Where to stand, when to spend ammo? | Reuses roles and service between waves | One map, 5 waves, the driller as objective | M to L |
| **Height as a rule** | Hold the high ground or keep moving? | Range and vision | Longer weapon range from higher ground, tested in room 4 only | M |
| **Local co-op** | Who draws fire, who carries which damage type? | Mixed damage types across tanks; exits already need all players | Two players in the finished campaign | M, after A1 and A10 |
| **Loadout and economy** | What do I give up for this weapon? | Needs heat, ammo and types to matter first | Swap one item between rooms, no currency | L now; a simple screen is M after C2 and A1 |

Notes:
- **Defense map:** the driller is at (1600, 928) and all three spawners are to the east, within 544 px of each other vertically. One position probably covers all of them, so the map may not yet ask where to stand (**hypothesis**). In a straight line fighters need about 7 s from the nearest spawners to the driller, a Broadsword 18 s for the same distance.
- **Economy:** too early. With today's numbers a shop would mainly help players find the dominant choices faster.
- **Height:** keep it out until rooms are designed around it. Most are flat.

## 5. Recommendation

| Priority | Item | Cost |
|---|---|---|
| 0 | Correct combat: C3, C5, C7, C8, then C1 with the values in 6a, C4 with a retreat speed, C6, C11, C12. Remove the test tank from the selection or move it last. | as in the engineering reviews |
| 1 | **One tank per run (C2, A1) together with room clear, field service and an end** (spec A) | S to M on top of C2/A1 |
| 2 | **Two enemy roles and mixed prefits** (spec B) | S, my estimate: S to M with the telegraph |
| 3 | Sound and feedback (six cues, plus flashing the heat bar or ammo count on a refused shot) | S |
| 4 | Playtest. Then decide about defense mode, co-op or abilities. | |

Do not release the C2 fix without spec A or at least its emergency feed. See 6c.

### Spec A: room clear, field service and an end

**Purpose:** a reason to fight, a decision between fights, and a finish. Applies to campaign rooms. All values are starting hypotheses.

**Rules**
1. A room is *cleared* when its last enemy dies. It stays cleared for the run.
2. Exits are locked until the room is cleared and the service is chosen. In cleared rooms they are always open.
3. The room change itself alters nothing. All recovery happens in the cleared room, before the exit.
4. On clearing: shield to 100 % of maximum if at least one shield generator works, and heat to 0. This replaces idle waiting, because both would return for free anyway.
5. The player then chooses **one** field service with Q (`action1`) or E (`action2`). The game does not pause.
6. Clearing room 7 ends the campaign with a victory, without a service. Rooms 4, 5 and 6 are optional: more risk for one more service each.

| Value | Start |
|---|---|
| Repair (Q): hull | +40 % of maximum |
| Repair (Q): structure | +20 % of maximum |
| Rearm (E): each ammo weapon | +50 % of maximum, rounded up |
| Rearm (E): destroyed equipment | one random item works again |
| Heavy autocannon `maxAmmo` | 35 to **10** |
| Medium autocannon `maxAmmo` | 100 to **8** |
| SML-1 `maxAmmo` | 36, unchanged |
| Bumblebee prefit | 2 Light Laser on group 1 instead of 2 heat exchangers (also in spec B) |
| Emergency feed | 1 trigger per 10 s |

**Edge cases**
- *No ammo left:* if every working weapon is empty, the first working ammo weapon in hardpoint order gains one trigger every 10 s. This prevents a dead end in a locked room.
- *Weapon loss:* the last working weapon cannot be destroyed. Another item is picked instead, or none.
- *Service without effect:* grey it out. If neither would do anything, skip the choice and open the exits.
- *Keys:* while the prompt is open, Q and E do not fire groups 2 and 3. No current prefit uses them.
- *Last enemy and player die in the same frame:* defeat.
- *Player spawns inside an exit area* (room 2): the existing rule that the player must leave it first stays (`GameplayScene.ts:383-394`).
- *Room 6:* fix the suspected swap of exits (C16) first.

**Feedback**
- Exits: red outline when locked, green when open. Open exits show the target and its state: "Room 4, unexplored", "Room 7, final room".
- Top centre: "Enemies: 3". On clearing: "Room clear" and the two options with real numbers, for example "Q Repair: hull 35 to 75" and "E Rearm: heavy AC 2 to 7, restores SSG-01a".
- Victory: a screen like the defeat scene with "Campaign complete", time and rooms cleared (n of 7), then the same reload. A3 is not required for this.

**Out of scope:** currency, equipment drops, saving, difficulty levels, new rooms, co-op rules.

**Playtest**

| Watch for | Turn first |
|---|---|
| One service is chosen more than 80 % of the time | Repair hull percentage |
| Players never enter rooms 4 to 6 | add a second service there |
| Players search for a last hidden enemy | show markers for the last two enemies |
| Claymore lives on the emergency feed | medium autocannon ammo |

### Spec B: two enemy roles and mixed prefits

**Purpose:** make target order and weapon choice matter using the existing damage types. Requires C4 and C11.

**Enemies**

| Value | Light fighter | **Breacher** | **Warden** |
|---|---|---|---|
| Question it asks | none, the baseline | Can you stop it in time? | Did you save energy for it? |
| Shield / hull / structure | 40 / 20 / 10 | 20 / 90 / 30 | 120 / 20 / 10 |
| Speed | 175 px/s | 110 px/s | 90 px/s |
| Backs off below | 300 px | never | 250 px |
| Closes in above | 400 px | 220 px | 380 px |
| Retreat speed | 45 px/s | none | 45 px/s |
| Weapon | Light Laser | AC5 with 500 ms initial delay | Triple Tap |
| Raw per trigger | 20 E | 75 P | 60 E |
| Interval at the enemy half rate | 0.67 s | 8.4 s | 1.6 s |
| Heat maximum / cooling per second | 100 / 10 | 100 / 10 | 100 / 10 |
| Sprite | `spaceship_02` | `spaceship_01` (already loaded) | `images/ships/blue_01.png` (add to preload) |

| Needed to kill | Light fighter | Breacher | Warden |
|---|---|---|---|
| Bullets (15 P) | 6 | 9 | 14 |
| Bolts (20 E) | 4 | 10 | 7 |
| SML-1 | 4 | 6 | 8 |
| Better of energy and physical, by raw damage | energy, 1.2x | physical, 1.4x | energy, 1.5x |

The Breacher is the first source of physical damage. One full volley removes 94 hull from a Broadsword (100) but only 50 shield from a Wasp, so tanks that withstand lasers well have to respect it.

**Rules**
1. Preferred distances move from fixed numbers in `Enemy.ts:27` to the enemy template.
2. Backing off uses the retreat speed. At 45 px/s every tank can catch up, the Hornet from 300 to 200 px in about 3 s. If the next step back is a wall, the enemy stands still.
3. Enemies fire only with line of sight, within weapon range and when facing the target within 10 degrees.
4. The Breacher needs its own weapon class (AC5 plus `initialDelay = 500`), so the player version stays unchanged. If it dies during the delay or the salvo, the remaining shots are cancelled (C14).

**Rooms** (set through `template` in the maps)

| Room | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| Light fighter | 4 | 4 | 4 | 2 | 4 | 3 | 3 |
| Breacher | 0 | 1 | 0 | 0 | 1 | 2 | 2 |
| Warden | 0 | 0 | 2 | 2 | 1 | 1 | 2 |

Room 2 introduces the Breacher, room 3 or 4 the Warden, and room 7 combines both. This is 38 enemies in total and 22 on the shortest way.

**Prefits**

| Tank | Left mouse (group 0) | Right mouse (group 1) | Passive | Change and effect |
|---|---|---|---|---|
| Broadsword | Heavy AC | 2 Triple Tap | none | Replaces 2 AC5. About 540 raw energy in 3.2 s fills the heat bar and also blocks the cannon. |
| Claymore | Heavy AC | 2 medium AC | none | Unchanged: the physical specialist. |
| Wasp | Multi Laser | SML-1 | 1 small shield | Replaces one shield. Missiles bridge the cooling pause. |
| Bumblebee | SML-1 | 2 Light Laser | 2 small shields | Replaces both heat exchangers. Lasers run about 7 s, then heat-limited. |
| Hornet | Laser Shotgun | SML-1 | 1 small shield | Replaces the heat exchanger. Heat limits it after about 10 s. |

**Feedback**
- The Breacher flashes white and plays a rising sound during its 500 ms delay.
- Hits spark blue on shield, orange on hull and white on structure, so the right weapon can be recognised without reading numbers.

**Out of scope:** new projectiles, groups that alert each other, bosses, a loadout screen, the SML-4H.

**Playtest**

| Watch for | Turn first |
|---|---|
| Players hold both buttons at every target | layer values of Breacher and Warden, not the multipliers |
| Death by a Breacher feels unfair | initial delay 500 to 700 ms, then 5 to 4 shots |
| Strafing avoids nearly everything | bolt speed for enemies 400 to 500 px/s, then lead the aim |
| Wardens feel like a chore | shield 120 to 90 |

## 6. Decisions

### (a) Open: values after the C1 fix

**Recommendation: do not double everything, and do not keep everything as written.** Keep today's handling by doubling the turn rates, and use the written values for recharge and cooling, with the Wasp as an exception.

| Value | Written | In effect | Set to | Why |
|---|---|---|---|---|
| Hull turning (Claymore, Broadsword, Hornet, Wasp, Bumblebee) | 55, 90, 120, 135, 135 deg/s | doubled | **110, 180, 240, 270, 270** | This is what the hands feel. As written, a Claymore needs 3.3 s to turn around, today 1.6 s. |
| Shield recharge, small generator | 2/s | 4/s | **2/s** | Weakens waiting. Spec A refills shields on clearing. |
| Cooling, Wasp | 4/s | 8/s | **8/s** | At 4/s it drops to 16 DPS and needs about 40 s for seven fighters. |
| Cooling, other tanks and heat exchangers | 5 to 8/s, 5/s each | doubled | **written** | Doubling removes heat from the Hornet as well. |
| Enemy turning | 120 deg/s | 240 | **120** | Following a Wasp at 350 px needs only 15 deg/s. Slower turning gives close flanking a chance. |
| Enemy cooling | 10/s | 20/s | **10/s** | No effect either way. |

Start each run with full shields (C12) to offset the slower recharge. Watch for: if shield tanks still hide to recharge during a fight, add a recharge delay after a hit instead of lowering the rate.

### (b) Open: campaign or defense first?

**Recommendation: campaign first**, as a finished run of 4 to 7 rooms.

- The gap is S to M on top of C2/A1: goal, reward and end. Defense needs the HUD scene, wave control, restart, a destructible objective and enemies that attack it (M to L).
- Waves of one enemy type would show the weakest part of the game over and over. Roles, service and ammo values are needed by both modes and carry over.
- What would change this advice: if you want short, repeatable, score-driven runs above all, defense is the better identity. It would still need step 0 and spec B first.

### (c) Decided: state carries over. What follows from it

**Can the campaign become unwinnable?** Yes, once rooms must be cleared and nothing gives ammo back.

| Tank | Ammo today against the need | Result without recovery |
|---|---|---|
| Broadsword, Claymore | 40,500 raw against 3,640 | Never dry, so carrying over changes nothing until the maximum is lowered |
| Bumblebee | 36 missiles, at most 9 kills | Dry in room 2 (rooms 1 and 2 hold 10 fighters), no second weapon: **unwinnable** |
| Wasp, Hornet | energy only | Never dry, but one unlucky structure hit can destroy the only weapon |

Spec A closes these cases with lasers on the Bumblebee, the emergency feed and the protected last weapon. A player can still arrive weak and lose, but never gets stuck.

**Ammo budget with specs A and B**, raw physical damage at an assumed 50 % hit rate:

| Claymore | Shortest way (22 enemies) | All rooms (38 enemies) |
|---|---|---|
| Needed | about 5,050 | about 9,070 |
| Carried at start | 5,400 | 5,400 |
| Rearms needed (2,700 each) | 0 | 2 of 6 services |

**Hull budget:** hull is scarcer than ammo. One Repair gives a Broadsword 40 hull and 10 structure, worth 71 raw energy or 3.5 bolts.

| Broadsword, every service spent on Repair | Damage it can take | Per enemy |
|---|---|---|
| Today, no recovery, shortest way (24 enemies) | 10 bolts | 0.4 |
| Spec A, shortest way (3 services, 24 enemies) | 20 bolts | 0.9 |
| Spec A, all rooms (6 services, 42 enemies) | 31 bolts | 0.7 |

Whether that is enough depends on how well strafing works, so measure hull lost per room first. If tanks without shields fall behind, raise the hull repair before touching anything else.

**What "exactly the same state" has to include:** shield, hull, structure, heat, ammo per weapon, shots in the magazine, destroyed equipment and running cooldowns. Two details:
- A room change currently cancels all timers (`GameplayScene.ts:420`). A salvo in progress loses its remaining bullets although the ammo is spent. Accept this: it is rare and affects at most one trigger.
- Cooldowns compare against global game time, so they continue correctly if the same weapon object moves along.

**Enemies in a room the player leaves:** the room sleeps, so enemies keep position, damage and heat, and no time passes for them.
- *With locked exits (spec A)* this hardly matters, because only cleared rooms can be left.
- *With open exits* it is an exploit: retreat to a cleared room, wait for full shields, return to enemies that are still damaged. Enemies never recover, so patience would win every fight.
- **Recommendation:** freeze enemies as today and lock the exits. If you prefer open exits, restore enemy shields to full on return and let enemies near the door face it. Do not respawn killed enemies, because ammo is finite.
- On return, enemies should forget the last known player position, otherwise they drive to it at once (C11).

### Further question that matters

**May the player leave a room without clearing it?** Spec A says no: fights get a purpose, the retreat exploit disappears and the build stays small. If you see the campaign as exploration with stealth or escape, keep the exits open, tie only the service to clearing and use the enemy rule above.

## 7. Where this review differs from the others

- `potential-review.md` calls the core loop complete. I disagree: it runs, but no room has a goal or a reward, so nothing drives the next step. I therefore place the room goal before sound, enemies and weapons.
- It lists using the six unused weapons as a cheap win. Technically yes, but SML-4H and Boom would make existing weapons obsolete, so only Triple Tap is used here for now.
- The question about C1 is framed as today's feel or the written values. The doubled values serve different purposes, so 6a splits them.
- C4: the fix is right, but on its own it probably makes fighters easier to dodge and shuts out the Hornet. Ship it with the retreat speed.
- C2 and A1: correct as planned, but shipping them without recovery strands the Bumblebee.

## 8. Not verified

- Nothing was played. Feel, difficulty, hit rates, room length and the dodge estimate are hypotheses.
- Measurements of C1 to C5 are taken from the code review. I checked the causes of C1, C2, C4 and C5 in the project code, but not the Phaser internals behind C3 and C5.
- Sound and sprite files were checked by name, not by listening or looking.
- Wall layouts were not analysed, so sight lines and flanking routes in the rooms are unknown.
