// Run with: node tests/movement.check.js
const assert = require('assert')
require('./load')

const { drive, shortestTurn, speedAfterObstacles, movedCloser, velocityInContact } = require('../src/rules/movement.ts')
const { AllTemplates } = require('../src/entities/templates/Tanks.ts')

const stepLengths = [1 / 30, 1 / 60, 1 / 144]

/** Turns until the turret points at the aim. Returns the seconds this took and every motion on the way. */
function swing(tank, { hull = 0, turret = 0, steering = 0, aim }, step) {
    const motions = [{ speed: 0, hull, turret }]
    const last = () => motions[motions.length - 1]
    while(Math.abs(shortestTurn(last().hull + last().turret, aim)) > 1e-9) {
        assert(motions.length * step < 10, 'the turret never gets there')
        motions.push(drive(last(), tank, { throttle: 0, steering, aim }, step))
    }
    return { seconds: (motions.length - 1) * step, motions }
}

// The shorter way round, clockwise if both are the same.
for(const [from, to, turn] of [[0, 90, 90], [0, -90, -90], [170, -170, 20], [-170, 170, -20], [0, 180, 180], [0, -180, 180], [90, -90, 180], [30, -150 + 1e-10, 180], [0, 181, -179], [720, 10, 10]])
    assert(Math.abs(shortestTurn(from, to) - turn) < 1e-6, `from ${from} to ${to}: ${shortestTurn(from, to)}`)

/** Drives until the speed reaches `target`. Returns seconds and pixels on the way. */
function driveTo(tank, speed, throttle, target, step) {
    let motion = { speed, hull: 0, turret: 0 }, steps = 0, distance = 0
    while(Math.abs(motion.speed - target) > 1e-9) {
        assert(steps++ * step < 10, `the speed never gets from ${speed} to ${target}`)
        const next = drive(motion, tank, { throttle, steering: 0, aim: 0 }, step)
        const [low, high] = [Math.min(speed, target), Math.max(speed, target)]
        assert(next.speed >= low - 1e-9 && next.speed <= high + 1e-9, `from ${speed} to ${target}: overshoots to ${next.speed}`)
        distance += (motion.speed + next.speed) / 2 * step
        motion = next
    }
    const still = drive(motion, tank, { throttle, steering: 0, aim: 0 }, step).speed
    if(target === throttle * tank.maxSpeed) assert(Math.abs(still - target) < 1e-9, 'the target speed is kept')
    return { seconds: steps * step, distance }
}

// F-01 R1 and R2, F-07 R10: hull and turret in degrees per second. After tuning, these numbers change with the tanks.
assert.deepStrictEqual(Object.fromEntries(AllTemplates.map(t => [t.modelName, [t.angularSpeed, t.turretAngularSpeed]])), {
    'TEST TEST': [240, 360], Broadsword: [90, 120], Claymore: [60, 90], Lance: [45, 75], Hornet: [120, 180], Bumblebee: [120, 150], Wasp: [150, 240]
})

