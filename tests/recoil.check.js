// Run with: node tests/recoil.check.js
const assert = require('assert')
require('./load')

const { NoKick, NoRecoil, NoRocking, both, kickOf, kicked, rockedBy, shiftOf } = require('../src/rules/recoil.ts')
const { drive } = require('../src/rules/movement.ts')
const { slowedDown } = require('../src/rules/barrier.ts')
const { HeavyTank, LongRangeTank, MediumTank, SupportHoverTank } = require('../src/entities/templates/Tanks.ts')
const Weapons = require('../src/entities/templates/Weapons.ts')

const near = (actual, expected, tolerance, what) => assert(Math.abs(actual - expected) <= tolerance, `${what}: ${actual} instead of ${expected}`)
const cannon = new Weapons.HeavyCannon().recoil, autocannon = new Weapons.HeavyAutoCannon().recoil
const still = { speed: 0, hull: 0, turret: 0 }

// F-08: what the weapons have. Everything else has no recoil.
const values = Object.fromEntries(Object.entries(Weapons).filter(([name]) => !name.endsWith('Template')).map(([name, Weapon]) => [name, new Weapon().recoil]))
for(const [name, recoil] of Object.entries(values))
    assert.deepStrictEqual(recoil, {
        HeavyCannon: { jump: 40, push: 50, rocking: 3 }, HeavyAutoCannon: { jump: 0, push: 4, rocking: 2 },
        MediumAutoCannon: { ...NoRecoil, push: 2 }, LightAutoCannon: { ...NoRecoil, push: 2 }
    }[name] ?? NoRecoil, name)

// R2 and R4: to both sides, by half of the jump to all of it, wherever the gun points. Only on the turret.
for(const gun of [0, 90, -170]) {
    assert.deepStrictEqual([0, 0.25, 0.499999, 0.5, 0.75, 0.999999].map(random => Math.round(kickOf(cannon, gun, true, random).turn)), [-20, -30, -40, 20, 30, 40])
    assert.strictEqual(kickOf(cannon, gun, false, 0.9).turn, 0)
}
// R5: only the part along the hull pushes.
assert.deepStrictEqual([0, 60, 90, 120, 180, -180, -60].map(gun => Math.round(kickOf(cannon, gun, false, 0).speed * 1e6) / 1e6 + 0), [-50, -25, 0, 25, 50, 50, -25])

/** Applies kicks at their times, `[seconds, kick]`, and lets the tank drive. Returns the motion, the way and all speeds. */
function run(tank, kicks, seconds, step, throttle = 0, start = still) {
    let motion = start, way = 0
    const left = [...kicks], speeds = [], turrets = []
    for(let i = 0; i < Math.round(seconds / step); i++) {
        let kick = NoKick
        while(left.length > 0 && left[0][0] <= i * step + 1e-9) kick = both(kick, left.shift()[1])
        motion = drive(kicked(motion, kick, tank), tank, { throttle, steering: 0, aim: 0 }, step)
        speeds.push(motion.speed)
        turrets.push(motion.turret)
        way += motion.speed * step
    }
    return { ...motion, way, speeds, turrets }
}

