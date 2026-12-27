// Run with: node tests/targeting.check.js
const assert = require('assert')
require('./load')

const { chooseTarget, pointAhead, rememberedVelocity } = require('../src/rules/targeting.ts')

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

// F-06 R2: the point ahead of a target 350 px to the right that crosses at 65 px/s, for a shot with 400 px/s.
const near01 = (value, expected, what) => assert(Math.abs(value - expected) < 0.01 * Math.max(1, Math.abs(expected)), `${what}: ${value} instead of ${expected}`)
const enemy = { x: 100, y: 200 }, tank = { x: 450, y: 200 }, still = { x: 0, y: 0 }
const crossing = pointAhead(enemy, tank, { x: 0, y: 65 }, 400)
near01(crossing.x, 450, 'x of the point ahead')
near01(crossing.y - 200, 57.6, 'way of the target')
near01(Math.atan2(crossing.y - 200, crossing.x - 100) * 180 / Math.PI, 9.35, 'angle')
for(const velocity of [{ x: 65, y: 0 }, { x: -65, y: 0 }, still])
    assert.strictEqual(pointAhead(enemy, tank, velocity, 400).y, 200)
// Shot and target get there at the same time, from every direction and also if the target is faster than the shot.
for(const [velocity, speed] of [[{ x: 40, y: -50 }, 400], [{ x: -300, y: 20 }, 300], [{ x: -300, y: 20 }, 200], [{ x: -200, y: 0 }, 200]])
    for(const target of [tank, { x: 380, y: 10 }]) {
        const { x, y } = pointAhead(enemy, target, velocity, speed)
        near01(Math.hypot(x - target.x, y - target.y) / Math.hypot(velocity.x, velocity.y), Math.hypot(x - enemy.x, y - enemy.y) / speed, 'time to the meeting point')
    }
// Of two meeting points the earlier one: 350 px at 300 + 200 px/s.
near01(pointAhead(enemy, tank, { x: -300, y: 0 }, 200).x, 450 - 300 * 350 / 500, 'the earlier meeting point')
// They never meet, or are at the same place: the target itself.
for(const [from, velocity, speed] of [[enemy, { x: 200, y: 0 }, 200], [enemy, { x: 300, y: 0 }, 200], [enemy, { x: 0, y: 300 }, 200], [tank, { x: 0, y: 65 }, 400], [tank, still, 400]])
    assert.deepStrictEqual(pointAhead(from, tank, velocity, speed), tank)

// F-06 R1 and R7: the memory follows with the same delay at every length of a step.
for(const rate of [30, 60, 144]) {
    let memory = still
    const follow = (real, seconds) => { for(let i = 0; i < rate * seconds; i++) memory = rememberedVelocity(memory, real, 1, 1 / rate) }
    const within2Percent = expected => assert(Math.abs(memory.y / expected - 1) < 0.02 && memory.x === 0, `${memory.y} instead of ${expected} at ${rate} steps`)
    follow({ x: 0, y: 65 }, 1)
    within2Percent(41)
    follow({ x: 0, y: 65 }, 1)
    within2Percent(56)
    // Stopping takes as long.
    follow(still, 1)
    within2Percent(56.2 / Math.E)
}

console.log('targeting checks passed')