for(const template of AllTemplates) {
    const tank = template.instantiate(), name = template.modelName
    const { angularSpeed: hullRate, turretAngularSpeed: turretRate } = template

    // F-01 R2: steering never drags the turret off a target that stands still.
    assert(turretRate >= hullRate + 30, `${name}: turret ${turretRate}, hull ${hullRate}`)

    for(const step of stepLengths) {
        const near = (actual, expected, what) => assert(Math.abs(actual - expected) <= step + 1e-9, `${name}, step ${step}, ${what}: ${actual} instead of ${expected}`)

        // F-01 R1: the turret needs its rate for the way, and never moves away from the aim or past it.
        for(const [turret, aim, way] of [[0, 90, 90], [0, -90, -90], [0, 180, 180], [0, -180, 180], [135, -135, 90], [-135, 135, -90]]) {
            const { seconds, motions } = swing(tank, { turret, aim }, step)
            near(seconds, Math.abs(way) / turretRate, `turret from ${turret} to ${aim}`)
            motions.slice(1).forEach((m, i) => assert((m.turret - motions[i].turret) * way > 0 && Math.abs(m.turret - turret) <= Math.abs(way) + 1e-9, `${name}: turret from ${turret} to ${aim} at ${m.turret}`))
            const still = drive(motions[motions.length - 1], tank, { throttle: 0, steering: 0, aim }, step)
            assert(Math.abs(shortestTurn(still.turret, aim)) < 1e-9, `${name}: the turret rests on the aim`)
        }

        // F-01 R2: the hull carries the turret, so turning along is faster, also with half the steering.
        near(swing(tank, { steering: 1, aim: 180 }, step).seconds, 180 / (turretRate + hullRate), 'turning along')
        near(swing(tank, { steering: 0.5, aim: 180 }, step).seconds, 180 / (turretRate + hullRate / 2), 'turning along with half the steering')
        for(const steering of [1, -1, 0.5]) {
            let motion = { speed: 0, hull: 0, turret: 40 }
            for(let i = 1; i * step < 4; i++) {
                motion = drive(motion, tank, { throttle: 0, steering, aim: 40 }, step)
                assert(Math.abs(motion.hull - steering * hullRate * i * step) < 1e-6, `${name}: hull rate`)
                assert(Math.abs(shortestTurn(motion.hull + motion.turret, 40)) < 1e-6, `${name}: the turret stays on the target`)
            }
        }

        // Without an aim the turret turns straight ahead and stays there, also while the hull turns.
        let resting = { speed: 0, hull: 0, turret: 90 }
        for(let i = 1; i * step < 4; i++) {
            resting = drive(resting, tank, { throttle: 0, steering: 1 }, step)
            assert(Math.abs(resting.turret - Math.max(0, 90 - turretRate * i * step)) < 1e-6, `${name}: turret without an aim at ${resting.turret}`)
        }

        // F-01 R4 and R5: time and distance follow from the rates, forwards and backwards, also with half the input.
        const { maxSpeed, acceleration, braking } = template
        const changes = [
            ['to full speed', 0, 1, maxSpeed, acceleration],
            ['to half speed', 0, 0.5, maxSpeed / 2, acceleration],
            ['to full reverse', 0, -1, -0.6 * maxSpeed, acceleration],
            ['to half reverse', 0, -0.5, -0.3 * maxSpeed, acceleration],
            ['rolling to a stop', maxSpeed, 0, 0, braking],
            ['rolling to a stop in reverse', -0.6 * maxSpeed, 0, 0, braking],
            ['asking for less', maxSpeed, 0.5, maxSpeed / 2, braking]
        ]
        for(const [what, from, throttle, to, rate] of changes) {
            const { seconds, distance } = driveTo(tank, from, throttle, to, step)
            near(seconds, Math.abs(to - from) / rate, what)
            // Only whole steps are counted, so the tank has already driven a bit at its new speed.
            const surplus = to * (seconds - Math.abs(to - from) / rate)
            assert(Math.abs(distance - surplus - Math.sign(to - from) * (to ** 2 - from ** 2) / (2 * rate)) < 2, `${name}, step ${step}, ${what}: ${distance} px`)
        }
        // F-01 R5: the opposite input brakes harder and then accelerates. The way through 0 takes the same time with every step.
        for(const [from, throttle, to] of [[maxSpeed, -1, -0.6 * maxSpeed], [-0.6 * maxSpeed, 1, maxSpeed]])
            near(driveTo(tank, from, throttle, to, step).seconds, Math.abs(from) / (braking + acceleration) + Math.abs(to) / acceleration, `turning around from ${from}`)
        const time = 0.2, turned = Array.from({ length: Math.round(time / step) }).reduce(m => drive(m, tank, { throttle: -1, steering: 0, aim: 0 }, step), { speed: 10, hull: 0, turret: 0 })
        const expected = -Math.min(0.6 * maxSpeed, (Math.round(time / step) * step - 10 / (braking + acceleration)) * acceleration)
        assert(Math.abs(turned.speed - expected) < 1e-9, `${name}, step ${step}: ${turned.speed} instead of ${expected} after turning around`)
    }
}

// F-01 R7: an obstacle limits the speed to twice the share it leaves, but to no less than half the top speed while pushing.
const along = (speed, degrees) => ({ x: speed * Math.cos(degrees * Math.PI / 180), y: 0 })
const walled = { maxSpeed: 60, acceleration: 40, braking: 100, angularSpeed: 60, turretAngularSpeed: 90 }
for(const [top, forwards] of [[60, 1], [-36, -1]]) {
    const cosine = degrees => Math.cos(degrees * Math.PI / 180)
    for(const [degrees, pushing, released] of [[0, 1, 1], [30, 1, 1], [59, 1, 1], [60, 1, 1], [61, 2 * cosine(61), 2 * cosine(61)], [75, 2 * cosine(75), 2 * cosine(75)], [80, 0.5, 2 * cosine(80)], [90, 0.5, 0]])
        for(const [throttle, part] of [[forwards, pushing], [0.5 * forwards, pushing], [0, released], [-forwards, released]])
            for(const speed of [top, top / 2, top / 10]) {
                const actual = speedAfterObstacles(speed, along(speed, degrees), walled, throttle)
                // A speed below the limit stays as it is.
                const expected = Math.sign(top) * Math.min(Math.abs(speed), Math.abs(top) * part)
                assert(Math.abs(actual - expected) < 1e-6, `${speed} px/s at ${degrees} degrees to a wall, throttle ${throttle}: ${actual} instead of ${expected}`)
            }
}
assert.strictEqual(speedAfterObstacles(0, { x: 0, y: 0 }, walled, 1), 0)
// F-03 R11: faster than the top speed, a tank keeps its speed without an obstacle and brakes. At a wall the limits hold at once.
for(const [top, throttle] of [[60, 1], [-36, -1]]) {
    const speed = top / 0.6
    for(const degrees of [0, 30, 59])
        assert.strictEqual(speedAfterObstacles(speed, along(speed, degrees), walled, throttle), speed)
    for(const [degrees, part] of [[75, 2 * Math.cos(75 * Math.PI / 180)], [90, 0.5]])
        assert(Math.abs(speedAfterObstacles(speed, along(speed, degrees), walled, throttle) - top * part) < 1e-6)
}

