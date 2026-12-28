// Run with: node tests/touch.check.js
const assert = require('assert')
require('./load')

const { NoTouches, Switch, deflection, land, lift, move, readTouches, steer } = require('../src/rules/touch.ts')
const { readPad } = require('../src/rules/input.ts')
const { drive, shortestTurn } = require('../src/rules/movement.ts')
const { AllTemplates } = require('../src/entities/templates/Tanks.ts')

const at = (x, y) => ({ x, y })
const near = (actual, expected, what) => assert(Math.abs(actual - expected) < 1e-9, `${what}: ${actual} instead of ${expected}`)

// F-05 R2: each half has one stick, also beside the picture. Its centre is where the finger lands.
let touches = land(land(NoTouches, 5, at(-80, 600), true), 7, at(1980, 700), true)
assert.deepStrictEqual([touches.left.finger, touches.right.finger], [5, 7])
assert.deepStrictEqual(deflection(touches.left), at(0, 0))
assert.strictEqual(land(NoTouches, 1, at(959, 500), true).left.finger, 1)
assert.strictEqual(land(NoTouches, 1, at(960, 500), true).right.finger, 1)
// A second finger does nothing, and does not take over later either.
touches = move(land(touches, 9, at(300, 300), true), 9, at(500, 300))
assert.deepStrictEqual([touches.left.finger, deflection(touches.left)], [5, at(0, 0)])
// A stick follows its finger across the middle.
touches = move(touches, 5, at(1500, 600))
assert.deepStrictEqual(deflection(touches.left), at(1, 0))
touches = lift(touches, [7, 9])
assert.deepStrictEqual([touches.left, touches.right.finger], [undefined, 7])
assert.strictEqual(move(touches, 9, at(0, 0)).left, undefined)

// R3 and R4: sticks of 150 px, here with the hull to the right. The edge of the right one fires group 0.
const pushed = (side, x, y) => readTouches(move(land(NoTouches, 1, at(side === 'left' ? 300 : 1500, 700), false), 1, at((side === 'left' ? 300 : 1500) + x, 700 + y)), 0)
near(pushed('left', 67.5, 0).throttle, 0.5, 'half speed')
near(pushed('left', 105, 0).throttle, 1, 'full speed')
near(pushed('left', 900, 0).throttle, 1, 'far beyond the edge')
near(pushed('left', -900, 0).throttle, -1, 'backwards')
// The dead zone is round: 29 px in any direction do nothing, 31 px do.
for(let angle = 0; angle < 360; angle += 15) {
    const input = share => pushed('left', Math.cos(angle * Math.PI / 180) * share, Math.sin(angle * Math.PI / 180) * share)
    assert.deepStrictEqual([input(29).throttle, input(29).steering], [0, 0], `dead zone at ${angle}`)
    assert(input(31).throttle !== 0 || input(31).steering !== 0, `beyond the dead zone at ${angle}`)
}
assert.strictEqual(pushed('left', 150, 0).aim, undefined)
// It aims from 0.05 on, 7.5 px, in every direction. A gamepad still needs 0.5.
for(let angle = -165; angle <= 180; angle += 15) {
    const [x, y] = [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)]
    const pad = share => readPad({ index: 0, axes: [0, 0, x * share, y * share], buttons: [] }).aim
    assert.strictEqual(pushed('right', x * 7, y * 7).aim, undefined, `too little to aim at ${angle}`)
    near(pushed('right', x * 8, y * 8).aim.direction, angle, 'aim just above the threshold')
    assert.strictEqual(pushed('right', x * 8, y * 8).triggers.includes(true), false, 'aims without firing')
    assert.strictEqual(pad(0.49), undefined, `gamepad at ${angle}`)
    near(pad(0.51).direction, angle, 'gamepad just above its threshold')
}
near(pushed('right', 0, 105).aim.direction, 90, 'aim')
assert.deepStrictEqual([0.8, 0.89, 0.9, 1, 3].map(share => pushed('right', 0, -150 * share).triggers[0]), [false, false, true, true, true])
near(pushed('right', -400, 400).aim.direction, 135, 'aim beyond the edge')
assert.strictEqual(pushed('left', 150, 0).triggers.includes(true), false, 'the left stick does not fire')

