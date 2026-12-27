// Run with: node tests/exits.check.js
const assert = require('assert')
require('./load')

const { checkExits } = require('../src/rules/exits.ts')

const exits = [{ x: 100, y: 100, width: 200, height: 50 }, { x: 500, y: 100, width: 50, height: 200 }]
const at = (x, y) => ({ x, y })
const [first, second, outside] = [at(150, 120), at(520, 200), at(400, 400)]
const check = (counted, isArmed, expected, what) => assert.deepStrictEqual({ open: undefined, ...checkExits(exits, counted, isArmed) }, { open: undefined, ...expected }, what)

check([first, first], true, { isArmed: true, inside: [2, 0], open: 0 }, 'everybody')
check([second], true, { isArmed: true, inside: [0, 1], open: 1 }, 'one player')
check([first, outside], true, { isArmed: true, inside: [1, 0] }, 'one is missing')
check([first, second], true, { isArmed: true, inside: [1, 1] }, 'in different exits')
check([outside], true, { isArmed: true, inside: [0, 0] }, 'nobody inside')

// The team starts in the entrance. It opens only after somebody has left it.
check([first, first], false, { isArmed: false, inside: [2, 0] }, 'entrance')
check([first, outside], false, { isArmed: true, inside: [1, 0] }, 'one has left the entrance')

// Nobody counts: nothing opens and nothing becomes usable.
check([], true, { isArmed: true, inside: [0, 0] }, 'nobody counts')
check([], false, { isArmed: false, inside: [0, 0] }, 'nobody counts in the entrance')

// Borders belong to the exit.
for(const [x, y] of [[100, 100], [300, 150], [100, 150], [300, 100]])
    check([at(x, y)], true, { isArmed: true, inside: [1, 0], open: 0 }, `border at ${x},${y}`)
for(const [x, y] of [[99.9, 120], [300.1, 120], [150, 99.9], [150, 150.1]])
    check([at(x, y)], true, { isArmed: true, inside: [0, 0] }, `outside at ${x},${y}`)

console.log('exits checks passed')
