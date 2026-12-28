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
const { PlayerEntity, PlayerState } = require('../src/entities/Player.ts')
const DefaultEnemyAi = require('../src/ai/DefaultEnemyAi.ts').default
const { Navigation } = require('../src/utilities/Navigation.ts')
const { Projectile } = require('../src/entities/Projectile.ts')
const { Damage } = require('../src/rules/damage.ts')
const Weapons = require('../src/entities/templates/Weapons.ts')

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

// F-04 R7 and R8: the sides start full, and equipment with more hull raises the maximum of all of them by the same percentage.
const maximums = () => Object.values(state.hull).map(pool => pool.max)
assert.deepStrictEqual(Object.values(state.hull).map(pool => pool.current), maximums())
const before = maximums(), [hardpoint] = b.hardpoints
const armour = Object.create(hardpoint.equipment.equipment, { maxStatusChange: { value: { shield: 0, hull: before[0] / 10, structure: 0, heat: 0, speed: 0 } } })
hardpoint.equipment = { kind: 'equipment', equipment: armour }
maximums().forEach((max, i) => assert(Math.abs(max - before[i] * 1.1) < 1e-9, `${max} instead of ${before[i] * 1.1}`))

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

// F-06: it looks ahead of its target, but backs off straight away from it.
const at = (x, y, velocity) => ({ x, y, point: new Point(x, y), active: true, realVelocity: () => velocity })
const look = (ai, target, seesPoint = () => true) => ai.compute(0, 16, { x: 0, y: 0, width: 64, angle: 0, maxVelocity: 175, equipment: [{}], point: new Point(0, 0), seesPointFromAllEdges: () => true },
    [target], { seesPoint }, false, (from, to) => [from, to])
const expecting = new DefaultEnemyAi(300, 400, 1000, true, { memoryTime: 1, projectileSpeed: 400 })
const crossing = at(200, 0, { x: 0, y: 65 })
assert.strictEqual(look(expecting, crossing).desiredAngle, 0)
for(let i = 0; i < 600; i++) expecting.step(1 / 60)
const ahead = look(expecting, crossing)
assert(Math.abs(ahead.desiredAngle - 9.35) < 0.05, `looks ${ahead.desiredAngle} degrees ahead`)
assert(ahead.desiredVelocity.x < 0 && Math.abs(ahead.desiredVelocity.y) < 1e-6)
// R4: a wall in front of the point ahead.
assert.strictEqual(look(expecting, crossing, (_, p) => p.y === 0).desiredAngle, 0)
// R3: hidden for a moment, then seen again.
look(expecting, crossing, () => false)
assert.strictEqual(look(expecting, crossing).desiredAngle, 0)
// A tank that has been destroyed has no body any more.
crossing.active = false
crossing.realVelocity = () => assert.fail('a destroyed target was asked')
expecting.step(1 / 60)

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
    const template = { friendlyFire: false, pierces: false, pierceHitsContinuously: false, damage: new Damage(0, 20, 0, 0), ...properties }
    return Object.assign(Object.create(Projectile.prototype), { _template: template, _launch: { owner: me }, piercedEnemyIds: [], destroy() { this.destroyed = true }, body: {} })
}
const target = (name, team) => ({ name, team, taken: 0, takeDamage(damage) { this.taken += damage.energy; return {} } })
const [me, friend, foe] = [target('me', 'players'), target('friend', 'players'), target('foe', 'enemies')]
assert.deepStrictEqual([me, friend, foe].map(e => shot().canHit(e)), [false, false, true])
assert.deepStrictEqual([me, friend, foe].map(e => shot({ friendlyFire: true }).canHit(e)), [false, true, true])

const straight = { side: 'front', angle: 90, along: 0 }
// A hit deals its damage and ends the shot. The friendly fire factor only applies to that hit.
const regular = shot()
regular.hit(foe, straight)
assert(foe.taken === 20 && regular.destroyed)
shot({ friendlyFire: true }).hit(friend, straight, 0.33)
assert(Math.abs(friend.taken - 6.6) < 1e-9)

