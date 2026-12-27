# Architecture index

Designs and decisions for Winged Shards, written by `game-architect`. Developers read the documents for their feature, plus every accepted ADR they touch, before writing code. Update this index whenever a document is added, changes status or is superseded.

The state of the code before this workflow is described in [the architecture review](../design/reviews/architecture-review.md) (findings A1 to A12 and a roadmap).

## Feature designs

| Feature | Document | Status | ADRs |
| --- | --- | --- | --- |
| [F-01](../features/F-01-movement.md) Movement | [F-01-movement.md](F-01-movement.md) | accepted, to be confirmed by the user | [ADR-001](ADR-001-game-rules.md) |
| [F-02](../features/F-02-local-coop.md) Local co-op | [F-02-local-coop.md](F-02-local-coop.md) | accepted, to be confirmed by the user | [ADR-001](ADR-001-game-rules.md), [ADR-002](ADR-002-input.md) |
| [F-03](../features/F-03-barrier.md) Barrier | [F-03-barrier.md](F-03-barrier.md) | accepted. The user agreed to our own hit detection, assumptions 1 and 4 to 8 are to be confirmed | [ADR-001](ADR-001-game-rules.md) |
| [F-04](../features/F-04-armour-per-side.md) Armour per side | [F-04-armour-per-side.md](F-04-armour-per-side.md) | draft, needs the user's agreement before code is written | [ADR-001](ADR-001-game-rules.md) |

## Decisions

| ADR | Title | Status |
| --- | --- | --- |
| [ADR-001](ADR-001-game-rules.md) | Game rules live apart from Phaser | accepted, to be confirmed by the user |
| [ADR-002](ADR-002-input.md) | Input is plain values per player, gamepads are read directly from the browser | accepted, to be confirmed by the user |

## Open technical questions

None yet.
