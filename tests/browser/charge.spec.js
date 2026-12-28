const { test, expect, firstRoom, rule } = require('./game')

const secondRoom = 'Campaign_01_Room_002'

/**
 * The Hornet of a player at 700, 500 with the hull at 0 degrees, and nobody else around.
 * `shots` has every bolt of the players in all rooms, `gun` is its charge laser.
 */
async function setUp(game, playerNumber = 0) {
    await game.page.evaluate(async playerNumber => {
        const { EnemyTemplates } = await import('/entities/templates/Enemies.ts')
        window.enter = (x = 700, y = 500) => {
            closeExits()
            room().enemies.slice().forEach(e => e.kill())
            window.hornet = room().players.find(p => p.playerNumber === playerNumber)
            hornet.setAngle(0)
            place(hornet, x, y)
        }
        enter()
        window.gun = hornet.tank.triggeredEquipmentGroup(0)[0][0]
        window.ball = () => { const b = hornet._chargeBalls.get(gun)?.ball; return b?.visible ? { x: b.x, y: b.y, radius: b.radius, color: b.fillColor, alpha: b.alpha } : undefined }
        window.bar = () => { const b = game.scene.getScene('HudScene').children.list.find(c => c._ammoCounter); return { share: b.percentage, isFull: b._chargeIsFull } }
        window.shots = []
        const proto = Object.getPrototypeOf(room().colliders.playerProjectiles), { add } = proto
        proto.add = function(shot, ...args) {
            const { hit, _launch: l } = shot
            if(l?.owner.team === 1) {
                shots.push(Object.assign(shot, { at: room().time.now, energy: shot.damage.energy, aside: l.direction - hornet.angle - hornet.turretAngle, heatBefore: hornet.heat }))
                shot.hit = function(tank, ...args) { shot.met = tank; return hit.call(shot, tank, ...args) }
            }
            return add.call(this, shot, ...args)
        }
        window.addEnemy = (name, x, y, angle) => {
            room().createEnemy(x, y, angle, EnemyTemplates[name])
            const enemy = room().enemies.at(-1)
            enemy._ai.compute = () => ({ desiredAngle: angle, desiredVelocity: { x: 0, y: 0 }, equipmentTriggers: [], route: [] })
            return enemy
        }
    }, playerNumber)
    await game.aim(1400, 500)
    await game.run(1000)
}
const energies = game => game.page.evaluate(() => shots.map(s => Math.round(s.energy)))
const look = game => game.page.evaluate(() => ({ charge: gun.charge, ball: ball(), bar: bar(), heat: hornet.heat, shots: shots.length }))
/** Holds the left mouse button. A frame is 16 ms. */
async function charge(game, ms) {
    await game.page.mouse.down()
    await game.run(ms)
    await game.page.mouse.up()
    await game.run(50)
}
const cool = game => game.page.evaluate(() => { hornet.heat = 0; shots.length = 0 })

