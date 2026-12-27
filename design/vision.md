# Vision

Winged Shards is an exploration, not a finished game. The current rooms, enemies and values are test material.

## The idea

A tactical top-down co-op shooter with tanks or mechs. Think of a top-down MechWarrior.

- **Movement is an important decision.** Position, facing and commitment matter more than reflexes.
- **Powerful equipment.** The deliberate difference from classic MechWarrior: some equipment works like the abilities in hero shooters, for example a barrier like Reinhardt's in Overwatch.
- **Different roles.** Equipment lets players take on different roles in a team.
- **Friendly fire.** Players can hit each other, and it is meant to be deadly, so the line of fire is part of positioning.
- **Armour per side.** Front, left, right and rear have their own hull points, so facing decides what a hit costs. The structure below has no directions. Later, shields get directions too, and hits at a flat angle might bounce off or do less damage, because sloped armour is more effective.
- **Small teams.** Up to three players, for now on one shared screen.

Long-term goal: co-op over the network. It is far away, but new game rules should not make it harder. Easy hosting on GitHub Pages is valued.

## Proposals, not decided

- A strong ability should need a position, a facing or a teammate to work well.
- Roles come from what a tank carries, not from fixed heroes. One strong ability per tank.
- Barrier: fixed to the hull. Decided so far: heat is its limit, and the team can shoot out from behind it.
- Other abilities: mark enemies for the team, cool a teammate, a short boost.
- Next experiment: one room and two local players, with a turret that takes time to turn, weaker rear armour, some inertia and the barrier.

## What this means for reviews and designs

- Judge an idea by whether it makes movement, facing, heat, teamwork and roles matter.
- Missing campaign structure, balance and polish are not defects at this stage.
- `design/reviews/game-design-review.md` was written before this vision and judges the project like a complete game.
