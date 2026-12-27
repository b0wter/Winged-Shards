# ADR-002 Input is plain values per player, gamepads are read directly from the browser

- **Status:** accepted for building on 27 Dec 2026, the user confirms it afterwards
- **Date:** 27 Dec 2026
- **First used by:** [F-02](F-02-local-coop.md)

## Context

`PlayerInput` is an abstract class today, with axes, bumpers and "first frame" flags. Asking for an axis changes its state (`KeyboardMouseInput.ts:99-129`), and the names do not fit: `bumperLeft` is trigger group 0, which is the right trigger of a gamepad.

F-02 needs gamepads that keep their player across rooms, and every room is a scene of its own. Phaser's gamepad plugin exists once per scene.

## Decision

1. **What a player wants is a plain value:** throttle, steering, aim, one flag per trigger group. Devices produce it, tanks consume it, addressed by player number. The classes `PlayerInput`, `GamePadInput`, `AxisInput`, `TriggerAxisInput` and `ButtonInput` go away.
2. **Gamepads are read with `navigator.getGamepads()`,** once per frame, by one object per game outside the scenes. Phaser's plugin is switched off in `main.ts`.
3. Only `index`, `id`, `mapping`, `connected`, `axes` and `buttons[].value` are used. The browser's `pressed` has its own threshold, so F-02 R10 decides from the value.
4. **The value says what is held, not what counts.** Whether a held trigger may fire depends on the tank (it has just entered a room, or got a new gamepad), so the tank decides that, the same way for every device. The one thing a device sorts out itself is the automatic repeat of a held key, because only the browser event tells it apart from a press.
5. If the function is missing, returns nothing or throws, there are no gamepads. That is not an error.

## Why not Phaser's plugin

- It skips empty places in the browser's list (`GamepadPlugin.js:359`), so an unplugged gamepad keeps its last values: the tank would drive on.
- One plugin per scene means that every room starts with its own list, and that each active scene reads the browser again.
- Its buttons have their own threshold.
- What it would save is small: a layout table and a few lines of reading.

## Consequences

- Dead zones, thresholds and layout are rules that can be checked without a browser.
- Tests replace `navigator.getGamepads` and need no Phaser objects.
- Input from the network later is one more source of the same value.
- Gamepads without the standard layout are not translated. The console names them.

## What would change this

Many gamepads without the standard layout. Then a table per model is needed, or a library that brings one.
