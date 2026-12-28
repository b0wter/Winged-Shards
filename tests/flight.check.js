// Run with: node tests/flight.check.js
const assert = require('assert')
require('./load')

const { fly, hasEnded, stageAt } = require('../src/rules/flight.ts')
const { Rocket, SwarmMissile } = require('../src/entities/templates/Missiles.ts')

const near = (value, expected, tolerance, what) => assert(Math.abs(value - expected) <= tolerance, `${what}: ${value} instead of ${expected}`)
const launch = (speed, direction) => ({ speed, direction, age: 0, way: 0 })
/** Flies for some seconds. `target` is a place, without it nothing is aimed at. Returns the flight and where it has got to. */
function flown(start, stages, seconds, rate, target) {
    let flight = start, x = 0, y = 0
    for(let i = 0; i < Math.round(seconds * rate); i++) {
        const radians = flight.direction * Math.PI / 180
        x += flight.speed * Math.cos(radians) / rate
        y += flight.speed * Math.sin(radians) / rate
        flight = fly(flight, stages, target && Math.atan2(target.y - y, target.x - x) * 180 / Math.PI, 1 / rate)
    }
    return { ...flight, x, y }
}

// The last stage that has begun counts.
const [first, second] = [{ from: 0.35 }, { from: 1 }]
assert.deepStrictEqual([0, 0.34, 0.35, 0.99, 1, 5].map(age => stageAt([first, second], age)), [undefined, undefined, first, first, second, second])
assert.strictEqual(stageAt([], 5), undefined)

const missile = [{ from: 0.35, turnRate: 80 }]
for(const rate of [30, 60, 144]) {
    // Without stages, without a target or before the first stage it flies straight on, also with a target behind it.
    for(const [stages, seconds, target] of [[[], 1, { x: -100, y: 50 }], [missile, 1, undefined], [missile, 1 / 3, { x: -100, y: 50 }], [[{ from: 0 }], 1, { x: -100, y: 50 }]]) {
        const { speed, direction, age, way } = flown(launch(450, 30), stages, seconds, rate, target)
        assert.deepStrictEqual([speed, direction], [450, 30])
        near(age, seconds, 0.5 / rate, 'age')
        near(way, 450 * age, 1e-6, 'way')
    }
    // It turns at its rate (one step more or less), by the shorter way, across 180 degrees too.
    for(const [direction, target, expected] of [[0, { x: 0, y: 1e6 }, 52], [0, { x: 0, y: -1e6 }, -52], [170, { x: -1e6, y: -1e6 }, 222], [-170, { x: -1e6, y: 1e6 }, -222]])
        near(flown(launch(450, direction), missile, 1, rate, target).direction, expected, 80 / rate + 1e-6, `turning from ${direction} at ${rate} steps`)
    // It does not turn beyond its target.
    near(flown(launch(450, 0), missile, 1.5, rate, { x: 1e6, y: 1e5 }).direction, 5.71, 0.05, `aiming at ${rate} steps`)
    // The same place at any number of steps per second, within one step of flight.
    const { x, y } = flown(launch(450, 0), missile, 2, rate, { x: 1e6, y: 1e6 }), exact = flown(launch(450, 0), missile, 2, 5760, { x: 1e6, y: 1e6 })
    near(Math.hypot(x - exact.x, y - exact.y), 0, 450 / rate, `place at ${rate} steps`)
    // One that circles ends after twice its range: at 450 px/s and 1200 px after 5.33 s, like the time limit before.
    let flight = launch(450, 0), steps = 0
    while(!hasEnded(flight, 100, 1200) && steps < 10 * rate) { flight = fly(flight, missile, flight.direction + 90, 1 / rate); steps++ }
    near(steps / rate, 5.333, 1 / rate, `end at ${rate} steps`)
}

// With an engine the place does not depend on the step rate either: rocket and swarm missile of F-07.
const [rocket, swarm] = [Rocket, SwarmMissile].map(({ velocity, stages: [{ from, engine }] }) => ({ launch: velocity, from, ...engine }))
assert.deepStrictEqual([rocket, swarm], [{ launch: 150, from: 0.4, acceleration: 900, topSpeed: 700 }, { launch: 200, from: 0.25, acceleration: 800, topSpeed: 450 }])
assert.deepStrictEqual([Rocket.homing, Rocket.stages.some(stage => stage.turnRate)], [undefined, false])
for(const { launch: speed, from, acceleration, topSpeed } of [rocket, swarm]) {
    const accelerating = (topSpeed - speed) / acceleration
    const placeAt = time => {
        const running = Math.max(0, time - from), during = Math.min(running, accelerating)
        return speed * (time - running + during) + acceleration * during ** 2 / 2 + topSpeed * (running - during)
    }
    if(speed === rocket.launch) [[0.4, 60, 0.01], [1.01, 320, 5]].forEach(([time, place, tolerance]) => near(placeAt(time), place, tolerance, 'the rocket of F-07'))
    for(const rate of [30, 60, 144])
        for(let steps = 1; steps <= 2 * rate; steps++) {
            const { x, speed: next } = flown(launch(speed, 0), [{ from, engine: { acceleration, topSpeed } }], steps / rate, rate)
            near(x, placeAt(steps / rate), 1, `place after ${steps} of ${rate} steps`)
            if(steps / rate >= from + accelerating) assert.strictEqual(next, topSpeed)
        }
}
// A stage without an engine keeps the speed that the one before has reached.
near(flown(launch(150, 0), [{ from: 0.4, engine: rocket }, { from: 0.6 }], 2, 60).speed, 150 + 900 * 0.2, 900 / 60, 'speed after the engine')

// The range is measured in a straight line.
const way = way => ({ ...launch(400, 0), way })
assert.deepStrictEqual([[499, 499], [500, 500], [999, 499], [1000, 0]].map(([flown, distance]) => hasEnded(way(flown), distance, 500)), [false, true, false, true])

console.log('flight checks passed')
