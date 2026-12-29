// Run with: node tests/shots.check.js
const assert = require('assert')
require('./load')

const { contact, crossing, wallContact } = require('../src/rules/shots.ts')
const { AllTemplates } = require('../src/entities/templates/Tanks.ts')

const at = (x, y) => ({ x, y })
const still = p => ({ from: p, to: p })
const tank = still(at(100, 100))
/** When a shot touches that flies from one point to another in one step. With its thickness the area reaches 40 px forward and 35 px sideways. */
const hit = (from, to, target = tank, angle = 0) => contact({ from: at(...from), to: at(...to) }, target, angle, { length: 71, width: 61 }, 9)?.at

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

// F-04 R1: the edge that the centre of a bolt crosses decides the side. For a Broadsword it is 23.5 px in front of and behind the centre and 21.5 px beside it.
const broadsword = { length: 38, width: 34 }, fighter = { length: 22, width: 36 }
for(const angle of [0, 30, 90, 170, -100]) {
    const turned = degrees => (degrees + angle) * Math.PI / 180
    const place = ([ahead, beside]) => at(300 + ahead * Math.cos(turned(0)) - beside * Math.sin(turned(0)), 200 + ahead * Math.sin(turned(0)) + beside * Math.cos(turned(0)))
    const move = (p, degrees, way) => at(p.x + way * Math.cos(turned(degrees)), p.y + way * Math.sin(turned(degrees)))
    const flight = (from, degrees, way) => ({ from, to: move(from, degrees, way) })
    const centre = place([0, 0])
    /** Side of a shot that flies through the given point, as seen from the tank. */
    const through = (point, degrees, area = broadsword) => contact(flight(move(place(point), degrees, -100), degrees, 200), still(centre), angle, area, 9)?.side
    /** Side of a shot that starts at the given point. */
    const inside = (point, degrees) => contact(flight(place(point), degrees, 5), still(centre), angle, broadsword, 9)
    const expectSide = (actual, side, what) => assert.strictEqual(actual, side, `${what}, hull at ${angle}`)

    const expectAngle = (met, steep, what) => assert(Math.abs(met.angle - steep) < 1e-6, `${what}, hull at ${angle}: ${met.angle} instead of ${steep} degrees`)

    for(const [side, flights] of Object.entries({ rear: [0, 42, -42], left: [43, 90, 137], right: [-43, -90, -137], front: [138, -138, 180] }))
        for(const degrees of flights)
            expectSide(through([0, 0], degrees), side, `at the centre with ${degrees}`)
    expectSide(through([0, 0], 55, fighter), 'rear', 'fighter with 55')
    expectSide(through([0, 0], 56, fighter), 'left', 'fighter with 56')
    // Flat hits: the direction alone would call both a front hit.
    expectSide(through([13.5, -21.5], 170), 'left', 'flat, beside')
    expectSide(through([23.5, -11.5], 170), 'front', 'flat, in front')
    // Exactly at a corner, and just beside it.
    for(const [side, beside] of [['right', 1], ['left', -1]]) {
        expectSide(through([23.5, 21.5 * beside], -135 * beside), 'front', 'front corner')
        expectSide(through([-23.5, 21.5 * beside], -45 * beside), 'rear', 'rear corner')
        expectSide(through([23.4, 21.5 * beside], -135 * beside), side, 'beside the front corner')
        expectSide(through([-23.4, 21.5 * beside], -45 * beside), side, 'beside the rear corner')
    }
    for(const [degrees, side, steep] of [[180, 'front', 90], [135, 'front', 45], [90, 'left', 90], [-90, 'right', 90], [0, 'rear', 90], [30, 'rear', 60]]) {
        const met = inside([10, 0], degrees)
        assert.deepStrictEqual([met.at, met.side], [0, side], `starts inside with ${degrees}, hull at ${angle}`)
        expectAngle(met, steep, `starts inside with ${degrees}`)
    }

    // F-04 R12: the angle between the way of the shot and the edge, through the middle of every edge and from both directions.
    for(const [side, point, straight] of [['front', [23.5, 0], 180], ['left', [0, -21.5], 90], ['right', [0, 21.5], -90], ['rear', [-23.5, 0], 0]])
        for(const steep of [90, 60, 45, 30, 15, 5])
            for(const sign of [1, -1]) {
                const degrees = straight + sign * (90 - steep)
                const met = contact(flight(move(place(point), degrees, -100), degrees, 101), still(centre), angle, broadsword, 9)
                expectSide(met?.side, side, `${steep} degrees`)
                expectAngle(met, steep, side)
                // R13: along the edge to where the shot goes, so the same angle lies between both directions.
                if(steep < 90)
                    assert(Math.abs(Math.cos((met.along - degrees - angle) * Math.PI / 180) - Math.cos(steep * Math.PI / 180)) < 1e-9, `${side} at ${steep} degrees, hull at ${angle}: along ${met.along}`)
            }

    // Both move. The bolt is level with the edge of the side at time 0, and 2.5 px in front of the front edge.
    for(const rate of [30, 60, 144])
        for(let phase = 0; phase < 1; phase += 0.1) {
            const metAt = (shotAt, speed) => {
                for(let i = -10; i < rate; i++) {
                    const [a, b] = [i + phase, i + phase + 1].map(t => t / rate), tankAt = t => move(centre, 0, speed * t)
                    const met = contact({ from: shotAt(a), to: shotAt(b) }, { from: tankAt(a), to: tankAt(b) }, angle, broadsword, 9)
                    if(met) return met
                }
            }
            const sideAt = (...args) => metAt(...args)?.side
            const what = `${rate} steps, phase ${phase}`
            const crossing = t => move(place([26, -21.5]), 90, 400 * t)
            expectSide(sideAt(crossing, 0), undefined, `past the standing tank, ${what}`)
            expectSide(sideAt(crossing, 65), 'front', `driven into a crossing shot, ${what}`)
            expectSide(sideAt(t => move(place([26, 0]), 0, 50 * t), 65), 'front', `slow shot, ${what}`)
            expectSide(sideAt(t => move(place([-5, 8]), 0, 65 * t), 65), 'front', `moves with the tank, ${what}`)
            // Seen from the driving tank the bolt comes at a slant: flat at the front, almost straight at the side.
            const slant = Math.atan2(65, 400) * 180 / Math.PI
            expectAngle(metAt(crossing, 65), slant, `driven into a crossing shot, ${what}`)
            expectAngle(metAt(t => move(place([0, -21.5]), 90, 400 * t), 65), 90 - slant, `into the side, ${what}`)
            expectAngle(metAt(t => move(place([26, 0]), 0, 50 * t), 65), 90, `slow shot, ${what}`)
            expectAngle(metAt(t => move(place([-5, 8]), 0, 65 * t), 65), 90, `moves with the tank, ${what}`)
        }
}

