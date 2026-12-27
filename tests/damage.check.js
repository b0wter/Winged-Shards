// Run with: node tests/damage.check.js
const assert = require('assert')
require('./load')

const { Damage, FriendlyFireFactor, hitSide, takeHit } = require('../src/rules/damage.ts')
const ClampedNumber = require('../src/utilities/ClampedNumber.ts').default
const { AllPrefits } = require('../src/entities/templates/PrefitTanks.ts')
const { Bullet } = require('../src/entities/templates/Projectiles.ts')
const PhysicalEntity = require('../src/entities/PhysicalEntity.ts').default

// A hit in the front, unless the projectile flies in another direction. The hull faces 0 degrees.
function hit(damage, shields, hull, structure, flightDirection = 180) {
    const entity = Object.create(PhysicalEntity.prototype)
    const pool = current => new ClampedNumber(100, 0, current)
    Object.assign(entity, { angle: 0, flashRearBar() {}, _shields: pool(shields), _hull: pool(hull), _structure: pool(structure), kill() { this.killed = true } })
    entity.takeDamage(damage, flightDirection)
    return [entity.shields, entity.hull, entity.structure, entity.killed === true]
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

// F-01 R10: the direction of flight against the direction of the hull decides which side is hit, for every direction of the hull.
const sides = { rear: [0, 30, 45, -45], side: [46, 90, -90, 134, -134, -46], front: [135, -135, 160, 180, -180] }
for(let hull = -180; hull <= 540; hull += 7.5)
    for(const [side, angles] of Object.entries(sides))
        for(const angle of angles) {
            const flight = hull + angle, wrapped = Math.atan2(Math.sin(flight * Math.PI / 180), Math.cos(flight * Math.PI / 180)) * 180 / Math.PI
            for(const direction of [flight, wrapped])
                assert.strictEqual(hitSide(direction, hull), side, `hull ${hull}, flight ${direction}`)
        }

// F-01 R11: hull and structure lose twice as much in the rear, the shield does not.
const laser = new Damage(0, 20, 0, 0)
check(hit(laser, 5, 100, 100, 0), [0, 100 - 16 * 0.66 * 2, 100, false])
for(const direction of [90, -90, 180])
    check(hit(laser, 5, 100, 100, direction), [0, 100 - 16 * 0.66, 100, false])
for(const direction of [0, 90, 180])
    check(hit(laser, 100, 100, 100, direction), [75, 100, 100, false])
// Every damage type, on the hull, on the structure, and what the hull leaves for the structure.
for(const values of [[10, 0, 0, 0], [0, 10, 0, 0], [0, 0, 10, 0], [0, 0, 0, 10]]) {
    const damage = new Damage(...values), lost = (points, side) => {
        const left = takeHit(points, damage, side)
        return { hull: points.hull - left.hull, structure: points.structure - left.structure }
    }
    for(const points of [{ shield: 0, hull: 100, structure: 100 }, { shield: 0, hull: 0, structure: 100 }]) {
        const [front, side, rear] = ['front', 'side', 'rear'].map(s => lost(points, s))
        assert.deepStrictEqual(front, side)
        check([rear.hull, rear.structure], [front.hull * 2, front.structure * 2])
        assert(front.hull + front.structure > 0)
    }
}
// 100 physical in the rear: 25 hull absorb 10, the other 90 do 180 to the structure.
check(Object.values(takeHit({ shield: 0, hull: 25, structure: 200 }, new Damage(100, 0, 0, 0), 'rear')), [0, 0, 20])

// F-01 R12: hits by teammates are weaker, but the rear factor applies on top.
const teammate = Bullet.damage.scale(FriendlyFireFactor)
const bullet = side => 100 - takeHit({ shield: 0, hull: 100, structure: 50 }, teammate, side).hull
check([bullet('front'), bullet('rear')], [15 * 0.33 * 1.25, 15 * 0.33 * 1.25 * 2])
function bulletsToDestroy(name, side) {
    const tank = AllPrefits.find(p => p.tank.modelName === name).tank
    let points = { shield: 0, hull: tank.hull, structure: tank.structure }, bullets = 0
    for(; points.structure > 0; bullets++) points = takeHit(points, teammate, side)
    return bullets
}
// One salvo of the heavy autocannon has 20 bullets: deadly in the rear, but not in the front.
for(const name of ['Broadsword', 'Claymore'])
    assert(bulletsToDestroy(name, 'rear') <= 20 && bulletsToDestroy(name, 'front') > 20, name)
assert.strictEqual(bulletsToDestroy('Broadsword', 'rear'), 14)

console.log('damage checks passed')
