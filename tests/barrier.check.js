// Run with: node tests/barrier.check.js
const assert = require('assert')
require('./load')

const { hold, afterHeat, heatOfStoppedShot } = require('../src/rules/barrier.ts')
const { Damage } = require('../src/rules/damage.ts')

const max = 120
const down = { isUp: false, isCollapsed: false, wasHeld: false }
const press = (current, barrier = down) => hold(barrier, true, { current, max }, 1 / 60)

// Raising needs more free heat than it costs (R2, R4).
assert.deepStrictEqual(press(0), { barrier: { isUp: true, isCollapsed: false, wasHeld: true }, heat: 15 })
assert.deepStrictEqual([press(104.9).barrier.isUp, press(105).barrier.isUp, press(105).heat], [true, false, 0])
// Holding on after a press that came too early does not raise it, a new press does.
const early = press(110).barrier
assert.strictEqual(press(0, early).barrier.isUp, false)
const released = hold(early, false, { current: 0, max }, 1 / 60)
assert.deepStrictEqual(released, { barrier: down, heat: 0 })
assert.strictEqual(press(0, released.barrier).barrier.isUp, true)

// Holding costs 25 heat per second, also at a heat at which it could not be raised.
const up = press(0).barrier
assert.deepStrictEqual(hold(up, true, { current: 110, max }, 2), { barrier: up, heat: 50 })
assert.deepStrictEqual(hold(up, false, { current: 50, max }, 1), { barrier: down, heat: 0 })

// Collapse at the maximum, ready again at half of it, and then with a new press (R5).
assert.strictEqual(afterHeat(up, { current: 119.9, max }), up)
const collapsed = afterHeat(up, { current: 120, max })
assert.deepStrictEqual(collapsed, { isUp: false, isCollapsed: true, wasHeld: true })
assert.strictEqual(afterHeat(down, { current: 120, max }), down, 'a barrier that is down does not collapse')
assert.strictEqual(afterHeat(collapsed, { current: 61, max }).isCollapsed, true)
const ready = afterHeat(collapsed, { current: 60, max })
assert.strictEqual(ready.isCollapsed, false)
assert.strictEqual(press(60, ready).barrier.isUp, false, 'still held')
const letGo = barrier => hold(barrier, false, { current: 60, max }, 1 / 60).barrier
assert.strictEqual(press(61, letGo(collapsed)).barrier.isUp, false)
assert.strictEqual(press(60, letGo(ready)).barrier.isUp, true)

assert.strictEqual(heatOfStoppedShot(new Damage(1, 2, 3, 4)), 3)

console.log('barrier checks passed')