// R5: a tap on the switch holds group 1, the next one lets it go. It is no stick, and without a switch the place is one.
const on = land(NoTouches, 1, at(Switch.x + 69, Switch.y), true)
assert.deepStrictEqual([on.isSwitchOn, on.right], [true, undefined])
assert.deepStrictEqual(readTouches(on, 0).triggers, [false, true, false, false, false, false])
assert.strictEqual(readTouches(lift(on, []), 0).triggers[1], true, 'stays on')
assert.strictEqual(land(lift(on, []), 2, at(Switch.x, Switch.y), true).isSwitchOn, false)
assert.strictEqual(land(NoTouches, 1, at(Switch.x + 71, Switch.y), true).right.finger, 1)
const without = land(NoTouches, 1, at(Switch.x, Switch.y), false)
assert.deepStrictEqual([without.isSwitchOn, without.right.finger], [false, 1])

// R3: the tank drives to where the stick points, whatever its hull does.
const stickAt = (direction, isReversing = false) => {
    const [x, y] = [Math.cos(direction * Math.PI / 180) * 150, Math.sin(direction * Math.PI / 180) * 150]
    return { ...move(land(NoTouches, 1, at(300, 700), false), 1, at(300 + x, 700 + y)), isReversing }
}
const byRate = [...AllTemplates].sort((a, b) => a.angularSpeed - b.angularSpeed), [slowest, fastest] = [byRate[0], byRate[byRate.length - 1]]

/** Holds the stick for 6 seconds, enough for the slowest tank, like the scene with one step per frame. */
function hold(tank, hull, direction, step) {
    let motion = { speed: 0, hull, turret: 0 }, touches = stickAt(direction), turned = 0
    const modes = new Set()
    for(let time = 0; time < 6; time += step) {
        const input = steer(touches, motion.hull), next = drive(motion, tank, input, step)
        modes.add(input.isReversing)
        turned += Math.abs(next.hull - motion.hull)
        motion = next
        touches = { ...touches, isReversing: input.isReversing }
    }
    return { ...motion, turned, modes: [...modes] }
}

for(const tank of [slowest, fastest])
    for(const step of [1 / 30, 1 / 60, 1 / 144])
        for(const hull of [1, 37, 91, 179, -179, -100])
            for(let direction = 0; direction < 360; direction += 45) {
                const what = `${tank.modelName}, hull ${hull}, stick ${direction}, step ${step}`
                const off = Math.abs(shortestTurn(hull, direction)), backs = off > 135
                const end = hold(tank, hull, direction, step)
                assert.deepStrictEqual(end.modes, [backs], `${what}: keeps its mode`)
                near(end.speed, tank.maxSpeed * (backs ? -0.6 : 1), `${what}: speed`)
                assert(Math.abs(shortestTurn(end.hull, backs ? direction + 180 : direction)) < 0.1, `${what}: ends at ${end.hull}`)
                // The short way, neither past the target nor to and fro.
                assert(end.turned <= (backs ? 180 - off : off) + 1e-6, `${what}: turns ${end.turned}`)
            }

// Slower while the hull is off, but not for small corrections. Sideways it turns on the spot.
near(steer(stickAt(0), 60).throttle, 0.5, 'throttle at 60 degrees')
assert(steer(stickAt(0), 15).throttle > 0.95)
near(steer(stickAt(0), 90).throttle, 0, 'throttle at 90 degrees')
near(steer(stickAt(0), 134).throttle, 0, 'never negative while turning')
assert.deepStrictEqual([-60, -10, -5, 5, 10, 60].map(turn => Math.round(steer(stickAt(turn), 0).steering * 1000) / 1000), [-1, -1, -0.5, 0.5, 1, 1])

// It backs off beyond 135 degrees and goes on doing so down to 90, on both sides and across 180. Letting go ends it.
for(const hull of [0, 90, 179, -135])
    for(const side of [-1, 1]) {
        const reverses = (off, before) => steer(stickAt(hull + side * off, before), hull).isReversing
        assert.deepStrictEqual([134, 136, 180].map(off => reverses(off, false)), [false, true, true], `hull ${hull}, side ${side}: starts`)
        assert.deepStrictEqual([89, 91, 134, 180].map(off => reverses(off, true)), [false, true, true, true], `hull ${hull}, side ${side}: stays`)
    }
assert.strictEqual(steer({ ...NoTouches, isReversing: true }, 0).isReversing, false, 'let go')

console.log('touch checks passed')