test('holding charges, letting go fires, and the ball and the bar show the charge', async ({ game }) => {
    await game.start('Hornet')
    await setUp(game)
    expect(await look(game)).toMatchObject({ ball: undefined, bar: { share: 0, isFull: false }, shots: 0 })
    await game.page.evaluate(() => {
        window.course = []
        room().events.on('postupdate', () => { const b = ball(); if(b) course.push({ ...b, charge: gun.charge, heat: hornet.heat, bar: bar(), hull: hornet.angle, turret: hornet.turretAngle }) })
    })
    // The turret still turns, and the shot goes where it points when the button is let go.
    await game.aim(700, 900)
    await game.page.mouse.down()
    await game.run(300)
    await game.aim(1400, 500)
    await game.run(1260)
    const full = await look(game)
    expect(full.shots, 'nothing is fired while the trigger is held').toBe(0)
    expect(full.charge).toBe(1)
    expect(Math.abs(full.heat - 25), `${full.heat} heat after a full charge`).toBeLessThanOrEqual(2)
    expect(full).toMatchObject({ ball: { radius: 7 }, bar: { share: 1, isFull: true } })
    await game.run(300)
    await game.aim(700, 100)
    await game.run(200)
    const { heat } = await look(game)
    await game.page.mouse.up()
    await game.run(17)
    const [shot] = await game.page.evaluate(() => shots.map(({ energy, aside, heatBefore, _launch }) => ({ energy, aside, heatBefore, direction: _launch.direction })))
    expect(shot.energy).toBeCloseTo(120, 5)
    expect(Math.abs(shot.aside)).toBeLessThan(1e-6)
    expect(shot.direction, 'the turret is on its way').toBeLessThan(-10)
    // It has only cooled.
    expect(shot.heatBefore).toBeLessThan(heat)
    expect(await look(game)).toMatchObject({ ball: undefined, bar: { isFull: false }, shots: 1 })
    await game.run(100)
    // 0.1 of 0.5 s have passed.
    expect(Math.abs((await look(game)).bar.share - 0.8), 'the pause').toBeLessThan(0.1)
    await game.run(600)
    expect((await look(game)).bar.share).toBe(0)

    const course = await game.page.evaluate(() => course)
    course.forEach(({ charge, radius, bar, x, y, turret, color, alpha }) => {
        expect(radius).toBeCloseTo(2 + 5 * charge, 5)
        expect(bar.share).toBeCloseTo(charge, 5)
        expect(bar.isFull).toBe(charge === 1)
        // 20 px in front of the middle, wherever the turret points.
        expect([Math.hypot(x, y), (Math.atan2(y, x) * 180 / Math.PI)]).toEqual([expect.closeTo(20, 4), expect.closeTo(turret, 4)])
        if(charge < 1) expect(color).toBe(0x2ce8f5)
        expect(alpha).toBe(1)
    })
    // White once, for a moment, when it is full.
    const white = course.flatMap(({ color }, i) => color === 0xffffff ? [i] : [])
    expect(course[white[0]].charge).toBe(1)
    expect(course[white[0] - 1].charge).toBeLessThan(1)
    expect(white.at(-1) - white[0]).toBe(white.length - 1)
    expect(white.length).toBeGreaterThan(3)
    expect(white.length).toBeLessThan(9)
})

test('the ball stays at the muzzle when the hull has turned', rule, async ({ game }) => {
    await game.start('Hornet')
    await setUp(game)
    for(const hull of [50, -120]) {
        await game.page.evaluate(hull => { hornet.setAngle(hull); hornet.turretAngle = 70 }, hull)
        await game.aim(1400, 500)
        await game.page.mouse.down()
        await game.run(100)
        const { off, turned } = await game.page.evaluate(() => {
            const { x, y } = hornet._chargeBalls.get(gun).ball.getWorldPoint()
            const direction = (hornet.angle + hornet.turretAngle) * Math.PI / 180
            return { off: Math.hypot(x - hornet.x - 20 * Math.cos(direction), y - hornet.y - 20 * Math.sin(direction)), turned: hornet.angle }
        })
        expect(turned).toBeCloseTo(hull, 5)
        expect(off, `${off} px off with the hull at ${hull}`).toBeLessThan(0.01)
        await game.page.mouse.up()
        await game.run(800)
    }
})

