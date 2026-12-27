// Run with: node tests/selection.check.js
const assert = require('assert')
require('./load')

const { select, readMenuPad, tap } = require('../src/rules/selection.ts')

const tanks = 6
/** Slots in short: [gamepad, tank, confirmed]. */
const slot = ([pad, tank, confirmed = false]) => ({ pad, tank, confirmed })
const keys = undefined
const idle = { push: 0, confirm: false, leave: false }

/** Runs frames of held inputs, each a list of [gamepad, input]. The keyboard is always there, gamepads only when listed. */
function play(slots, ...frames) {
    const inputs = frames.map(frame => {
        const list = frame.map(([pad, input]) => ({ pad, ...idle, ...input }))
        return list.some(i => i.pad === keys) ? list : [{ pad: keys, ...idle }, ...list]
    })
    let state = slots.map(slot)
    inputs.forEach((now, i) => { state = select(state, inputs[i - 1] ?? [], now, tanks) })
    return state
}
const check = (what, slots, frames, expected) => assert.deepStrictEqual(play(slots, ...frames), expected.map(slot), what)
const A = { confirm: true }, B = { leave: true }, left = { push: -1 }, right = { push: 1 }

// F-02 R1 and R2: joining, in the order of the numbers, up to three. A gamepad can appear with the button held.
check('without a press nobody joins', [[keys, 0]], [[[0, {}]], [[0, right]], [[0, B]]], [[keys, 0]])
check('A joins', [[keys, 0]], [[[0, {}]], [[0, A]]], [[keys, 0], [0, 1]])
check('A on a new gamepad joins', [[keys, 0]], [[], [[4, A]]], [[keys, 0], [4, 1]])
check('holding A does not confirm', [[keys, 0]], [[[0, A]], [[0, A]], [[0, A]]], [[keys, 0], [0, 1]])
check('the second A confirms', [[keys, 0]], [[[0, A]], [[0, {}]], [[0, A]]], [[keys, 0], [0, 1, true]])
check('two at once', [[keys, 1]], [[[0, A], [1, A]]], [[keys, 1], [0, 0], [1, 2]])
check('a third gamepad is ignored', [[keys, 0], [0, 1], [1, 2]], [[[0, {}], [1, {}], [2, A]]], [[keys, 0], [0, 1], [1, 2]])

// F-02 R3: one step per push, over the tanks of others, not past the ends.
check('holding moves once', [[keys, 0]], [[[keys, right]], [[keys, right]], [[keys, right]]], [[keys, 1]])
check('every push moves', [[keys, 0]], [[[keys, right]], [[keys, {}]], [[keys, right]]], [[keys, 2]])
check('straight to the other side is no new push', [[keys, 2]], [[[keys, right]], [[keys, left]]], [[keys, 3]])
check('a stick can go straight to the other side', [[keys, 0], [0, 2]], [[[0, right]], [[0, left]], [[0, left]]], [[keys, 0], [0, 2]])
check('skips others to the right', [[keys, 0], [0, 1], [1, 2]], [[[keys, right], [0, {}], [1, {}]]], [[keys, 3], [0, 1], [1, 2]])
check('skips others to the left', [[keys, 0], [0, 1], [1, 2]], [[[0, {}], [1, left]]], [[keys, 0], [0, 1], [1, 2]])
check('left end', [[keys, 0]], [[[keys, left]]], [[keys, 0]])
check('right end', [[keys, 5]], [[[keys, right]]], [[keys, 5]])
check('two onto the same tank', [[keys, 0], [0, 2]], [[[keys, right], [0, left]]], [[keys, 1], [0, 0]])

// F-02 R4: confirming, taking it back, and nobody else is affected.
check('confirmed choices stay', [[keys, 0, true]], [[[keys, right]]], [[keys, 0, true]])
check('confirming again takes it back', [[keys, 0, true]], [[[keys, A]]], [[keys, 0]])
check('others go on', [[keys, 0, true], [0, 1]], [[[0, right]], [[0, {}]], [[0, A]]], [[keys, 0, true], [0, 2, true]])

// F-02 R5: leaving moves the others up.
check('B leaves', [[keys, 0], [0, 1], [1, 4]], [[[0, B], [1, {}]]], [[keys, 0], [1, 4]])
// Everybody else confirms again, also who has just confirmed.
check('B takes back confirmations', [[keys, 0, true], [0, 1], [1, 4, true]], [[[0, B], [1, {}]]], [[keys, 0], [1, 4]])
check('a gamepad drops out for a frame', [[keys, 0, true], [0, 1]], [[[0, {}]], [], [[0, {}]]], [[keys, 0]])
check('and joins again', [[keys, 0, true], [0, 1]], [[[0, {}]], [], [[0, A]]], [[keys, 0], [0, 1]])
check('confirming in the same frame', [[keys, 0], [0, 1], [1, 4]], [[[keys, A], [0, B], [1, A]]], [[keys, 0], [1, 4]])
check('unplugging leaves', [[keys, 0], [0, 1], [1, 4]], [[[1, {}]]], [[keys, 0], [1, 4]])
check('leaving and joining with the same press is not possible', [[keys, 0], [0, 1]], [[[0, { ...A, ...B }]], [[0, A]]], [[keys, 0]])
check('the keyboard never leaves', [[keys, 0]], [[[keys, B]]], [[keys, 0]])

// The stick moves the choice from half its way on.
const pushAt = x => readMenuPad({ index: 3, axes: [x, 1], buttons: [] }).push
assert.deepStrictEqual([-1, -0.7, -0.5, -0.4, 0, 0.4, 0.5, 1].map(pushAt), [-1, -1, -1, 0, 0, 0, 1, 1])
// Afterwards it counts as pushed until it is below 0.3 or on the other side.
const pushes = (...xs) => xs.reduce((list, x) => [...list, readMenuPad({ index: 3, axes: [x], buttons: [] }, list[list.length - 1]).push], [])
assert.deepStrictEqual(pushes(0.49, 0.51, 0.49, 0.51, 0.3, 0.29, 0.4, 0.5), [0, 1, 1, 1, 1, 0, 0, 1])
assert.deepStrictEqual(pushes(-0.5, -0.31, 0.31, -0.4, 1, -1), [-1, -1, 0, 0, 1, -1])
assert.deepStrictEqual(readMenuPad({ index: 3, axes: [], buttons: [{ value: 1 }, { value: 0 }] }), { pad: 3, push: 0, confirm: true, leave: false })
assert.deepStrictEqual(readMenuPad({ index: 3, axes: [], buttons: [{ value: 0 }, { value: 1 }] }), { pad: 3, push: 0, confirm: false, leave: true })

// F-05 R1: a touch marks a tank for player number 0, a touch on the marked one confirms.
for(const [what, slots, tank, expected] of [
    ['another tank', [[keys, 0]], 3, [[keys, 3]]],
    ['the marked tank', [[keys, 3]], 3, [[keys, 3, true]]],
    ['back again while others choose', [[keys, 3, true], [0, 1]], 3, [[keys, 3], [0, 1]]],
    ['another tank after confirming', [[keys, 3, true], [0, 1]], 2, [[keys, 3, true], [0, 1]]],
    ['the tank of somebody else', [[keys, 0], [0, 1]], 1, [[keys, 0], [0, 1]]]
])
    assert.deepStrictEqual(tap(slots.map(slot), tank), expected.map(slot), what)

console.log('selection checks passed')