// The hull counts with one direction per step, so the length of a step can only change the side of shots whose line of flight
// passes close to a corner. A flat one can still come in further away from it.
for(const { modelName, angularSpeed: turn, hitArea } of AllTemplates.filter(t => t.modelName !== 'TEST TEST'))
    for(let degrees = 0; degrees < 360; degrees += 10)
        for(let offset = -30; offset <= 30; offset++) {
            const [cos, sin] = [Math.cos(degrees * Math.PI / 180), Math.sin(degrees * Math.PI / 180)]
            const shotAt = t => at(cos * 400 * t - sin * offset, sin * 400 * t + cos * offset)
            const first = rate => {
                for(let i = -Math.ceil(rate / 8); i < rate / 8; i++) {
                    const path = { from: shotAt(i / rate), to: shotAt((i + 1) / rate) }
                    const met = contact(path, still(at(0, 0)), turn * i / rate, hitArea, 9)
                    if(met) return { side: met.side, angle: turn * i / rate * Math.PI / 180 }
                }
            }
            const exact = first(6000)
            for(const rate of [30, 60, 144]) {
                const met = first(rate)
                // Whether a shot at the edge hits at all is not the question here.
                if(!met || !exact || met.side === exact.side) continue
                const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [a * (hitArea.length + 9) / 2, b * (hitArea.width + 9) / 2])
                    .map(([ahead, beside]) => [ahead * Math.cos(exact.angle) - beside * Math.sin(exact.angle), ahead * Math.sin(exact.angle) + beside * Math.cos(exact.angle)])
                const distance = Math.min(...corners.map(([x, y]) => Math.abs(y * cos - x * sin - offset)))
                assert(distance <= (rate === 30 ? 3.5 : 2.5), `${modelName}, flies ${distance} px past a corner, flight ${degrees}, offset ${offset}, ${rate} steps: ${met.side} instead of ${exact.side}`)
            }
        }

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
                        const body = centre === undefined ? undefined : contact(path, still(at(centre, 0)), 0, { length: 38, width: 34 }, 9)?.at
                        if(line !== undefined) events.push([i + line, 'line'])
                        if(body !== undefined) events.push([i + body, 'tank'])
                    }
                    const name = `${what}, ${speed} px/s, ${rate} steps, phase ${phase}, driving ${drive}, turning ${turn}`
                    assert.strictEqual(events.filter(([, e]) => e === 'line').length, 1, name)
                    assert.strictEqual(events.sort(([a], [b]) => a - b)[0][1], expected, name)
                }