test('at the maximum heat it fires by itself, and blinks before', rule, async ({ game }) => {
    await game.start('Hornet')
    await setUp(game)
    for(const [heat, seconds] of [[0, 6.9], [50, 3.3]]) {
        await game.page.evaluate(heat => {
            hornet.heat = heat
            shots.length = 0
            window.dims = []
            window.pressedAt = undefined
            window.watcher ??= room().events.on('postupdate', () => {
                if(gun.charge === undefined) return
                window.pressedAt ??= room().time.now
                dims.push([room().time.now, hornet.heat, ball().alpha < 1])
            })
        }, heat)
        await game.page.mouse.down()
        await game.run(seconds * 1000 + 400)
        const [energy, after, dims] = await game.page.evaluate(() => [shots.map(s => s.energy), (shots[0]?.at - pressedAt) / 1000, dims])
        expect(energy).toEqual([expect.closeTo(120, 5)])
        expect(Math.abs(after - seconds), `after ${after} s`).toBeLessThanOrEqual(0.3)
        // Five times per second from 80 heat on, which is about 1.4 s.
        const blinks = dims.filter(([, , isDim], i) => isDim && !dims[i - 1][2])
        expect(dims.filter(([, heat, isDim]) => isDim && heat < 80)).toEqual([])
        const warned = (dims.at(-1)[0] - dims.find(([, heat]) => heat >= 80)[0]) / 1000
        expect(Math.abs(warned - 1.4), `${warned} s of warning`).toBeLessThan(0.2)
        expect(Math.abs(blinks.length - warned * 5), `${blinks.length} blinks`).toBeLessThanOrEqual(1)
        await game.run(5000)
        expect(await look(game), 'held on').toMatchObject({ charge: undefined, ball: undefined, shots: 1 })
        await game.page.mouse.up()
        await game.run(50)
        await charge(game, 100)
        expect((await energies(game)).length, 'a new press').toBe(2)
        await game.run(1000)
    }
})

test('a press needs room for its heat, and waits for the pause', rule, async ({ game }) => {
    await game.start('Hornet')
    await setUp(game)
    await game.page.evaluate(() => { hornet.heat = 97 })
    await charge(game, 3000)
    expect(await energies(game)).toEqual([])

    await cool(game)
    await game.page.evaluate(() => {
        window.started = []
        room().events.on('postupdate', () => { if(gun.charge === 0) started.push(room().time.now) })
    })
    await charge(game, 100)
    // Pressed again 0.1 s after the shot and held on.
    await game.run(50)
    await charge(game, 1000)
    const [at, starts] = await game.page.evaluate(() => [shots.map(s => s.at), started])
    expect(at.length).toBe(2)
    const pause = (starts.find(time => time > at[0]) - at[0]) / 1000
    expect(Math.abs(pause - 0.5), `${pause} s`).toBeLessThan(0.04)
})

test('a click fires a tap, and a full bolt looks larger without hitting more', rule, async ({ game }) => {
    await game.start('Hornet')
    await setUp(game)
    for(const ms of [34, 90]) {
        await cool(game)
        await charge(game, ms)
        const [energy] = await energies(game)
        expect(energy).toBeGreaterThanOrEqual(20)
        expect(energy, `${ms} ms`).toBeLessThanOrEqual(26)
        await game.run(600)
    }
    const bolt = () => game.page.evaluate(() => { const { displayWidth, displayHeight, body } = shots[0]; return { picture: [displayWidth, displayHeight], body: [body.width, body.height], speed: body.velocity.length() } })
    const bolts = []
    for(const ms of [17, 1600]) {
        await cool(game)
        await game.page.mouse.down()
        await game.run(ms)
        await game.page.mouse.up()
        await game.run(34)
        bolts.push(await bolt())
        await game.run(1600)
    }
    for(const { body, speed } of bolts) expect([...body, speed]).toEqual([expect.closeTo(23, 5), expect.closeTo(9, 5), expect.closeTo(600, 5)])
    expect(bolts[1].picture[0] / 32).toBeCloseTo(1.6, 5)
    expect(bolts[0].picture[0] / 32).toBeLessThan(1.02)
    // The edge of a tank: both hit it or miss it at the same places.
    const met = await game.page.evaluate(async () => {
        const target = addEnemy('light_fighter', 1000, 500, 180), result = []
        for(const picture of [1, 1.6]) for(const beside of [-24, -23, -22, -21, 21, 22, 23, 24]) {
            toughen(target)
            const shot = gun.projectile.instantiate(room(), { position: { x: 900, y: 500 + beside }, direction: 0, owner: { team: 1, name: 'somebody' }, providers: room().playerProviderCollection, colliderFunc: room().colliders.addPlayerProjectileFunc, salvo: [], factors: { damage: 1, picture } })
            result.push(shot)
        }
        window.bolts = result
    }).then(() => game.run(500)).then(() => game.page.evaluate(() => bolts.map(b => b.met !== undefined)))
    expect(met.slice(0, 8)).toEqual(met.slice(8))
    expect(new Set(met).size).toBe(2)
})

