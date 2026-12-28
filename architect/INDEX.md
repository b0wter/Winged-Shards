# Architecture index

Designs and decisions for Winged Shards, written by `game-architect`. Developers read the documents for their feature, plus every accepted ADR they touch, before writing code. Update this index whenever a document is added, changes status or is superseded.

The state of the code before this workflow is described in [the architecture review](../design/reviews/architecture-review.md) (findings A1 to A12 and a roadmap).

## Feature designs

| Feature | Document | Status | ADRs |
| --- | --- | --- | --- |
| [F-01](../features/F-01-movement.md) Movement | [F-01-movement.md](F-01-movement.md) | accepted | [ADR-001](ADR-001-game-rules.md) |
| [F-02](../features/F-02-local-coop.md) Local co-op | [F-02-local-coop.md](F-02-local-coop.md) | accepted | [ADR-001](ADR-001-game-rules.md), [ADR-002](ADR-002-input.md) |
| [F-03](../features/F-03-barrier.md) Barrier | [F-03-barrier.md](F-03-barrier.md) | accepted. The user agreed to our own hit detection, only the assumptions 5 to 7 are still open | [ADR-001](ADR-001-game-rules.md) |
| [F-04](../features/F-04-armour-per-side.md) Armour per side | [F-04-armour-per-side.md](F-04-armour-per-side.md) | accepted | [ADR-001](ADR-001-game-rules.md) |
| [F-06](../features/F-06-enemies-aim-ahead.md) Enemies aim ahead | [F-06-enemies-aim-ahead.md](F-06-enemies-aim-ahead.md) | accepted | [ADR-001](ADR-001-game-rules.md) |
| [F-08](../features/F-08-recoil.md) Recoil | [F-08-recoil.md](F-08-recoil.md) | accepted, built | [ADR-001](ADR-001-game-rules.md) |
| [F-09](../features/F-09-charge-laser.md) Charge laser | [F-09-charge-laser.md](F-09-charge-laser.md) | accepted, built | [ADR-001](ADR-001-game-rules.md), [ADR-003](ADR-003-projectile-flight.md) |

## Decisions

| ADR | Title | Status |
| --- | --- | --- |
| [ADR-001](ADR-001-game-rules.md) | Game rules live apart from Phaser | accepted |
| [ADR-002](ADR-002-input.md) | Input is plain values per player, gamepads are read directly from the browser | accepted |
| [ADR-003](ADR-003-projectile-flight.md) | The flight belongs to the projectile, as data | accepted |

## Open technical questions

None yet.
