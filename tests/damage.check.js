// Run with: node tests/damage.check.js
const assert = require('assert')
require('./load')

const { Damage, FriendlyFireFactor, angleFactor, condition, eachSide, glancesOff, hullPoints, takeHit } = require('../src/rules/damage.ts')
const ClampedNumber = require('../src/utilities/ClampedNumber.ts').default
const { AllPrefits } = require('../src/entities/templates/PrefitTanks.ts')
const { Bullet, HeavyShell } = require('../src/entities/templates/Projectiles.ts')
const { Rocket, SwarmMissile } = require('../src/entities/templates/Missiles.ts')
const { EnemyTemplates } = require('../src/entities/templates/Enemies.ts')
const PhysicalEntity = require('../src/entities/PhysicalEntity.ts').default

const all = points => eachSide(() => points)

function hit(damage, shields, hull, structure, side = 'front') {
    const entity = Object.create(PhysicalEntity.prototype)
    const pool = current => new ClampedNumber(100, 0, current)
    Object.assign(entity, { flashRearBar() {}, _shields: pool(shields), hull: eachSide(() => pool(hull)), _structure: pool(structure), kill() { this.killed = true } })
    entity.takeDamage(damage, side)
    return [entity.shields, entity.hull[side].current, entity.structure, entity.killed === true]
}

function check(actual, expected) {
    actual.forEach((a, i) => typeof a === 'number'
        ? assert(Math.abs(a - expected[i]) < 1e-9, `expected ${expected}, got ${actual}`)
        : assert.strictEqual(a, expected[i]))
}

// Scaling keeps every damage type in its place.
assert.deepStrictEqual({ ...new Damage(1, 2, 3, 4).scale(2) }, { ...new Damage(2, 4, 6, 8) })

// 20 energy: 10 shield absorbs 8 (x1.25), the other 12 hit the hull (x0.66).
check(hit(new Damage(0, 20, 0, 0), 10, 100, 100), [0, 100 - 12 * 0.66, 100, false])
// A shield that absorbs everything, also exactly, protects the hull.
check(hit(new Damage(0, 20, 0, 0), 100, 100, 100), [75, 100, 100, false])
check(hit(new Damage(0, 20, 0, 0), 25, 100, 100), [0, 100, 100, false])
// 100 physical through all layers: 6.6 shield absorbs 10, 25 hull absorbs 20, 70 reach the structure.
check(hit(new Damage(100, 0, 0, 0), 6.6, 25, 100), [0, 0, 30, false])
check(hit(new Damage(100, 0, 0, 0), 6.6, 25, 70), [0, 0, 0, true])
// Mixed: heat depletes the shield (10 of 50), explosion carries over untouched.
check(hit(new Damage(0, 0, 10, 50), 1, 100, 100), [0, 100 - 40 * 0.2 - 10, 100, false])

// F-04 R12: the flatter a hit, the less damage it does.
check([90, 60, 45, 30, 15, 0].map(angleFactor), [1, 0.8660254037844386, 0.7071067811865476, 0.5, 0.25881904510252074, 0])
// R13: flatter than 30 degrees.
assert.deepStrictEqual([90, 35, 30, 29.9, 25, 0].map(glancesOff), [false, false, false, true, true, true])

