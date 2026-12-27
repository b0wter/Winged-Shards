// Run with: node tests/shots.check.js
const assert = require('assert')
require('./load')

const { contact } = require('../src/rules/shots.ts')

const at = (x, y) => ({ x, y })
const still = p => ({ from: p, to: p })
const reach = at(40, 35)
const tank = still(at(100, 100))
/** Contact of a shot that flies from one point to another in one step. */
const hit = (from, to, target = tank) => contact({ from: at(...from), to: at(...to) }, target, reach)

// Contact begins where the bodies begin to overlap.
assert.strictEqual(hit([0, 100], [100, 100]), 0.6)
assert.strictEqual(hit([100, 0], [100, 130]), 0.5)
assert.strictEqual(hit([200, 100], [120, 100]), 0.75)
assert.strictEqual(hit([0, 100], [59, 100]), undefined, 'too short')
assert.strictEqual(hit([0, 100], [-100, 100]), undefined, 'away')
// Touching at an edge is no contact yet, but it is as soon as the shot goes on.
assert.strictEqual(hit([0, 100], [60, 100]), undefined, 'ends at the edge')
assert.strictEqual(hit([60, 100], [70, 100]), 0, 'goes on from the edge')
assert.strictEqual(hit([60, 0], [60, 200]), undefined, 'along the edge')
assert.strictEqual(hit([61, 0], [61, 200]) > 0, true, 'just inside of the edge')
// Point-blank: starts inside, also without any movement.
assert.strictEqual(hit([100, 100], [500, 100]), 0)
assert.strictEqual(hit([100, 100], [100, 100]), 0)
assert.strictEqual(hit([0, 0], [0, 0]), undefined)

// The movement of the tank counts too.
assert.strictEqual(hit([0, 100], [0, 100], { from: at(100, 100), to: at(0, 100) }), 0.6, 'driven into a shot')
assert.strictEqual(hit([0, 100], [50, 100], { from: at(100, 100), to: at(150, 100) }), undefined, 'drives away as fast as the shot')

// A shot that cuts 5 px of a corner hits with every length and phase of a step (R9, R14).
const speeds = [200, 400, 600], rates = [30, 60, 144]
for(const speed of speeds)
    for(const rate of rates)
        for(let phase = 0; phase < 1; phase += 0.05) {
            const step = speed / rate / Math.SQRT2
            // The lower left corner of the box is at 60, 135. The shot enters it this far above the corner.
            const above = 5 / Math.SQRT2
            let hits = 0
            for(let i = -40; i < 40; i++) {
                const [a, b] = [(i + phase) * step, (i + 1 + phase) * step]
                if(hit([60 + a, 135 - above + a], [60 + b, 135 - above + b]) !== undefined) hits++
            }
            assert(hits > 0, `${speed} px/s, ${rate} steps, phase ${phase}`)
        }

console.log('shots checks passed')
