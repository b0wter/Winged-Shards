// Run with: node tests/shots.check.js
const assert = require('assert')
require('./load')

const { contact, crossing } = require('../src/rules/shots.ts')

const at = (x, y) => ({ x, y })
const still = p => ({ from: p, to: p })
const tank = still(at(100, 100))
/** Contact of a shot that flies from one point to another in one step. With its thickness the area reaches 40 px forward and 35 px sideways. */
const hit = (from, to, target = tank, angle = 0) => contact({ from: at(...from), to: at(...to) }, target, angle, { length: 71, width: 61 }, 9)

// Contact begins where the shot gets into the area.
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

const speeds = [200, 400, 600], rates = [30, 60, 144]
for(const angle of [0, 30, 45, 90, 170, -100]) {
    const [cos, sin] = [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)]
    /** A point as seen from the hull. */
    const point = (ahead, beside) => [100 + ahead * cos - beside * sin, 100 + ahead * sin + beside * cos]
    // The area turns with the hull.
    for(const side of [1, -1]) {
        assert(hit(point(-100, 34.9 * side), point(100, 34.9 * side), tank, angle) > 0, `along the hull at ${angle}`)
        assert.strictEqual(hit(point(-100, 35.1 * side), point(100, 35.1 * side), tank, angle), undefined, `past the hull at ${angle}`)
        assert(hit(point(39.9 * side, -100), point(39.9 * side, 100), tank, angle) > 0, `across the hull at ${angle}`)
        assert.strictEqual(hit(point(40.1 * side, -100), point(40.1 * side, 100), tank, angle), undefined, `ahead of the hull at ${angle}`)
    }
    // A shot that cuts 5 px of a corner hits with every length and phase of a step (R9, R14).
    for(const speed of speeds)
        for(const rate of rates)
            for(let phase = 0; phase < 1; phase += 0.05) {
                const step = speed / rate / Math.SQRT2, above = 5 / Math.SQRT2
                let hits = 0
                for(let i = -40; i < 40; i++) {
                    const [a, b] = [(i + phase) * step, (i + 1 + phase) * step]
                    if(hit(point(-40 + a, 35 - above + a), point(-40 + b, 35 - above + b), tank, angle) !== undefined) hits++
                }
                assert(hits > 0, `hull at ${angle}, ${speed} px/s, ${rate} steps, phase ${phase}`)
            }
}

// The barrier is 60 px in front of the carrier and reaches 80 px to both sides (R6).
const pose = (x, y, angle = 0) => ({ x, y, angle })
const carrier = pose(0, 0)
const stop = (from, to, before = carrier, after = before) => crossing({ from: at(...from), to: at(...to) }, before, after)
assert.strictEqual(stop([70, 0], [50, 0]), 0.5)
assert.strictEqual(stop([50, 0], [70, 0]), undefined, 'from behind')
assert.strictEqual(stop([90, 0], [70, 0]), undefined, 'not there yet')
assert.strictEqual(stop([70, 0], [60, 0]), 1, 'ends on the line')
assert.strictEqual(stop([60, 0], [50, 0]), undefined, 'starts on the line')
assert.deepStrictEqual([80, 81, -80, -81].map(y => stop([70, y], [50, y])), [0.5, undefined, 0.5, undefined], 'the ends')
assert.strictEqual(stop([70, 70], [50, 90]), 0.5, 'where it crosses counts, not where it ends')
for(const angle of [30, 45, 170, -90]) {
    const turned = ([x, y]) => [x * Math.cos(angle * Math.PI / 180) - y * Math.sin(angle * Math.PI / 180) + 500, x * Math.sin(angle * Math.PI / 180) + y * Math.cos(angle * Math.PI / 180) + 300]
    const hull = pose(500, 300, angle)
    assert(Math.abs(stop(turned([70, 79]), turned([50, 79]), hull) - 0.5) < 1e-9, `hull at ${angle}`)
    assert.strictEqual(stop(turned([70, 81]), turned([50, 81]), hull), undefined, `hull at ${angle}`)
    assert.strictEqual(stop(turned([50, 0]), turned([70, 0]), hull), undefined, `hull at ${angle}`)
}
// The movement of the line counts too (R7).
assert.strictEqual(stop([65, 0], [65, 0], carrier, pose(10, 0)), 0.5, 'driven over a shot from the front')
assert.strictEqual(stop([65, 0], [65, 0], pose(10, 0), carrier), undefined, 'driven over a shot from behind')
assert.strictEqual(stop([65, 0], [75, 0], carrier, pose(20, 0)), 0.5, 'faster than a shot that flies ahead')
assert(stop([61, 50], [61, 50], carrier, pose(0, 0, -5)) > 0, 'turned over a shot from the front')
assert.strictEqual(stop([61, 50], [61, 50], pose(0, 0, -5), carrier), undefined, 'turned over a shot from behind')

// Step by step: no shot gets through or is stopped twice, and tank and line come in the same order with every length of a step (R9).
for(const speed of speeds)
    for(const rate of rates)
        for(let phase = 0; phase < 1; phase += 0.1)
            for(const [drive, turn] of [[0, 0], [70, 0], [-42, 0], [0, 120], [70, -120]])
                for(const [what, centre, expected] of [['nobody', undefined, 'line'], ['in front', 150, 'tank'], ['behind', -20, 'line'], ['reaches through', 40, 'tank']]) {
                    const time = i => (i + phase) / rate
                    // The shot reaches the line at time 0, so it is at its middle then.
                    const shotAt = i => at(60 - speed * time(i), 0)
                    const carrierAt = i => pose(drive * time(i), 0, turn * time(i))
                    const events = []
                    for(let i = -Math.ceil(rate / 2); i < rate / 4; i++) {
                        const path = { from: shotAt(i), to: shotAt(i + 1) }
                        const line = crossing(path, carrierAt(i), carrierAt(i + 1))
                        const body = centre === undefined ? undefined : contact(path, still(at(centre, 0)), 0, { length: 38, width: 34 }, 9)
                        if(line !== undefined) events.push([i + line, 'line'])
                        if(body !== undefined) events.push([i + body, 'tank'])
                    }
                    const name = `${what}, ${speed} px/s, ${rate} steps, phase ${phase}, driving ${drive}, turning ${turn}`
                    assert.strictEqual(events.filter(([, e]) => e === 'line').length, 1, name)
                    assert.strictEqual(events.sort(([a], [b]) => a - b)[0][1], expected, name)
                }

console.log('shots checks passed')