// F-01 R7: the wall takes its part again with every step, and the speed must not decay. It arrives at the same speed from below and from above.
for(const step of stepLengths)
    for(const [throttle, top] of [[1, 60], [-1, -36]])
        for(const degrees of [30, 59, 61, 75, 90])
            for(const start of [0, top]) {
                let speed = start
                for(let i = 0; i * step < 10; i++)
                    speed = drive({ speed: speedAfterObstacles(speed, along(speed, degrees), walled, throttle), hull: 0, turret: 0 }, walled, { throttle, steering: 0, aim: 0 }, step).speed
                const limit = Math.abs(top) * Math.min(1, Math.max(0.5, 2 * Math.cos(degrees * Math.PI / 180)))
                // The acceleration of one step may come on top.
                assert(Math.abs(speed) > limit - 1e-6 && Math.abs(speed) <= Math.min(Math.abs(top), limit + walled.acceleration * step) + 1e-6, `${degrees} degrees, step ${step}, from ${start}: ${speed} instead of ${limit}`)
            }

// F-01 R8: only the part towards tanks that are closer than 48 px is dropped.
const me = { x: 100, y: 100 }
const contact = (velocity, ...others) => velocityInContact(me, velocity, others.map(([x, y]) => ({ x: me.x + x, y: me.y + y })))
const same = (actual, x, y, what) => assert(Math.hypot(actual.x - x, actual.y - y) < 1e-6, `${what}: ${actual.x}, ${actual.y}`)
same(contact({ x: 50, y: 20 }, [47, 0]), 0, 20, 'towards a tank')
same(contact({ x: 50, y: 20 }, [48, 0]), 50, 20, 'towards a tank out of reach')
same(contact({ x: -50, y: 20 }, [30, 0]), -50, 20, 'away from an overlapping tank')
same(contact({ x: 30, y: 0 }, [30, 30]), 15, -15, 'at an angle')
same(contact({ x: 50, y: 20 }, [0, 0]), 50, 20, 'on the same spot')
same(contact({ x: 50, y: 20 }), 50, 20, 'alone')
same(contact({ x: 50, y: 20 }, [40, 0], [0, 40]), 0, 0, 'into a corner of two tanks')
same(contact({ x: -50, y: 20 }, [40, 0], [0, 40]), -50, 0, 'between two tanks, away from one')
// The tank on the left is behind and does not count, so the tank slides past the one in front.
for(const others of [[[-32, -24], [30, 30]], [[30, 30], [-32, -24]]])
    same(contact({ x: 30, y: 0 }, ...others), 15, -15, 'with a tank behind')
// Avoiding the first tank would push into the second one.
for(const others of [[[40, 10], [30, -30]], [[30, -30], [40, 10]]])
    same(contact({ x: 50, y: 0 }, ...others), 0, 0, 'into a wedge of two tanks')

// F-01 R8: a movement counts if it led closer to a tank that was in contact at its start.
for(const [what, move, others, expected] of [
    ['towards', [1, 0], [[40, 0]], true],
    ['at an angle, as along a wall', [1, 0], [[24, 32]], true],
    ['past it', [0, 1], [[40, 0]], false],
    ['away', [-1, 0], [[40, 0]], false],
    ['away from an overlapping tank', [-1, 0], [[5, 0]], false],
    ['standing still', [0, 0], [[40, 0]], false],
    ['into contact', [2, 0], [[49, 0]], false],
    ['from the same spot', [1, 0], [[0, 0]], false],
    ['away from one, towards another', [1, 0], [[-40, 0], [24, 32]], true],
    ['between two', [0, 1], [[-40, 0], [40, 0]], false]
])
    assert.strictEqual(movedCloser(me, { x: me.x + move[0], y: me.y + move[1] }, others.map(([x, y]) => ({ x: me.x + x, y: me.y + y }))), expected, `movement ${what}`)

console.log('movement checks passed')