// F-04 R2 to R5: a hit does the same damage on every side, and only takes points from its own.
const laser = new Damage(0, 20, 0, 0)
const sides = ['front', 'left', 'right', 'rear']
const points = { front: 100, left: 75, right: 60, rear: 20 }
const hurt = (shield, hull, damage, side) => takeHit({ shield, hull, structure: 50 }, damage, side)
for(const side of sides) {
    assert.deepStrictEqual(hurt(0, points, laser, side), { shield: 0, hull: { ...points, [side]: points[side] - 20 * 0.66 }, structure: 50 })
    assert.deepStrictEqual(hurt(100, points, laser, side), { shield: 75, hull: points, structure: 50 })
    check(hit(laser, 5, 100, 100, side), [0, 100 - 16 * 0.66, 100, false])
    // With 5 points left the hit breaks the side and goes on to the structure. A broken side lets everything through.
    const broken = hurt(0, { ...points, [side]: 5 }, laser, side)
    assert.deepStrictEqual(broken.hull, { ...points, [side]: 0 })
    check([broken.structure], [50 - (20 - 5 / 0.66)])
    assert.deepStrictEqual(hurt(0, { ...points, [side]: 0 }, laser, side), { shield: 0, hull: { ...points, [side]: 0 }, structure: 30 })
    // R6: only the structure decides. Without it a tank is destroyed although the other sides are full, with it a broken hull is not the end.
    const entity = Object.create(PhysicalEntity.prototype), pool = current => new ClampedNumber(100, 0, current)
    Object.assign(entity, { flashRearBar() {}, _shields: pool(0), hull: eachSide(s => pool(s === side ? 0 : 100)), _structure: pool(50), kill() { this.killed = true } })
    const isDestroyed = () => { entity.takeDamage(laser, side); return entity.killed === true }
    assert.deepStrictEqual([isDestroyed(), isDestroyed(), isDestroyed()], [false, false, true], side)
    assert.deepStrictEqual(sides.map(s => entity.hull[s].current), sides.map(s => s === side ? 0 : 100))
}
check(hit(laser, 0, 0, 100), [0, 0, 80, false])

// R8: more hull makes every side grow by the same percentage.
check(Object.values(hullPoints({ front: 100, left: 75, right: 75, rear: 20 }, 10)), [110, 82.5, 82.5, 22])
assert.deepStrictEqual(hullPoints(points, 0), points)

// The tables of F-04 under "Starting values". After tuning, they and these numbers have to be calculated again.
const teammate = Bullet.damage.scale(FriendlyFireFactor)
// Equipping a tank logs every hardpoint.
const print = console.log
console.log = () => {}
const players = Object.fromEntries(AllPrefits.map(prefit => {
    const tank = prefit.instantiate()
    return [tank.modelName, { tank, weapon: tank.triggeredEquipmentGroup(0)[0][0], points: { shield: tank.shield, hull: tank.hull, structure: tank.structure } }]
}))
console.log = print
const enemy = name => { const { shield, hull, structure } = EnemyTemplates[name]; return { shield, hull, structure } }
function hitsToDestroy(points, damage, side) {
    let hits = 0
    for(; points.structure > 0; hits++) points = takeHit(points, damage, side)
    return hits
}

const fighterGun = EnemyTemplates.light_fighter.equipment[0]()
for(const [name, front, beside, rear, times] of [
    ['Wasp', 14, 14, 11, [8.7, 8.7, 8.7, 6.7]], ['Hornet', 14, 12, 9, [8.7, 7.3, 7.3, 5.3]], ['Bumblebee', 12, 11, 8, [7.3, 6.7, 6.7, 4.7]],
    ['Broadsword', 11, 9, 5, [6.7, 5.3, 5.3, 2.7]], ['Claymore', 15, 10, 6, [9.3, 6, 6, 3.3]], ['Lance', 9, 6, 4, [5.3, 3.3, 3.3, 2]]
]) {
    const bolts = sides.map(side => hitsToDestroy(players[name].points, fighterGun.projectile.damage, side))
    assert.deepStrictEqual(bolts, [front, beside, beside, rear], `bolts against a ${name}`)
    // Enemies wait twice the cooldown.
    bolts.forEach((n, i) => assert(Math.abs((n - 1) * fighterGun.completeCooldown * 2 / 1000 - times[i]) < 0.06, `${name}: ${n} bolts take ${times[i]} s`))
}
for(const [name, ...expected] of [['Broadsword', 27, 23, 23, 14], ['Claymore', 37, 28, 28, 19]])
    assert.deepStrictEqual(sides.map(side => hitsToDestroy(players[name].points, teammate, side)), expected, `bullets of a teammate against a ${name}`)