test('what a full charge destroys, and what it does to teammates and barriers', rule, async ({ game }) => {
    await game.start('Hornet')
    await setUp(game)
    for(const [name, distance, angle, ms, count, dies] of [['light_fighter', 400, 180, 1600, 1, true], ['light_fighter', 400, 180, 500, 1, false], ['bulwark', 400, 0, 1600, 2, false], ['bulwark', 400, 0, 1600, 3, true]]) {
        await game.page.evaluate(([name, distance, angle]) => { window.target = addEnemy(name, 700 + distance, 500, angle) }, [name, distance, angle])
        for(let i = 0; i < count; i++) {
            await cool(game)
            await charge(game, ms)
            await game.run(900)
        }
        expect(await game.page.evaluate(() => !target.active), `${count} x ${ms} ms at a ${name}`).toBe(dies)
        await game.page.evaluate(() => { if(target.active) target.kill() })
    }
    // Friendly fire: 40 raw damage, first on the shield.
    await game.page.evaluate(() => { window.mate = addTeammate('Claymore', 1000, 500, 180) })
    const points = () => game.page.evaluate(() => mate.shields + hullOf(mate) + mate.structure)
    const before = await points()
    await cool(game)
    await charge(game, 1600)
    await game.run(900)
    expect(before - await points()).toBeCloseTo(120 * 0.33 * 0.66, 3)
    await game.page.evaluate(() => { mate.kill(); room().players.splice(1) })
})

test('a full charge costs the barrier of a teammate 12 heat, a tap 2', rule, async ({ game }) => {
    await game.startTeam('Hornet', 'Bumblebee')
    await setUp(game)
    await game.page.evaluate(() => {
        window.mate = room().players[1]
        mate.setAngle(180)
        place(mate, 1000, 500)
        window.stops = []
        const { stop } = mate.barrier
        mate.barrier.stop = function(...args) { const before = mate.heat; stop.apply(this, args); stops.push(mate.heat - before) }
    })
    await game.pads.button(0, 'LT', 1)
    // One frame of charge at most.
    for(const ms of [17, 1600]) {
        await game.page.evaluate(() => { mate.heat = 0 })
        await charge(game, ms)
        await game.run(900)
    }
    const stops = await game.page.evaluate(() => stops)
    expect(stops.length).toBe(2)
    expect(Math.abs(stops[0] - 2), `${stops[0]}`).toBeLessThan(0.15)
    expect(Math.abs(stops[1] - 12), `${stops[1]}`).toBeLessThan(0.15)
})