// Wall hits: single wall tile at column 14, row 21 -> x in [448, 480], y in [672, 704].
const wall = (col, row) => col === 14 && row === 21
const hitWall = (from, to, thickness = 9) => wallContact({ from: at(...from), to: at(...to) }, thickness, 32, wall)

// Approaches wall from outside and enters the thickness margin (448 - 4.5 = 443.5).
assert.strictEqual(hitWall([433.5, 688], [453.5, 688]), 0.5)
// Ends exactly at the margin edge: touching does not count yet.
assert.strictEqual(hitWall([433.5, 688], [443.5, 688]), undefined)
// Flies parallel just outside the thickness margin (4.6 px away > 4.5 px).
assert.strictEqual(hitWall([443.4, 650], [443.4, 720]), undefined)
// Flies parallel inside the thickness margin (4.4 px away < 4.5 px).
assert(hitWall([443.6, 650], [443.6, 720]) > 0)
// Enemy right next to the wall (2 px away or on the border) firing INTO the wall is stopped immediately.
assert.strictEqual(hitWall([446, 688], [452.67, 688]), 0, '2 px from wall firing into it')
assert.strictEqual(hitWall([448, 688], [454.67, 688]), 0, 'on wall border firing into it')
// Wide projectile (FusionGun, thickness 44 -> radius 22) 8 px from wall firing into it.
assert.strictEqual(hitWall([440, 688], [443.33, 688], 44), 0, 'wide shot next to wall firing into it')
// Fast shot completely crossing a 32 px wall in a single step cannot tunnel through.
assert(hitWall([430, 688], [500, 688], 6) > 0, 'fast shot across full wall tile')
// Shot spawned strictly inside solid wall is always stopped regardless of direction.
assert.strictEqual(hitWall([460, 688], [450, 688]), 0, 'spawned inside wall moving left')
assert.strictEqual(hitWall([460, 688], [470, 688]), 0, 'spawned inside wall moving right')
// Enemy next to the wall firing AWAY from it is not eaten by the wall behind it.
assert.strictEqual(hitWall([446, 688], [439.33, 688]), undefined, '2 px from wall firing away')
assert.strictEqual(hitWall([448, 688], [441.33, 688]), undefined, 'on wall border firing away')
assert.strictEqual(hitWall([440, 688], [436.67, 688], 44), undefined, 'wide shot next to wall firing away')
// Multiple tiles: picks the earliest hit along the step.
const twoWalls = (col, row) => (col === 14 || col === 15) && row === 21
assert.strictEqual(wallContact({ from: at(433.5, 688), to: at(533.5, 688) }, 9, 32, twoWalls), 0.1)
// Tank in front of wall vs behind wall: order is decided by `at`.
const shotToWall = { from: at(400, 688), to: at(460, 688) }
const wallAt = wallContact(shotToWall, 9, 32, wall)
const frontTankAt = contact(shotToWall, still(at(420, 688)), 0, { length: 22, width: 36 }, 9).at
const behindTankAt = contact(shotToWall, still(at(490, 688)), 0, { length: 22, width: 36 }, 9)
assert(frontTankAt < wallAt, 'hits tank standing in front of wall first')
assert.strictEqual(behindTankAt, undefined, 'does not hit tank behind wall before wall hit')

console.log('shots checks passed')
