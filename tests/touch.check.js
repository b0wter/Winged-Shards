// Run with: node tests/touch.check.js
const assert = require('assert')
require('./load')

const { NoTouches, Switch, deflection, land, lift, move, readTouches } = require('../src/rules/touch.ts')

const at = (x, y) => ({ x, y })
const near = (actual, expected, what) => assert(Math.abs(actual - expected) < 1e-9, `${what}: ${actual} instead of ${expected}`)

// F-05 R2: each half has one stick, also beside the picture. Its centre is where the finger lands.
let touches = land(land(NoTouches, 5, at(-80, 600), true), 7, at(1980, 700), true)
assert.deepStrictEqual([touches.left.finger, touches.right.finger], [5, 7])
assert.deepStrictEqual(deflection(touches.left), at(0, 0))
assert.strictEqual(land(NoTouches, 1, at(959, 500), true).left.finger, 1)
assert.strictEqual(land(NoTouches, 1, at(960, 500), true).right.finger, 1)
// A second finger does nothing, and does not take over later either.
touches = move(land(touches, 9, at(300, 300), true), 9, at(500, 300))
assert.deepStrictEqual([touches.left.finger, deflection(touches.left)], [5, at(0, 0)])
// A stick follows its finger across the middle.
touches = move(touches, 5, at(1500, 600))
assert.deepStrictEqual(deflection(touches.left), at(1, 0))
touches = lift(touches, [7, 9])
assert.deepStrictEqual([touches.left, touches.right.finger], [undefined, 7])
assert.strictEqual(move(touches, 9, at(0, 0)).left, undefined)

// R3 and R4: a gamepad with sticks of 150 px. The edge fires group 0.
const pushed = (side, x, y) => readTouches(move(land(NoTouches, 1, at(side === 'left' ? 300 : 1500, 700), false), 1, at((side === 'left' ? 300 : 1500) + x, 700 + y)))
near(pushed('left', 0, -150).throttle, 1, 'forwards')
near(pushed('left', 0, -30).throttle, 0, 'dead zone')
near(pushed('left', 67.5, 0).steering, 0.5, 'half steering')
near(pushed('left', 0, 900).throttle, -1, 'far beyond the edge')
assert.strictEqual(pushed('left', 150, 0).aim, undefined)
assert.strictEqual(pushed('right', 75, 0).aim, undefined, 'too little to aim')
near(pushed('right', 0, 105).aim.direction, 90, 'aim')
assert.deepStrictEqual([0.8, 0.89, 0.9, 1, 3].map(share => pushed('right', 0, -150 * share).triggers[0]), [false, false, true, true, true])
near(pushed('right', -400, 400).aim.direction, 135, 'aim beyond the edge')
assert.strictEqual(pushed('left', 150, 0).triggers.includes(true), false, 'the left stick does not fire')

// R5: a tap on the switch holds group 1, the next one lets it go. It is no stick, and without a switch the place is one.
const on = land(NoTouches, 1, at(Switch.x + 69, Switch.y), true)
assert.deepStrictEqual([on.isSwitchOn, on.right], [true, undefined])
assert.deepStrictEqual(readTouches(on).triggers, [false, true, false, false, false, false])
assert.strictEqual(readTouches(lift(on, [])).triggers[1], true, 'stays on')
assert.strictEqual(land(lift(on, []), 2, at(Switch.x, Switch.y), true).isSwitchOn, false)
assert.strictEqual(land(NoTouches, 1, at(Switch.x + 71, Switch.y), true).right.finger, 1)
const without = land(NoTouches, 1, at(Switch.x, Switch.y), false)
assert.deepStrictEqual([without.isSwitchOn, without.right.finger], [false, 1])

console.log('touch checks passed')