test('no charge gets through a door, in both directions', rule, async ({ game }) => {
    await game.start('Hornet')
    await setUp(game)
    // `last` has the first words of the trigger in every room. With `letGo` the trigger is free from the first frame of the next room on.
    await game.page.evaluate(() => {
        const proto = hornet.constructor.prototype, { update, handleTriggers } = proto
        window.words = {}
        proto.handleTriggers = function(triggers, ...args) {
            (words[this.scene.scene.key] ??= []).push(triggers[0])
            return handleTriggers.call(this, triggers, ...args)
        }
        proto.update = function(...args) {
            if(window.letGo && this.scene.scene.key === letGo) {
                const { _input } = this
                this._input = { hasPointer: true, request: () => ({ ..._input.request(), triggers: Array(6).fill(false) }) }
                update.apply(this, args)
                this._input = _input
                return
            }
            update.apply(this, args)
        }
    })
    // Into a new room and back into a known one, each with the trigger held on and let go in the first frame. The third way leads into a known room as well.
    let from = firstRoom
    for(const letsGo of [false, true]) for(const to of [secondRoom, firstRoom]) {
        const what = `${from} to ${to}, ${letsGo ? 'let go' : 'held on'}`
        await game.page.evaluate(() => { hornet.heat = 0; shots.length = 0 })
        await game.page.mouse.down()
        // An entrance only works after the tank has been seen away from it.
        await game.page.evaluate(() => { delete room().exits.update })
        await game.run(1700)
        expect(await look(game), what).toMatchObject({ charge: 1, shots: 0 })
        await game.page.evaluate(([to, letsGo]) => {
            window.words = {}
            window.letGo = letsGo ? to : undefined
            hornet.setAngle(0)
            place(hornet, ...(room().scene.key === 'Campaign_01_Room_001' ? [1710, 60] : [790, 960]))
        }, [to, letsGo])
        await game.runUntilActive(to)
        await game.page.evaluate(() => { enter() })
        await game.run(500)
        const words = await game.page.evaluate(to => words[to], to)
        expect(words[0], `${what}: first frame`).toBe('silent')
        expect(new Set(words.slice(1)), what).toEqual(new Set([letsGo ? 'free' : 'silent']))
        expect(await look(game), what).toMatchObject({ charge: undefined, ball: undefined, bar: { share: 0, isFull: false }, shots: 0 })
        await game.page.mouse.up()
        await game.run(500)
        expect((await look(game)).shots, `${what}: let go in the room`).toBe(0)
        await game.page.evaluate(() => { window.letGo = undefined })
        await game.run(50)
        await game.aim(1400, 500)
        await charge(game, 760)
        const [energy] = await energies(game)
        expect(Math.abs(energy - 70), `${what}: ${energy} from the beginning`).toBeLessThanOrEqual(5)
        await game.run(1000)
        from = to
    }
})

test('a gamepad charges with RT, and without it nothing is fired', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Hornet')
    await setUp(game, 1)
    const rt = (value, pad = 0) => game.pads.button(pad, 'RT', value)
    await rt(0.35)
    await game.run(1600)
    expect((await look(game)).charge).toBe(1)
    await rt(0.25)
    await game.run(50)
    expect(await energies(game)).toEqual([120])

    // Another gamepad takes over with the same trigger, in the same frame and later.
    let pad = 0
    for(const pause of [0, 1000]) {
        await cool(game)
        await game.run(1000)
        await rt(1, pad)
        await game.run(1000)
        expect((await look(game)).charge).toBeGreaterThan(0.6)
        const next = pad + 1
        if(pause > 0) {
            await game.pads.disconnect(pad)
            await game.run(pause)
            expect(await look(game), 'without a gamepad').toMatchObject({ charge: undefined, ball: undefined, shots: 0 })
            await game.pads.connect(next, 'RT')
        }
        else {
            await game.pads.connect(next, 'RT')
            await game.pads.disconnect(pad)
        }
        await game.run(1000)
        expect(await look(game), 'taken over').toMatchObject({ charge: undefined, shots: 0 })
        await rt(0, next)
        await game.run(500)
        expect(await energies(game), 'let go').toEqual([])
        pad = next
    }
})

test('nothing is fired and the ball disappears when the weapon or the tank is destroyed', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Hornet')
    await setUp(game, 1)
    for(const what of ['weapon', 'tank']) {
        await game.page.evaluate(() => { gun._isDestroyed = false })
        await game.pads.button(0, 'RT', 1)
        await game.run(1000)
        expect((await look(game)).ball).toBeDefined()
        await game.page.evaluate(what => { what === 'weapon' ? gun.destroy() : hornet.kill() }, what)
        await game.run(50)
        expect(await game.page.evaluate(() => [gun.charge, shots.length, hornet.active ? ball() : hornet.list.length])).toEqual([undefined, 0, what === 'weapon' ? undefined : 0])
        await game.pads.button(0, 'RT', 0)
        await game.run(500)
        expect(await game.page.evaluate(() => shots.length)).toBe(0)
    }
    expect(await game.page.evaluate(() => bar().isFull)).toBe(false)
})
