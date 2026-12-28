// Run with: node tests/input.check.js
const assert = require('assert')
require('./load')

const { readPad, reassign, heldButtons, stillSilent, triggersOf, distanceInRoom, AimDistance } = require('../src/rules/input.ts')

/** A gamepad with the standard layout. `buttons` maps the number of a button to its value. */
const pad = (axes = [0, 0, 0, 0], buttons = {}) => ({ index: 0, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ value: buttons[i] ?? 0 })) })
const near = (actual, expected, what) => assert(Math.abs(actual - expected) < 1e-9, `${what}: ${actual} instead of ${expected}`)

// F-02 R8: dead zone, then evenly to full, each axis on its own.
for(const [deflection, input] of [[0, 0], [0.15, 0], [0.2, 0], [0.21, 0.02], [0.45, 0.5], [0.7, 1], [0.71, 1], [1, 1], [1.05, 1]])
    for(const sign of [1, -1]) {
        near(readPad(pad([0, -sign * deflection, 0, 0])).throttle, sign * input, `throttle at ${deflection}`)
        near(readPad(pad([sign * deflection, 0, 0, 0])).steering, sign * input, `steering at ${deflection}`)
    }
near(readPad(pad([0.15, -1, 0, 0])).steering, 0, 'steering while driving')

// F-02 R9: only a push past the threshold aims, whatever its strength.
for(const [axes, direction] of [[[1, 0], 0], [[0, 1], 90], [[-0.6, 0], 180], [[0, -0.51], -90], [[0.5, 0.5], 45]]) {
    const { aim } = readPad(pad([0, 0, ...axes]))
    near(aim.direction, direction, `aim at ${axes}`)
    assert.strictEqual(aim.distance, AimDistance)
}
assert.strictEqual(AimDistance, 300)
for(const axes of [[0, 0], [0.4, 0], [0.3, 0.39], [0, -0.5]])
    assert.strictEqual(readPad(pad([0, 0, ...axes])).aim, undefined, `aim at ${axes}`)

// F-02 R7 and R10: every button has its own group, the others have none. Triggers count from 0.3 on.
const groupsOf = (...args) => readPad(pad(undefined, ...args)).triggers.flatMap((isHeld, group) => isHeld ? [group] : [])
const groups = { 7: 0, 6: 1, 5: 2, 4: 3, 0: 4, 2: 5 }
for(let button = 0; button < 17; button++)
    assert.deepStrictEqual(groupsOf({ [button]: 1 }), button in groups ? [groups[button]] : [], `button ${button}`)
assert.deepStrictEqual([0.2, 0.29, 0.3, 0.35].map(value => groupsOf({ 7: value }).length), [0, 0, 1, 1])
assert.deepStrictEqual(heldButtons(pad(undefined, { 1: 1, 6: 0.2, 16: 1 })), [1, 16])
// Fewer sticks and buttons than usual do no harm.
assert.deepStrictEqual(readPad({ index: 0, axes: [], buttons: [] }), { throttle: 0, steering: 0, aim: undefined, triggers: Array(6).fill(false) })

// F-02 R12 and R20: what is held at first stays silent until it is released, each trigger on its own. '-' is no input.
const silence = (...frames) => frames.map(f => f === '-' ? undefined : [...f].map(c => c === 'x')).reduce(stillSilent, [true, true, true]).map(s => s ? 'x' : '.').join('')
for(const [frames, expected] of [
    [['xx.'], 'xx.'],
    [['xx.', 'xxx'], 'xx.'],
    [['xx.', '.x.'], '.x.'],
    [['xx.', '.x.', 'xx.'], '.x.'],
    [['...', 'xxx'], '...'],
    [['...', '-'], 'xxx'],
    [['...', '-', 'x..'], 'x..']
])
    assert.strictEqual(silence(...frames), expected, frames.join(' '))

// F-02 R12 and R20, F-09 R7: 'h' is held, 'f' free, 's' silent. A trigger that has done nothing is not let go.
function words(frames) {
    let silent = [true]
    return [...frames].map(frame => {
        const held = frame === '-' ? undefined : [frame === 'x']
        const [word] = triggersOf(silent, held)
        silent = stillSilent(silent, held)
        return word[0]
    }).join('')
}
for(const [frames, expected] of [
    ['.x.', 'shf'],         // the first frame of a room is always silent
    ['xx..x.', 'sssfhf'],
    ['.x-.x', 'shssh'],     // without a gamepad, and another one takes over
    ['.x-x.x', 'shsssh'],
    ['.x.x', 'shfh']
])
    assert.strictEqual(words(frames), expected, frames)
assert.deepStrictEqual(triggersOf([false, true, false], [true, true, false]), ['held', 'silent', 'free'])

// The aim of a gamepad stays 32 px inside a room of 1920 x 1024.
for(const [x, y, direction, expected] of [[1760, 500, 0, 128], [900, 900, 90, 92], [100, 500, 180, 68], [900, 100, -90, 68], [1760, 900, 45, 92 * Math.SQRT2], [1900, 500, 0, 0]])
    near(distanceInRoom({ x, y }, direction, 1920, 1024, 32), expected, `distance from ${x},${y} at ${direction} degrees`)

// F-02 R11 and R12: [gamepad of each player, players left, connected, pressed] and the new gamepads.
const none = undefined
for(const [what, args, expected] of [
    ['nothing happens', [[none, 0, 1], [0, 1, 2], [0, 1], [0, 1]], [none, 0, 1]],
    ['unplugged', [[none, 0, 1], [0, 1, 2], [1], []], [none, none, 1]],
    ['connected, but nothing pressed', [[none, none, 1], [0, 1, 2], [0, 1], []], [none, none, 1]],
    ['the old gamepad again', [[none, none, 1], [0, 1, 2], [0, 1], [0]], [none, 0, 1]],
    ['another gamepad in the same frame', [[none, 0, 1], [0, 1, 2], [1, 5], [5]], [none, 5, 1]],
    ['a gamepad with a player', [[none, none, 1], [0, 1, 2], [0, 1], [1]], [none, none, 1]],
    ['the lower number first', [[none, none, none], [0, 1, 2], [3], [3]], [none, 3, none]],
    ['two at once', [[none, none, none], [0, 1, 2], [3, 4], [3, 4]], [none, 3, 4]],
    ['destroyed players do not wait', [[none, none, none], [0, 2], [3], [3]], [none, none, 3]],
    ['the gamepad of a destroyed player still belongs to them', [[none, 0, none], [0, 2], [0], [0]], [none, 0, none]],
    ['unplugging sets it free', [[none, 0, none], [0, 2], [], []], [none, none, none]],
    ['so it can take over', [[none, none, none], [0, 2], [0], [0]], [none, none, 0]],
    ['player 1 never gets a gamepad', [[none], [0], [0], [0]], [none]]
])
    assert.deepStrictEqual(reassign(...args), expected, what)

console.log('input checks passed')
