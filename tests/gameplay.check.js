// Run with: node tests/gameplay.check.js
const assert = require('assert')
require('./load')

const print = console.log
console.log = () => {}

const Phaser = require('phaser')
const Point = Phaser.Math.Vector2
const ClampedNumber = require('../src/utilities/ClampedNumber.ts').default
const { HoverScout, AllPrefits } = require('../src/entities/templates/PrefitTanks.ts')
const { PlayerState } = require('../src/entities/Player.ts')
const DefaultEnemyAi = require('../src/ai/DefaultEnemyAi.ts').default
const { Projectile } = require('../src/entities/Projectile.ts')
const { Damage } = require('../src/entities/DamageType.ts')

// A tank without shield has 0 % shield, not NaN.
assert.strictEqual(new ClampedNumber(0).percentage, 0)

// Two tanks of the same kind share neither hardpoints nor equipment, and the template stays empty.
const prefit = new HoverScout()
const [a, b] = [prefit.instantiate(), prefit.instantiate()]
a.allEquipment.forEach((e, i) => assert.notStrictEqual(e, b.allEquipment[i]))
a.allEquipment.forEach(e => e.destroy())
assert(b.allEquipment.every(e => !e.isDestroyed))
assert(prefit.tank.hardpoints.every(h => h.equipment.kind === 'none'))
AllPrefits.forEach(p => assert.strictEqual(p.instantiate().allEquipment.length, p.triggeredEquipment.length + p.equipment.length))

// A run starts with full shields and a cold tank.
const state = new PlayerState(b)
assert.deepStrictEqual([state.shield.current, state.shield.max, state.heat.current, state.heat.max], [200, 200, 0, b.maxHeat])

// Enemy at the origin that prefers 300 to 400 px. `wall` blocks every way, `sees` is the line of sight.
function compute(ai, player, { sees = true, wall = false } = {}) {
    const enemy = { x: 0, y: 0, width: 64, angle: 0, maxVelocity: 175, equipment: [{}], get point() { return new Point(0, 0) }, seesPointFromAllEdges: () => sees }
    const route = (from, to) => wall ? [] : [from, to]
    return ai.compute(0, 16, enemy, [{ x: player.x, y: player.y, point: player }], { seesPoint: () => sees }, false, route)
}
const newAi = () => new DefaultEnemyAi(300, 400, 1000, true)
const fires = result => result.equipmentTriggers.some(([_, triggered]) => triggered)

// Too close: back off in the opposite direction, and slowly enough to be caught.
for(const [x, y] of [[190, 0], [-190, 0], [0, 190], [0, -190], [120, -120]]) {
    const { desiredVelocity: v } = compute(newAi(), new Point(x, y))
    assert(v.x * x + v.y * y < 0 && Math.abs(v.x * y - v.y * x) < 1e-6, `player at ${x},${y}: moves ${v.x},${v.y}`)
    assert(v.length() < Math.min(...AllPrefits.map(p => p.tank.maxSpeed)))
}
// No room to back off: stand still and keep firing.
const cornered = compute(newAi(), new Point(190, 0), { wall: true })
assert(cornered.desiredVelocity.length() === 0 && fires(cornered))
// Too far away: approach.
assert(compute(newAi(), new Point(600, 0)).desiredVelocity.x > 0)

// Out of sight: go to the last known position, then give up.
const ai = newAi()
compute(ai, new Point(600, 0))
assert(compute(ai, new Point(5000, 0), { sees: false }).desiredVelocity.x > 0)
ai.lastPlayerSeenAt = new Point(10, 0)
assert(!fires(compute(ai, new Point(5000, 0), { sees: false })))
assert.strictEqual(ai.lastPlayerSeenAt, undefined)

// Shots fly through their owner and, without friendly fire, through friends. Neither changes the shot.
function shot(properties) {
    const fields = { _ownerId: 'me', _team: 'players', _friendlyFire: false, _pierces: false, _pierceHitsContinuously: false, _scale: 1, _damage: new Damage(0, 20, 0, 0), piercedEnemyIds: [], destroy() { this.destroyed = true } }
    return Object.assign(Object.create(Projectile.prototype), fields, properties)
}
const target = (name, team) => ({ name, team, taken: 0, takeDamage(damage) { this.taken += damage.energy } })
const [me, friend, foe] = [target('me', 'players'), target('friend', 'players'), target('foe', 'enemies')]
assert.deepStrictEqual([me, friend, foe].map(e => shot().canHit(e)), [false, false, true])
assert.deepStrictEqual([me, friend, foe].map(e => shot({ _friendlyFire: true }).canHit(e)), [false, true, true])

// A hit deals its damage and ends the shot. The friendly fire factor only applies to that hit.
const regular = shot()
regular.hit(foe)
assert(foe.taken === 20 && regular.destroyed)
shot({ _friendlyFire: true }).hit(friend, 0.33)
assert(Math.abs(friend.taken - 6.6) < 1e-9)

// A piercing shot continues, but hits every target once.
const piercing = shot({ _pierces: true })
piercing.hit(foe)
assert.deepStrictEqual([piercing.destroyed, piercing.canHit(foe), piercing.canHit(target('other', 'enemies'))], [undefined, false, true])
assert(shot({ _pierces: true, _pierceHitsContinuously: true, piercedEnemyIds: [] }).canHit(foe))

print('gameplay checks passed')