// A piercing shot continues, but hits every target once.
const piercing = shot({ pierces: true })
piercing.hit(foe, straight)
assert.deepStrictEqual([piercing.destroyed, piercing.canHit(foe), piercing.canHit(target('other', 'enemies'))], [undefined, false, true])
assert(shot({ pierces: true, pierceHitsContinuously: true }).canHit(foe))

// Homing missiles turn to the nearest enemy that they can see, and keep it for as long as the team sees it.
// The pictures are somewhere else, because only the places of the bodies count.
const body = (x, y) => ({ position: new Point(x, y), width: 0, height: 0 })
const enemyAt = (x, y) => ({ active: true, x: 2000, y: -2000, point: new Point(2000, -2000), body: body(x, y) })
const [hidden, near, far] = [enemyAt(100, 0), enemyAt(0, 300), enemyAt(0, -500)]
const [unseenByMissile, unseenByTeam] = [new Set([hidden]), new Set()]
const seen = (set, point) => ![...set].some(e => e.body.position.equals(point))
const foes = [far, hidden, near]
const providers = { foes: { all: () => foes }, los: { seesPoint: from => seen(unseenByMissile, from), isVisiblePoint: point => seen(unseenByTeam, point) } }
const missile = Object.assign(Object.create(Projectile.prototype), {
    _template: { stages: [{ from: 0, turnRate: 80 }], homing: { acquisitionRange: 1000 }, range: 1200, innerRotationSpeed: 0 }, _launch: { position: new Point(0, 0), providers },
    _flight: { speed: 450, direction: 0, age: 0, way: 0 }, x: 0, y: 900, body: body(0, 0), setAngle() {}, setVelocity() {}
})
const targetOfMissile = () => {
    missile.step(1 / 60)
    return missile._target
}
assert.strictEqual(targetOfMissile(), near)
assert(missile._flight.direction > 0)
unseenByMissile.add(near)
assert.strictEqual(targetOfMissile(), near)
unseenByTeam.add(near)
assert.strictEqual(targetOfMissile(), far)
far.active = false
foes.shift()
assert.strictEqual(targetOfMissile(), undefined)
// Only within its range for choosing one.
foes.push(enemyAt(1001, 0))
assert.strictEqual(targetOfMissile(), undefined)
foes.push(enemyAt(999, 0))
assert.strictEqual(targetOfMissile(), foes.at(-1))

// F-07 R5 and R6: a salvo shares out what it sees. Whoever has hit still counts, whoever chooses again no longer counts for its old target.
{
    const enemies = [enemyAt(300, 0), enemyAt(400, 0), enemyAt(500, 0)], salvo = [], lost = new Set()
    const launch = { position: new Point(0, 0), salvo, providers: { foes: { all: () => enemies.filter(e => e.active) }, los: { seesPoint: () => true, isVisiblePoint: point => seen(lost, point) } } }
    const next = () => {
        const shot = Object.assign(Object.create(Projectile.prototype), missile, { _template: { ...missile._template, homing: { acquisitionRange: 1000, spread: true } }, _launch: launch, _target: undefined })
        salvo.push(shot)
        shot.step(1 / 60)
        return shot
    }
    const chosen = () => enemies.map(e => salvo.filter(shot => shot._target === e).length)
    for(let i = 0; i < 4; i++) next()
    assert.deepStrictEqual(chosen(), [2, 1, 1])
    // Two have hit.
    salvo[0].active = salvo[1].active = false
    for(let i = 0; i < 5; i++) next()
    assert.deepStrictEqual(chosen(), [3, 3, 3])
    // The farthest one is destroyed, its missiles go to the others.
    enemies[2].active = false
    salvo.slice(2).forEach(shot => shot.step(1 / 60))
    assert.deepStrictEqual(chosen().slice(0, 2).sort(), [4, 5])
    // Nobody left, then the same one again: it must not count itself.
    const [first, second] = [enemyAt(300, 0), enemyAt(310, 0)]
    enemies.splice(0, 3, first, second)
    salvo.length = 0
    const shot = next()
    assert.strictEqual(shot._target, first)
    lost.add(first)
    second.active = false
    shot.step(1 / 60)
    assert.strictEqual(shot._target, first)
    assert.deepStrictEqual(chosen(), [1, 0])
    second.active = true
    shot.step(1 / 60)
    assert.strictEqual(shot._target, first, 'the nearest one, once it no longer counts itself')
}

