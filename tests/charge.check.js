// Run with: node tests/charge.check.js
const assert = require('assert')
require('./load')

const { NoCharge, charged, isCloseToFiring, levelOf } = require('../src/rules/charge.ts')
const { ChargeLaser } = require('../src/entities/templates/Weapons.ts')
const { Projectile } = require('../src/entities/Projectile.ts')
const ClampedNumber = require('../src/utilities/ClampedNumber.ts').default

const near = (actual, expected, tolerance, what) => assert(Math.abs(actual - expected) <= tolerance, `${what}: ${actual} instead of ${expected}`)

/**
 * A Hornet with a charge laser, frame by frame. `triggerAt(seconds)` is what the trigger says.
 * Returns the shots `[seconds, damage, scale of the picture]`, the heat of every frame and what the bar was told.
 */
function run(seconds, step, triggerAt, { heat = 0, cooling = 11, destroyedAt = Infinity } = {}) {
    const weapon = new ChargeLaser(), heatValue = new ClampedNumber(100, 0, heat), shots = [], heats = [], bar = []
    let t = 0
    weapon.projectile = { instantiate: (_, launch) => {
        const { damage } = Object.assign(Object.create(Projectile.prototype), { _launch: launch, _template: new ChargeLaser().projectile })
        shots.push([t, damage.energy, launch.factors.picture])
    } }
    weapon.addChargeChangedCallback(level => bar.push(level))
    const mount = { owner: { active: true, team: 1, heatValue }, position: () => ({ x: 0, y: 0 }), angle: () => 0, onShot() {} }
    for(let frame = 0; frame <= Math.round(seconds / step); frame++) {
        t = frame * step
        if(t >= destroyedAt && !weapon.isDestroyed) weapon.destroy()
        heatValue.substract(cooling * step)
        weapon.follow(mount, triggerAt(t + 1e-9), 1e4 + t * 1000, step)
        heats.push(heatValue.current)
    }
    return { shots, heats, bar, weapon }
}
const during = (...spans) => t => spans.some(([from, to]) => t >= from && t < to) ? 'held' : 'free'

for(const step of [1 / 30, 1 / 60, 1 / 144]) {
    // R3: time from the frame of the press to the last frame with a held trigger.
    for(const [held, damage] of [[0, 20], [0.75, 70], [1.5, 120], [3, 120]]) {
        const frames = Math.round(held / step), last = 1 + frames * step
        const { shots } = run(5, step, during([1, last + step / 2]))
        assert.strictEqual(shots.length, 1, `held for ${held} s`)
        near(shots[0][1], damage, damage * 0.02, `held for ${held} s at ${step}`)
        near(shots[0][0], last + step, 1e-6, 'fires in the frame of letting go')
    }
    // The picture grows evenly as well.
    near(run(5, step, during([1, 2.5 + step * 1.5])).shots[0][2], 1.6, 1e-9, 'picture of a full charge')

    // R4: 4 + 25 x 1.5 - 11 x 1.5, and the shot costs nothing.
    const { heats, shots } = run(1.5 + step, step, during([0, 1.5 + step / 2])), [before, after] = heats.slice(-2)
    assert.strictEqual(shots.length, 1)
    near(before, 25, 2, `heat after a full charge at ${step}`)
    near(before - after, 11 * step, 1e-9, 'heat of the shot')

    // R5: fires by itself, with full damage, and then takes a new press.
    for(const [heat, cooling, seconds] of [[0, 11, 6.9], [50, 11, 3.3], [0, 6, 5.1]]) {
        const end = seconds + 5, { shots } = run(end + 3, step, during([0, end], [end + 0.2, end + 0.7]), { heat, cooling })
        near(shots[0][0], seconds, 0.3, `from ${heat} heat at ${step}`)
        near(shots[0][1], 120, 1e-9, 'damage of the shot by itself')
        assert.strictEqual(shots.length, 2, 'only a new press charges again')
        near(shots[1][1], 20 + 0.5 / 1.5 * 100, 5, 'from the beginning')
    }

    // R2, R6: pressed during the pause and held on, the next charge starts after 0.5 s.
    const { bar } = run(3, step, during([0, 1], [1.2, 1.8 + step / 2])), pause = run(3, step, during([0, 1], [1.2, 2])).shots
    near(pause[0][0], 1, step, 'first shot')
    near(pause[1][1], 20 + (0.5 - step) / 1.5 * 100, 100 / 1.5 * step * 2, 'the charge has started 0.5 s after the shot')
    assert.strictEqual(bar.filter(level => level === undefined).length, 2, 'the bar hears of every end once')
}

// R2: at 97 heat a press is used up. It does not start when the tank has cooled.
assert.deepStrictEqual(run(4, 1 / 60, during([0.001, 3]), { heat: 97.2, cooling: 11 }).shots, [])
const values = new ChargeLaser().charging, heatOf = current => ({ current, max: 100 })
assert.strictEqual(charged(NoCharge, 'held', true, heatOf(96), values, 1 / 60).charge.needsPress, true, 'exactly 4 left would fire at once')
assert.strictEqual(charged(NoCharge, 'held', true, heatOf(95.9), values, 1 / 60).charge.seconds, 0)

// R7: neither a silent trigger nor a destroyed weapon fires, and the heat stays.
for(const [what, trigger, options] of [
    ['silent', t => t < 2 ? 'held' : t < 2.1 ? 'silent' : 'free'],
    ['destroyed', during([0, 3]), { destroyedAt: 2 }]
]) {
    const { shots, heats, bar, weapon } = run(4, 1 / 60, trigger, options)
    assert.deepStrictEqual([shots, bar.at(-1), weapon.charge], [[], undefined, undefined], what)
    assert(heats[121] > 25, `${what}: ${heats[121]} heat`)
}
assert.deepStrictEqual([0, 0.75, 1.5, 9].map(seconds => levelOf({ seconds, needsPress: false }, values)), [0, 0.5, 1, 1])
assert.deepStrictEqual([79.9, 80].map(heat => isCloseToFiring(heatOf(heat))), [false, true])

console.log('charge checks passed')