assert.deepStrictEqual(sides.map(side => hitsToDestroy(enemy('light_fighter'), laser, side)), [4, 4, 4, 3])

// F-07: what the missiles of a swarm do to a light fighter from the front, and all twelve to a teammate from behind.
const afterSwarm = (points, missiles, side, damage = SwarmMissile.damage) => Array.from({ length: missiles }).reduce(left => takeHit(left, damage, side), points)
assert.deepStrictEqual([12, 8, 7, 6, 4, 3].map(missiles => afterSwarm(enemy('light_fighter'), missiles, 'front')).map(({ shield, hull, structure }) => [shield, hull.front, structure]),
    [[0, 0, 0], [0, 0, 0], [0, 0, 10], [0, 10, 10], [8, 20, 10], [16, 20, 10]])
for(const [name, structure] of [['Broadsword', 25.5], ['Claymore', 58]]) {
    const left = afterSwarm(players[name].points, 12, 'rear', SwarmMissile.damage.scale(FriendlyFireFactor))
    assert.deepStrictEqual([left.hull.rear, Math.round(left.structure * 10) / 10], [0, structure], name)
}

// F-07: rockets and shells that hit at a right angle, against enemies and against teammates from behind.
for(const [name, { damage }, target, expected] of [
    ['rockets', Rocket, enemy('light_fighter'), [1, 1, 1, 1]], ['rockets', Rocket, enemy('bulwark'), [5, 4, 4, 2]],
    ['shells', HeavyShell, enemy('light_fighter'), [1, 1, 1, 1]], ['shells', HeavyShell, enemy('bulwark'), [4, 3, 3, 2]]
])
    assert.deepStrictEqual(sides.map(side => hitsToDestroy(target, damage, side)), expected, name)
const afterTwo = ({ damage }) => ['Broadsword', 'Claymore'].map(name => Math.round([0, 0].reduce(left => takeHit(left, damage.scale(FriendlyFireFactor), 'rear'), players[name].points).structure))
assert.deepStrictEqual([Rocket, HeavyShell].map(afterTwo), [[0, 4], [0, 15]])

/** How many triggers and shots destroy the target, and after how many seconds, with cooldown and heat of the player tank. */
function duration(name, points, side) {
    const { tank, weapon } = players[name], step = 1 / 60
    let heat = 0, ready = 0, triggers = 0
    for(let t = 0; ; t += step) {
        heat = Math.max(0, heat - tank.heatDissipation * step)
        if(t < ready || heat + weapon.heatPerTrigger > tank.maxHeat) continue
        heat += weapon.heatPerTrigger
        ready = t + weapon.completeCooldown / 1000
        triggers++
        for(let shot = 0; shot < weapon.shotsPerTrigger; shot++) {
            for(let i = 0; i < weapon.projectilesPerShot; i++) points = takeHit(points, weapon.projectile.damage, side)
            if(points.structure <= 0)
                return { triggers, shots: (triggers - 1) * weapon.shotsPerTrigger + shot + 1, seconds: t + shot * weapon.delayBetweenShots / 1000 }
        }
    }
}
for(const [name, count, front, beside, rear] of [
    ['Broadsword', 'shots', [31, 6.4], [23, 6.2], [16, 0.5]], ['Claymore', 'shots', [31, 6.4], [23, 6.2], [16, 0.5]],
    ['Wasp', 'triggers', [14, 20], [10, 12.5], [6, 5]], ['Bumblebee', 'shots', [53, 24.3], [38, 18.1], [24, 6.7]]
])
    [front, beside, beside, rear].forEach(([expected, seconds], i) => {
        const result = duration(name, enemy('bulwark'), sides[i])
        assert.strictEqual(result[count], expected, `${name} against the Bulwark, ${sides[i]}`)
        assert(Math.abs(result.seconds - seconds) <= 0.1 + seconds * 0.01, `${name} against the Bulwark, ${sides[i]}: ${result.seconds} s instead of ${seconds}`)
    })