const mountOf = (owner, position, angle) => ({ owner, position: () => position, angle: () => angle, onShot: () => {} })

// How weapons spread what they launch: places beside each other, a fan, or directions by chance.
function launches(weapon) {
    const launched = []
    // A single shot, because the later ones need a timer of the scene.
    weapon.shotsPerTrigger = 1
    weapon.projectile = { instantiate: (_, launch) => launched.push(launch) }
    weapon.trigger(mountOf({ active: true, heatValue: new ClampedNumber(100, 0, 0) }, new Point(100, 200), 90), 1e6)
    return launched.map(({ position: { x, y }, direction }) => [x, y, direction].map(value => Math.round(value * 1000) / 1000))
}
assert.deepStrictEqual(launches(new Weapons.LightMultiLaser()), [[110, 200, 90], [100, 200, 90], [90, 200, 90]])
assert.deepStrictEqual(launches(new Weapons.SpreadLaser()), [60, 75, 90, 105, 120].map(direction => [100, 200, direction]))
const { random } = Math, chances = [0, 0.5, 0.9]
let draws = 0
Math.random = () => chances[draws++]
assert.deepStrictEqual(launches(new Weapons.Shotgun()), [75, 90, 102].map(direction => [100, 200, direction]))
draws = 1
assert.deepStrictEqual(launches(new Weapons.SwarmLauncher()), [[100, 200, 90]])
Math.random = random

// The heat of a shot has to fit in, and only a shot costs it. Only a held trigger fires, and no destroyed weapon.
for(const [left, trigger, time, fires, isDestroyed] of [[4, 'held', 1e6, true], [3.5, 'held', 1e6, false], [100, 'free', 1e6, false], [100, 'silent', 1e6, false], [100, 'held', 0, false], [100, 'held', 1e6, false, 'destroyed']]) {
    const laser = new Weapons.LightLaser(), heatValue = new ClampedNumber(100, 0, 100 - left)
    let shots = 0
    if(isDestroyed) laser.destroy()
    laser.projectile = { instantiate: () => shots++ }
    assert.strictEqual(laser.heatPerTrigger, 4)
    laser.follow(mountOf({ active: true, team: 1, heatValue }, new Point(0, 0), 0), trigger, time, 1 / 60)
    assert.deepStrictEqual([shots, heatValue.remaining], fires ? [1, left - 4] : [0, left], `${trigger} with ${left} heat left`)
}

// F-07 R11: a magazine of two. Frames of 1/60 s, `held` tells for each time whether the trigger is held.
function shotsOf(ammo, seconds, held) {
    const cannon = new Weapons.HeavyCannon(), shots = []
    // Set by a timer in the game.
    cannon.ammo.setMax(ammo, true)
    cannon._shotsLeftInMagazine = 2
    cannon.projectile = { instantiate: () => shots.push(Math.round(t * 100) / 100) }
    let t = 1000
    const left = [], mount = mountOf({ active: true, team: 1, heatValue: new ClampedNumber(1e6, 0, 0) }, new Point(0, 0), 0)
    cannon.addNumberOfUsesCallback(() => left.push(cannon.shotsLeftInMagazine))
    for(let frame = 0; frame < seconds * 60; frame++, t += 1000 / 60) {
        cannon.update(t, 1000 / 60)
        if(held((t - 1000) / 1000)) cannon.follow(mount, 'held', t, 1 / 60)
    }
    return { at: shots.map(at => Math.round(at - 1000) / 1000), left, rest: [cannon.shotsLeftInMagazine, cannon.ammo.current] }
}
const always = shotsOf(60, 13, () => true)
assert.deepStrictEqual(always.left, [1, 0, 1, 0, 1, 0])
always.at.forEach((at, i) => assert(Math.abs(at - [0, 0.3, 5.8, 6.1, 11.6, 11.9][i]) < 0.1, `shell ${i} after ${at} s`))
// Whoever lets go after the first shell keeps the second one, and reloads only after it.
const later = shotsOf(60, 16, at => at < 0.1 || at > 9).at
later.forEach((at, i) => assert(Math.abs(at - [0, 9, 14.5, 14.8][i]) < 0.1, `shell ${i} after ${at} s`))
assert.strictEqual(later.length, 4)
// An odd number: the last magazine has one shell, then nothing is left to reload.
const odd = shotsOf(3, 20, () => true)
assert.deepStrictEqual([odd.at.length, odd.left, odd.rest], [3, [1, 0, 0], [0, 0]])

