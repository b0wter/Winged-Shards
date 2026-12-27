// Run with: node tests/exits.check.js
const assert = require('assert')
require('./load')

const { checkExits, checkSign } = require('../src/rules/exits.ts')

const exits = [{ x: 100, y: 100, width: 200, height: 50 }, { x: 500, y: 100, width: 50, height: 200 }]
const at = (x, y) => ({ x, y })
const [first, second, outside] = [at(150, 120), at(520, 200), at(400, 400)]
/** Places the players frame by frame and returns the last result. Whoever does not count is `undefined`. */
function play(...frames) {
    let result = { away: [] }
    for(const frame of frames)
        result = checkExits(exits, frame.flatMap((p, playerNumber) => p ? [{ ...p, playerNumber }] : []), result.away)
    return { inside: result.inside, open: result.open }
}
const check = (what, frames, inside, open) => assert.deepStrictEqual(play(...frames), { inside, open }, what)

check('everybody', [[outside, outside], [first, first]], [2, 0], 0)
check('one player', [[outside], [second]], [0, 1], 1)
check('one is missing', [[outside, outside], [first, outside]], [1, 0])
check('in different exits', [[outside, outside], [first, second]], [1, 1])
check('nobody inside', [[outside]], [0, 0])

// The team starts in the entrance. One of the players in it has to have been away from it, by 64 px from its edge.
check('entrance', [[first, first], [first, first]], [2, 0])
check('the other exit is usable at once', [[first], [second]], [0, 1], 1)
for(const [distance, open] of [[63.9, undefined], [64, 0]])
    for(const p of [at(100 - distance, 120), at(300 + distance, 120), at(150, 100 - distance), at(150, 150 + distance)])
        check(`${distance} px away`, [[first], [p], [first]], [1, 0], open)
check('64 px over the corner', [[first], [at(300 + 46, 150 + 46)], [first]], [1, 0], 0)
check('it is enough to have been away once', [[outside], [at(150, 160)], [first], [first]], [1, 0], 0)
check('who comes back takes the others along', [[first, first], [outside, first], [first, first]], [2, 0], 0)
check('the one who was away is lost', [[first, first, first], [outside, first, first], [undefined, first, first]], [2, 0])
check('and counts again', [[first, first], [first, outside], [first, undefined], [first, first]], [2, 0], 0)

// Nobody counts: nothing opens and nothing becomes usable.
check('nobody counts', [[outside], [undefined]], [0, 0])
check('away while not counting', [[undefined], [first]], [1, 0])

// Borders belong to the exit.
for(const [x, y] of [[100, 100], [300, 150], [100, 150], [300, 100]])
    check(`border at ${x},${y}`, [[outside], [at(x, y)]], [1, 0], 0)
for(const [x, y] of [[99.9, 120], [300.1, 120], [150, 99.9], [150, 150.1]])
    check(`outside at ${x},${y}`, [[outside], [at(x, y)]], [0, 0])

/** What the sign says after each step, given as [inside, counted, ms]. */
function readSign(...steps) {
    let waited = 0
    return steps.map(([inside, counted, ms]) => {
        const sign = checkSign(inside, counted, waited, ms)
        waited = sign.waited
        return sign.text
    })
}
const hint = 'DRIVE OUT\nAND BACK IN'
assert.deepStrictEqual(readSign([1, 1, 2999], [1, 1, 1], [1, 1, 5000], [0, 1, 16]), [undefined, hint, hint, undefined], 'hint after 3 s, until somebody leaves')
assert.deepStrictEqual(readSign([2, 2, 2900], [1, 2, 16], [2, 2, 2900], [2, 2, 100]), [undefined, '1 / 2', undefined, hint], 'a break starts the time anew')
assert.deepStrictEqual(readSign([1, 2, 5000], [1, 1, 2900], [1, 1, 100]), ['1 / 2', undefined, hint], 'the time runs only while nobody is missing')
assert.deepStrictEqual(readSign([0, 0, 5000], [0, 2, 5000]), [undefined, undefined], 'nobody inside or nobody counts')

console.log('exits checks passed')