// F-09: full charges of a Hornet, the first one charged in cover. Whoever would get too hot before the charge is full waits.
function chargesOf(points, side) {
    const { tank, weapon } = players.Hornet, step = 1 / 60, cooling = tank.heatDissipation
    const { firstHeat, heatPerSecond, fullAfter } = weapon.charging, damage = weapon.projectile.damage.scale(weapon.fullFactors.damage)
    let heat = 0, t = -fullAfter
    for(let shots = 1; ; shots++) {
        heat += firstHeat + (heatPerSecond - cooling) * fullAfter
        t += fullAfter
        points = takeHit(points, damage, side)
        if(points.structure <= 0) return [shots, Math.round(t * 10) / 10]
        const pause = Math.max(weapon.completeCooldown / 1000, Math.ceil((heat + firstHeat + (heatPerSecond - cooling) * fullAfter - tank.maxHeat) / cooling / step) * step)
        heat = Math.max(0, heat - cooling * pause)
        t += pause
    }
}
assert.deepStrictEqual(sides.map(side => chargesOf(enemy('bulwark'), side)), [[7, 15.8], [5, 8.3], [5, 8.3], [3, 4]])
assert.deepStrictEqual(sides.map(side => chargesOf(enemy('light_fighter'), side)[0]), [1, 1, 1, 1])
// One of 0.8 s is enough from the front, one of 0.5 s is not.
const afterCharge = seconds => { const { damage } = players.Hornet.weapon.projectile; return takeHit(enemy('light_fighter'), damage.scale(1 + 5 * seconds / 1.5), 'front').structure }
assert.deepStrictEqual([afterCharge(0.8), afterCharge(0.5)], [0, 10])

// "Does the game get easier?": raw energy damage until the tank is destroyed, in tiny hits.
for(const [name, front, beside, rear, spread] of [['Broadsword', 202, 164, 80, 331], ['Claymore', 282, 199, 115, 468], ['Wasp', 271, 263, 210, 340]])
    for(const [shares, expected] of [[[1, 0, 0, 0], front], [[0, 1, 0, 0], beside], [[0, 0, 0, 1], rear], [[0.6, 0.15, 0.15, 0.1], spread]]) {
        let { points } = players[name], raw = 0
        for(; points.structure > 0; raw += 0.1)
            points = shares.reduce((left, share, i) => takeHit(left, new Damage(0, 0.1 * share, 0, 0), sides[i]), points)
        assert(Math.abs(raw - expected) < 0.7, `${name} with ${shares}: ${raw} instead of ${expected}`)
    }

// Aiming at the same side: 40 bullets into the front destroy a Bulwark, 20 there and 20 into the left do not.
const salvo = (points, side) => Array.from({ length: 20 }).reduce(left => takeHit(left, Bullet.damage, side), points)
assert.strictEqual(salvo(salvo(enemy('bulwark'), 'front'), 'front').structure, 0)
const split = salvo(salvo(enemy('bulwark'), 'front'), 'left')
check([split.hull.front, split.hull.left, split.structure], [75, 0, 40])

// Good above half of the maximum, weak from a quarter on. A rest from rounding is no rest, and nobody divides by a maximum of 0.
for(const [points, max, expected] of [
    [100, 100, 'good'], [51, 100, 'good'], [50.1, 100, 'good'], [50, 100, 'worn'], [25.1, 100, 'worn'], [25, 100, 'weak'], [0.4, 100, 'weak'],
    [0, 100, 'broken'], [1e-14, 100, 'broken'], [0, 0, 'broken'], [10, 20, 'worn'], [11, 20, 'good']
])
    assert.strictEqual(condition(points, max), expected, `${points} of ${max}`)

console.log('damage checks passed')