const Step = 2
/** Every place that the centre of a square body can get to from the given points, on a grid of 2 px. */
function reachable(walls, width, size, starts) {
    const columns = width * 32 / Step + 1, half = size / 2
    const isFree = place => {
        const x = place % columns * Step, y = Math.floor(place / columns) * Step
        for(let row = Math.floor((y - half) / 32); row * 32 < y + half; row++)
            for(let column = Math.floor((x - half) / 32); column * 32 < x + half; column++)
                if(walls[row * width + column]) return false
        return true
    }
    const places = new Set(starts.map(({ x, y }) => Math.round(y / Step) * columns + Math.round(x / Step)))
    for(const place of places)
        for(const next of [place - 1, place + 1, place - columns, place + columns])
            if(!places.has(next) && isFree(next)) places.add(next)
    return places
}

// The exit next to which the players enter a room leads back to where they came from.
const maps = path.join(__dirname, '../public/maps')
const rooms = new Map(fs.readdirSync(maps).filter(f => /^campaign_.*\.json$/.test(f)).map(file => {
    const { layers } = JSON.parse(fs.readFileSync(path.join(maps, file), 'utf8'))
    const objects = name => layers.find(l => l.name === name).objects
    const exits = objects('objectives').filter(o => o.type === 'objectives_change_room')
        .map(o => ({ ...o, target: o.properties.find(p => p.name === 'target').value.toLowerCase() }))
    // F-02 R19: routes themselves do not lead into walls. Enemies are 64 px wide, walls are tiles of 32 px, 1 px is the tolerance.
    const { data, width } = layers.find(l => l.name === 'collision')
    objects('navmesh').forEach(({ x, y, width: w, height: h }) => {
        for(let row = Math.floor((y - 31) / 32); row * 32 < y + h + 31; row++)
            for(let column = Math.floor((x - 31) / 32); column * 32 < x + w + 31; column++)
                assert(!data[row * width + column], `${file}: the walkable area at ${x},${y} reaches into the wall at tile ${column},${row}`)
    })
    // F-01 R17: the walkable areas are made for 64 px and routes reach 16 px beyond them, so the body must not get further than that.
    // Compared with a body of 64 px instead of the areas, because rooms 1 to 5 have corners without a walkable area.
    const starts = objects('entities').filter(o => o.type === 'spawn_player')
    const [small, large] = [PlayerEntity.BodySize, 64].map(size => reachable(data, width, size, starts))
    const near = []
    for(let y = -16; y <= 16; y += Step) for(let x = -16; x <= 16; x += Step) if(Math.hypot(x, y) <= 16) near.push((y * (width * 32 / Step + 1) + x) / Step)
    const lost = [...small].find(place => !near.some(way => large.has(place + way)))
    assert(lost === undefined, `${file}: a tank gets too far beyond the places for 64 px, to ${lost % (width * 32 / Step + 1) * Step},${Math.floor(lost / (width * 32 / Step + 1)) * Step}`)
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
