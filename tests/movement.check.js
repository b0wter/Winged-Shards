// Run with: node tests/movement.check.js
const assert = require('assert')
require('./load')

const { drive, shortestTurn } = require('../src/rules/movement.ts')
const { AllTemplates } = require('../src/entities/templates/Tanks.ts')

const stepLengths = [1 / 30, 1 / 60, 1 / 144]

/** Turns until the turret points at the aim. Returns the seconds this took and every motion on the way. */
function swing(tank, { hull = 0, turret = 0, steering = 0, aim }, step) {
    const motions = [{ hull, turret }]
    const last = () => motions[motions.length - 1]
    while(Math.abs(shortestTurn(last().hull + last().turret, aim)) > 1e-9) {
        assert(motions.length * step < 10, 'the turret never gets there')
        motions.push(drive(last(), tank, { steering, aim }, step))
    }
    return { seconds: (motions.length - 1) * step, motions }
}

// The shorter way round, clockwise if both are the same.
for(const [from, to, turn] of [[0, 90, 90], [0, -90, -90], [170, -170, 20], [-170, 170, -20], [0, 180, 180], [0, -180, 180], [90, -90, 180], [30, -150 + 1e-10, 180], [0, 181, -179], [720, 10, 10]])
    assert(Math.abs(shortestTurn(from, to) - turn) < 1e-6, `from ${from} to ${to}: ${shortestTurn(from, to)}`)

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
            const still = drive(motions[motions.length - 1], tank, { steering: 0, aim }, step)
            assert(Math.abs(shortestTurn(still.turret, aim)) < 1e-9, `${name}: the turret rests on the aim`)
        }

        // F-01 R2: the hull carries the turret, so turning along is faster, also with half the steering.
        near(swing(tank, { steering: 1, aim: 180 }, step).seconds, 180 / (turretRate + hullRate), 'turning along')
        near(swing(tank, { steering: 0.5, aim: 180 }, step).seconds, 180 / (turretRate + hullRate / 2), 'turning along with half the steering')
        for(const steering of [1, -1, 0.5]) {
            let motion = { hull: 0, turret: 40 }
            for(let i = 1; i * step < 4; i++) {
                motion = drive(motion, tank, { steering, aim: 40 }, step)
                assert(Math.abs(motion.hull - steering * hullRate * i * step) < 1e-6, `${name}: hull rate`)
                assert(Math.abs(shortestTurn(motion.hull + motion.turret, 40)) < 1e-6, `${name}: the turret stays on the target`)
            }
        }
    }
}

console.log('movement checks passed')
