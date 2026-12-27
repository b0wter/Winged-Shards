// Run with: node tests/targeting.check.js
const assert = require('assert')
require('./load')

const { chooseTarget } = require('../src/rules/targeting.ts')

const [far, other, near, half] = [350, 200, 170, 175].map(distance => ({ distance }))

assert.strictEqual(chooseTarget([], undefined), undefined)
// Without a target the nearest one, in any order.
assert.strictEqual(chooseTarget([far, near, other], undefined), near)
assert.strictEqual(chooseTarget([near, far], undefined), near)
// It is kept until somebody is closer than half the distance.
assert.strictEqual(chooseTarget([far], far), far)
assert.strictEqual(chooseTarget([far, other], far), far)
assert.strictEqual(chooseTarget([far, half], far), far)
assert.strictEqual(chooseTarget([far, near], far), near)
// Several are closer: the nearest of them.
assert.strictEqual(chooseTarget([{ distance: 160 }, near, far, { distance: 100 }], far).distance, 100)

console.log('targeting checks passed')