/** The game always takes this step. With others the many small pushes of a salvo add up slightly differently. */
const Game = 1 / 60
for(const step of [1 / 30, 1 / 60, 1 / 144]) {
    // R2 and R3: jumps add up, and the turret comes back at its own rate.
    const jump = { turn: 40, speed: 0 }, { turretAngularSpeed: rate } = LongRangeTank
    near(run(LongRangeTank, [[0, jump]], 0.3, step).turret, 17.5, 1e-6 + rate * step / 2, 'after 0.3 s')
    near(run(LongRangeTank, [[0, jump]], 0.54 + step, step).turret, 0, 1e-9, 'after 0.54 s')
    near(Math.max(...run(LongRangeTank, [[0, jump], [0.3, jump]], 1, step).turrets) + rate * step, 57.5, 1e-6 + rate * step, 'two jumps')

    // R5 and R6, "Push along the hull".
    const shell = gun => kickOf(cannon, gun, true, 0), salvo = gun => Array.from({ length: 20 }, (_, i) => [i * 0.03, kickOf(autocannon, gun, true, 0)])
    near(run(LongRangeTank, [[0, shell(0)]], 2, step).way, -13, 3, `a shell at ${step}`)
    near(run(HeavyTank, salvo(0), 2, step).way, -10, step === Game ? 3 : 4, `a salvo at ${step}`)
    near(run(HeavyTank, salvo(0), 0.57 + step, step, 1, { ...still, speed: 60 }).speed, 3, step === Game ? 5 : 6, `a salvo at top speed at ${step}`)
    near(run(LongRangeTank, [[0, shell(0)]], step, step, 1, { ...still, speed: 55 }).speed, 5, 50 * step + 1e-9, `a shell at top speed at ${step}`)
    assert.strictEqual(Math.round(run(HeavyTank, salvo(90), 2, step).way * 1e6) + 0, 0)

    // R7: never faster than the top speed forwards, in both directions.
    for(const tank of [HeavyTank, LongRangeTank, MediumTank])
        for(const [gun, throttle] of [[0, -1], [180, 1], [0, 0], [180, 0]]) {
            const many = Array.from({ length: 30 }, (_, i) => [i * 0.05, shell(gun)])
            const fastest = Math.max(...run(tank, many, 3, step, throttle).speeds.map(Math.abs))
            assert(fastest <= tank.maxSpeed && fastest > 0.9 * (tank.maxSpeed - 100 * step), `${tank.modelName}: ${fastest}`)
        }
}
// It does not slow down a tank that is still braking after its barrier went up.
const slowed = slowedDown(SupportHoverTank)
assert.deepStrictEqual([70, -65, 30, -30].map(speed => kicked({ ...still, speed }, { turn: 0, speed: Math.sign(speed) * 20 }, slowed).speed), [70, -65, 42, -42])
assert.strictEqual(kicked({ ...still, speed: 70 }, { turn: 0, speed: -20 }, slowed).speed, 50)
assert.deepStrictEqual(kicked({ speed: 70, hull: 5, turret: 9 }, NoKick, slowed), { speed: 70, hull: 5, turret: 9 })

// R15: away from the gun, not for shots along the hull, and it depends only on the time.
const after = (recoil, gun, age) => shiftOf({ ...rockedBy(NoRocking, recoil, gun), age })
assert.deepStrictEqual([[0, 0], [180, 0], [90, -3], [-90, 3], [30, -1.5]].map(([gun]) => Math.round(after(cannon, gun, 0.1) * 100) / 100 + 0), [0, 0, -3, 3, -1.5])
const course = Array.from({ length: 600 }, (_, i) => after(cannon, -90, i / 1000))
near(Math.max(...course), 3, 0.01, 'peak')
near(Math.min(...course), -1, 0.01, 'over the middle')
assert.strictEqual(course.filter((shift, i) => i > 0 && shift < 0 !== course[i - 1] < 0).length, 2, 'once over the middle, then still')
course.forEach((shift, i) => assert(i === 0 || Math.abs(shift - course[i - 1]) < 0.12, `jumps at ${i} ms`))
assert.deepStrictEqual([0.5, 0.6, 1000].map(age => after(cannon, 90, age)), [0, 0, 0])
assert.strictEqual(shiftOf(NoRocking), 0)
// During a salvo it leans and stays there, also with 30 frames per second. The guns on the hull do not end that.
for(const frame of [1 / 30, 1 / 60, 1 / 144]) {
    let rocking = NoRocking, next = 0
    const shifts = []
    for(let time = 0; time < 0.57; time += frame) {
        rocking = { ...rocking, age: rocking.age + frame }
        for(; next <= time; next += 0.03) rocking = rockedBy(rockedBy(rocking, autocannon, -90), values.MediumAutoCannon, 0)
        shifts.push(shiftOf(rocking))
    }
    shifts.forEach((shift, i) => assert(i === 0 || shift >= shifts[i - 1] - 1e-9 && shift <= 2, `trembles at ${frame}: ${shifts}`))
    near(shifts[shifts.length - 1], 2, 0.1, 'leans')
}

console.log('recoil checks passed')
