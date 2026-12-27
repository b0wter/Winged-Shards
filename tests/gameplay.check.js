// Run with: node tests/gameplay.check.js
const assert = require('assert')
const fs = require('fs')
const path = require('path')
require('./load')

const print = console.log
console.log = () => {}

const Phaser = require('phaser')
const Point = Phaser.Math.Vector2
const ClampedNumber = require('../src/utilities/ClampedNumber.ts').default
const { HoverScout, AllPrefits } = require('../src/entities/templates/PrefitTanks.ts')
const { PlayerState } = require('../src/entities/Player.ts')
const DefaultEnemyAi = require('../src/ai/DefaultEnemyAi.ts').default
const { Navigation } = require('../src/utilities/Navigation.ts')
const { Projectile } = require('../src/entities/Projectile.ts')
const { Missile } = require('../src/entities/Missile.ts')
const { Damage } = require('../src/rules/damage.ts')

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
function compute(ai, players, { sees = true, edges = () => sees, wall = false } = {}) {
    const enemy = { x: 0, y: 0, width: 64, angle: 0, maxVelocity: 175, equipment: [{}], get point() { return new Point(0, 0) }, seesPointFromAllEdges: edges }
    const route = (from, to) => wall ? [] : [from, to]
    return ai.compute(0, 16, enemy, [players].flat().map(p => ({ x: p.x, y: p.y, point: p })), { seesPoint: () => sees }, false, route)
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

// With several players it drives to the nearest one it sees only partly, but does not back off from anybody.
const partly = compute(newAi(), [new Point(600, 0), new Point(0, -200)], { edges: () => false })
assert(partly.desiredVelocity.y < 0 && Math.abs(partly.desiredVelocity.x) < 1e-6)
// It fights whom it sees, also if somebody nearer is seen only partly.
const [behindCorner, inTheOpen] = [new Point(0, -200), new Point(600, 0)]
assert(compute(newAi(), [behindCorner, inTheOpen], { edges: p => p.equals(inTheOpen) }).desiredVelocity.x > 0)

// Enemies never go further from the walkable area than from where they find a way back, but always closer.
const navigation = new Navigation({ objects: [{ x: 100, y: 100, width: 200, height: 100 }, { x: 300, y: 100, width: 50, height: 300 }] }, 16)
for(const [from, to, expected] of [
    [[150, 150], [153, 150], true],
    [[250, 215], [250, 216], true],
    [[250, 215], [250, 217], false],
    [[250, 230], [250, 227], true],
    [[250, 230], [250, 230], false],
    [[230, 230], [233, 230], false],
    [[85, 90], [83, 88], false]
]) {
    const [a, b] = [from, to].map(([x, y]) => new Point(x, y))
    assert.strictEqual(navigation.allowsStep(a, b), expected, `${from} to ${to}`)
}
// That is the limit of the route search.
assert.deepStrictEqual([216, 216.5].map(y => navigation.between(new Point(250, y), new Point(150, 150)).length > 0), [true, false])

// Shots fly through their owner and, without friendly fire, through friends. Neither changes the shot.
function shot(properties) {
    const fields = { _ownerId: 'me', _team: 'players', _friendlyFire: false, _pierces: false, _pierceHitsContinuously: false, _scale: 1, _damage: new Damage(0, 20, 0, 0), piercedEnemyIds: [], destroy() { this.destroyed = true }, body: { velocity: new Point(100, 0) } }
    return Object.assign(Object.create(Projectile.prototype), fields, properties)
}
const target = (name, team) => ({ name, team, taken: 0, takeDamage(damage) { this.taken += damage.energy; return {} } })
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

// Homing missiles turn to the nearest enemy that they can see, and keep it for as long as the team sees it.
const enemyAt = (x, y) => ({ active: true, x, y, point: new Point(x, y) })
const [hidden, near, far] = [enemyAt(100, 0), enemyAt(0, 300), enemyAt(0, -500)]
const [unseenByMissile, unseenByTeam] = [new Set([hidden]), new Set()]
const seen = (set, point) => ![...set].some(e => e.point.equals(point))
const missile = Object.assign(Object.create(Missile.prototype), { x: 0, y: 0, angle: 0, rotation: 0, isHoming: true, _createdAt: 0, activationDelay: 0, acquisitionRange: 1000, angularSpeed: 80, setVelocityX() {}, setVelocityY() {} })
const foes = [far, hidden, near]
const targetOfMissile = () => {
    missile.internalUpdate(1000, 16, { foes: { all: () => foes }, los: { seesPoint: from => seen(unseenByMissile, from), isVisiblePoint: point => seen(unseenByTeam, point) } })
    return missile._lastTarget
}
assert.strictEqual(targetOfMissile(), near)
assert(missile.angle > 0)
unseenByMissile.add(near)
assert.strictEqual(targetOfMissile(), near)
unseenByTeam.add(near)
assert.strictEqual(targetOfMissile(), far)
far.active = false
foes.shift()
assert.strictEqual(targetOfMissile(), undefined)

// The exit next to which the players enter a room leads back to where they came from.
const maps = path.join(__dirname, '../public/maps')
const rooms = new Map(fs.readdirSync(maps).filter(f => /^campaign_.*\.json$/.test(f)).map(file => {
    const { layers } = JSON.parse(fs.readFileSync(path.join(maps, file), 'utf8'))
    const objects = name => layers.find(l => l.name === name).objects
    const exits = objects('objectives').filter(o => o.type === 'objectives_change_room')
        .map(o => ({ ...o, target: o.properties.find(p => p.name === 'target').value.toLowerCase() }))
    // F-02 R19: routes themselves do not lead into walls. A tank is 64 px wide, walls are tiles of 32 px, 1 px is the tolerance.
    const { data, width } = layers.find(l => l.name === 'collision')
    objects('navmesh').forEach(({ x, y, width: w, height: h }) => {
        for(let row = Math.floor((y - 31) / 32); row * 32 < y + h + 31; row++)
            for(let column = Math.floor((x - 31) / 32); column * 32 < x + w + 31; column++)
                assert(!data[row * width + column], `${file}: the walkable area at ${x},${y} reaches into the wall at tile ${column},${row}`)
    })
    return [path.basename(file, '.json'), { exits, spawns: objects('entities').filter(o => o.type === 'spawn_player') }]
}))
assert(rooms.size > 6)
for(const [name, { exits, spawns }] of rooms) {
    // F-02 R13: a start point for each of three players.
    assert.strictEqual(spawns.length, 3, name)
    spawns.forEach((a, i) => spawns.slice(i + 1).forEach(b => assert(Math.hypot(a.x - b.x, a.y - b.y) >= 90, `${name}: distance of the start points`)))
    const [spawn] = spawns
    exits.forEach(e => assert(rooms.has(e.target), `${name} leads to ${e.target}`))
    const entrance = exits.find(e => spawn.x >= e.x && spawn.x <= e.x + e.width && spawn.y >= e.y && spawn.y <= e.y + e.height + 32)
    // The campaign starts in the first room, away from its exits.
    assert.strictEqual(entrance === undefined, name === 'campaign_01_room_001', `${name}: players start next to an exit`)
    if(entrance)
        assert(rooms.get(entrance.target).exits.some(e => e.target === name), `${name}: the entrance leads to ${entrance.target}, which has no exit back`)
}

print('gameplay checks passed')
