const { test, expect, firstRoom, rule } = require('./game')

const secondRoom = 'Campaign_01_Room_002'

/**
 * The tank of player 0 at 900, 500 with the hull at 0 degrees, and nobody else. Its input comes from `input`: throttle, aim and triggers.
 * `shots` has everything that players launch, with the direction and place it has to have.
 */
async function setUp(game) {
    await game.page.evaluate(async () => {
        const { EnemyTemplates } = await import('/entities/templates/Enemies.ts')
        window.input = { throttle: 0, steering: 0, aim: { direction: 0, distance: 300 }, triggers: [false, false] }
        window.enter = () => {
            const r = room(), [p] = r.players
            closeExits()
            r.enemies.slice().forEach(e => e.kill())
            window.tank = p
            p._input = { request: () => window.input, hasPointer: false }
            p.setAngle(0)
            place(p, 900, 500)
            window.shots = []
            const { playerProjectiles } = r.colliders, { add } = playerProjectiles
            if(Object.hasOwn(playerProjectiles, 'add')) return
            playerProjectiles.add = function(shot, ...args) {
                const { hit } = shot
                shot.hit = function(target, ...args) { shot.met = target; return hit.call(shot, target, ...args) }
                const { x, y } = shot._launch.position
                shots.push(Object.assign(shot, { aside: shot._launch.direction - tank.angle - tank.turretAngle, x0: x - tank.x, y0: y - tank.y, firedAt: r.time.now }))
                return add.call(this, shot, ...args)
            }
        }
        enter()
        window.weapons = [0, 1].map(group => tank.tank.triggeredEquipmentGroup(group).map(([weapon]) => weapon))
        /** Points the turret there at once. */
        window.aimAt = direction => { input.aim.direction = direction; tank.turretAngle = direction - tank.angle }
        window.ready = () => {
            shots.length = 0
            tank.heat = 0
            weapons.flat().forEach(w => { w.lastUsedAt = -1e6; w.ammo.current = w.ammo.max; if(w.shotsPerMagazine) { w._shotsLeftInMagazine = w.shotsPerMagazine; w._isReloadingMagazine = false } })
        }
        window.addEnemy = (name, x, y, angle = 180) => {
            room().createEnemy(x, y, angle, EnemyTemplates[name])
            const enemy = room().enemies.at(-1)
            enemy._ai.compute = () => ({ desiredAngle: angle, desiredVelocity: { x: 0, y: 0 }, equipmentTriggers: [], route: [] })
            return enemy
        }
        window.shift = () => [tank.mainSprite.y, tank._shieldGlow.y, tank._turretSprite.y - tank.tank.turretOffset.y]
    })
    await game.run(100)
}

/** Fires groups once with everything ready, and waits. */
async function fire(game, groups, ms) {
    await game.page.evaluate(groups => { ready(); input.triggers = [0, 1].map(g => groups.includes(g)) }, groups)
    await game.run(35)
    await game.page.evaluate(() => { input.triggers = [false, false] })
    await game.run(ms - 35)
}
const put = (game, x, y, direction = 0) => game.page.evaluate(([x, y, direction]) => { tank.setAngle(0); tank._speed = 0; place(tank, x, y); aimAt(direction) }, [x, y, direction])
const at = game => game.page.evaluate(() => ({ x: tank.x, y: tank.y, angle: tank.angle }))

test('the cannon kicks the turret away, but never its own shell', rule, async ({ game }) => {
    await game.start('Lance')
    await setUp(game)
    for(const direction of [0, 90]) {
        const { off, jumps, rests } = await game.page.evaluate(direction => {
            // Exact steps, because the turret starts to come back in the step in which it jumps.
            game.loop.stop()
            const step = () => { window.clock = (window.clock ?? room().time.now + 1000) + 1000 / 60; game.step(clock, 1000 / 60) }
            const off = [], jumps = [], rests = []
            place(tank, 900, 500)
            aimAt(direction)
            for(let i = 0; i < 100; i++) {
                ready()
                input.triggers = [true, false]
                for(let n = 0; shots.length === 0 && n < 10; n++) step()
                input.triggers = [false, false]
                const before = tank.turretAngle
                step()
                off.push(shots[0].aside)
                jumps.push(tank.turretAngle - before)
                for(let n = 0; n < 60; n++) step()
                rests.push(tank.turretAngle)
                place(tank, 900, 500)
            }
            return { off, jumps, rests }
        }, direction)
        off.forEach(angle => expect(Math.abs(angle)).toBeLessThan(1e-6))
        rests.forEach(angle => expect(angle).toBeCloseTo(direction, 5))
        // In the step of the jump it already turns back by 1.25 degrees.
        jumps.forEach(jump => { expect(Math.abs(jump)).toBeGreaterThan(20 - 1.3); expect(Math.abs(jump)).toBeLessThan(40) })
        const left = jumps.filter(jump => jump < 0).length
        expect(left).toBeGreaterThanOrEqual(35)
        expect(left).toBeLessThanOrEqual(65)
    }
})

test('a shell does not touch the rockets on the hull', rule, async ({ game }) => {
    await game.start('Lance')
    await setUp(game)
    const rockets = () => game.page.evaluate(() => shots.filter(s => s._template.stages.length > 0).map(s => [s._launch.direction, Math.round(s.x0), Math.round(s.y0)]))
    await fire(game, [1], 300)
    const alone = await rockets()
    expect(alone).toEqual([[0, 5, -13], [0, 5, 13]])
    await put(game, 900, 500, 90)
    await fire(game, [0, 1], 300)
    expect(await rockets()).toEqual(alone)
    // Right after the shell, while the turret is off.
    await put(game, 900, 500, 90)
    await fire(game, [0], 60)
    expect(await game.page.evaluate(() => Math.abs(tank.turretAngle - 90))).toBeGreaterThan(5)
    await game.page.evaluate(() => { window.before = tank.angle; input.triggers = [false, true] })
    await game.run(35)
    expect(await rockets()).toEqual(alone)
    expect((await at(game)).angle).toBe(0)

    // R4: a weapon on the hull pushes, but never moves the turret, whatever its values say.
    await put(game, 900, 500)
    await game.page.evaluate(() => {
        weapons[1].forEach(w => { w.recoil = { jump: 40, push: 50, rocking: 0 } })
        window.furthest = 0
        room().events.on('postupdate', () => { furthest = Math.max(furthest, Math.abs(tank.turretAngle)) })
    })
    await fire(game, [1], 1000)
    expect(await game.page.evaluate(() => furthest)).toBe(0)
    expect(900 - (await at(game)).x).toBeGreaterThan(10)
})

for(const [name, group, way] of [['Claymore', [0], 10], ['Lance', [0], 13]])
    test(`recoil pushes a ${name} along its hull and rocks its picture`, async ({ game }) => {
        await game.start(name)
        await setUp(game)
        const lean = name === 'Lance' ? 3 : 2
        await game.page.evaluate(() => {
            window.course = []
            room().events.on('postupdate', () => course.push([room().time.now, ...shift(), tank.turretAngle]))
        })
        for(const [direction, forwards, shifted] of [[0, -way, 0], [180, way, 0], [90, 0, -lean], [-90, 0, lean]]) {
            await put(game, 900, 500, direction)
            await game.page.evaluate(() => { course.length = 0 })
            await fire(game, group, 2000)
            const { x, y } = await at(game), what = `gun at ${direction}`
            expect(Math.abs(x - 900 - forwards), `${what}: ${x - 900} px`).toBeLessThanOrEqual(forwards === 0 ? 1 : 3)
            expect(Math.abs(y - 500), what).toBeLessThan(0.01)
            const { course, first, last } = await game.page.evaluate(() => ({ course, first: shots[0].firedAt, last: shots.at(-1).firedAt }))
            // Hull and glow together, the turret twice as far.
            course.forEach(([, hull, glow, turret]) => { expect(glow).toBe(hull); expect(turret).toBeCloseTo(2 * hull, 5) })
            const peak = course.reduce((a, b) => Math.abs(b[1]) > Math.abs(a[1]) ? b : a)[1]
            expect(Math.abs(peak - shifted), `${what}: shifted by ${peak}`).toBeLessThan(shifted === 0 ? 0.01 : 0.2)
            expect(Math.max(...course.filter(([time]) => time > last + 600).map(([, hull]) => Math.abs(hull)))).toBe(0)
            // It leans until the last shot and does not tremble.
            const during = course.filter(([time]) => time > first && time <= last).map(([, hull]) => Math.abs(hull))
            during.forEach((shift, i) => expect(shift).toBeGreaterThanOrEqual((during[i - 1] ?? 0) - 1e-6))
            if(name === 'Claymore')
                course.forEach(([,,,, angle]) => expect(Math.abs(Math.abs(angle) - Math.abs(direction)), 'the turret does not jump').toBeLessThan(1e-6))
        }
    })

test('at top speed a salvo stops a Claymore, and it is never faster than that', rule, async ({ game }) => {
    await game.start('Claymore')
    await setUp(game)
    await game.page.evaluate(() => { window.speeds = []; room().physics.world.on('worldstep', () => speeds.push([room().time.now, tank._speed, tank.body.velocity.length()])) })
    await put(game, 700, 500)
    await game.page.evaluate(() => { input.throttle = 1 })
    await game.run(2000)
    expect(await game.page.evaluate(() => tank._speed)).toBe(60)
    await fire(game, [0], 1000)
    const slowest = await game.page.evaluate(() => Math.min(...speeds.filter(([time]) => time >= shots[0].firedAt).map(([, speed]) => speed)))
    expect(Math.abs(slowest - 3), `${slowest} px/s`).toBeLessThanOrEqual(5)
    // Both directions, with all guns.
    for(const [throttle, direction] of [[1, 180], [-1, 0], [0, 0]]) {
        await put(game, 900, 500, direction)
        await game.page.evaluate(throttle => { input.throttle = throttle; speeds.length = 0 }, throttle)
        await fire(game, [0, 1], 1200)
        expect(await game.page.evaluate(() => Math.max(...speeds.flatMap(([, speed, velocity]) => [Math.abs(speed), velocity])))).toBeLessThanOrEqual(60 + 1e-6)
    }
})

test('walls and tanks stop the push', rule, async ({ game }) => {
    await game.start('Claymore')
    await setUp(game)
    const drivesOff = async () => {
        const { x } = await at(game)
        await game.page.evaluate(() => { input.throttle = 1 })
        await game.run(1500)
        expect((await at(game)).x - x).toBeGreaterThan(25)
        await game.page.evaluate(() => { input.throttle = 0 })
        await game.run(1000)
    }
    // The wall ends at x = 32, the body of a tank is 44 px wide.
    await put(game, 54, 300)
    await fire(game, [0, 1], 2000)
    expect(Math.abs((await at(game)).x - 54)).toBeLessThan(0.01)
    await drivesOff()

    await put(game, 900, 500)
    await game.page.evaluate(() => { window.mate = addTeammate('Broadsword', 852.01, 500, 0); window.hull = [hullOf(mate), hullOf(tank)] })
    await game.run(50)
    const [mate, own] = [await game.page.evaluate(() => [mate.x, mate.y]), await at(game)]
    await fire(game, [0, 1], 2000)
    expect(await game.page.evaluate(() => [mate.x, mate.y])).toEqual(mate)
    expect(Math.abs((await at(game)).x - own.x)).toBeLessThan(0.1)
    expect(await game.page.evaluate(() => [hullOf(mate) - hull[0], hullOf(tank) - hull[1]])).toEqual([0, 0])
    await drivesOff()
    // Without an obstacle all guns together push it by its own length.
    await put(game, 900, 300)
    await fire(game, [0, 1], 2000)
    expect(900 - (await at(game)).x).toBeGreaterThan(30)
})

test('salvos next to walls and corners never leave a tank stuck', rule, async ({ game }) => {
    test.setTimeout(120_000)
    await game.start('Claymore')
    await setUp(game)
    // Corners and sides of the room, and the wall inside it that ends at 480, 544.
    const places = [[54, 54, 0], [54, 54, 45], [54, 54, 90], [54, 300, 0], [1000, 54, 90], [502, 970, 0], [502, 970, -45], [502, 600, 0], [502, 600, 30], [464, 522, -90]]
    const results = await game.page.evaluate(places => {
        game.loop.stop()
        let time = room().time.now + 1000
        const steps = n => { for(let i = 0; i < n; i++) { time += 1000 / 60; game.step(time, 1000 / 60) } }
        const { los } = room().playerProviderCollection, results = []
        const isInWall = () => [-21, 21].some(x => [-21, 21].some(y => los.touchesWall({ x: tank.body.center.x + x, y: tank.body.center.y + y })))
        for(const [x, y, hull] of places)
            for(let i = 0; i < 10; i++) {
                tank.setAngle(hull)
                tank._speed = 0
                place(tank, x, y)
                aimAt(hull + i * 36)
                ready()
                input.triggers = [true, true]
                steps(3)
                input.triggers = [false, false]
                steps(60)
                const inWall = isInWall(), from = { x: tank.x, y: tank.y }
                input.throttle = 1
                steps(90)
                input.throttle = 0
                results.push({ what: `${x}, ${y}, hull ${hull}, turret ${i * 36}`, inWall: inWall || isInWall(), way: Math.hypot(tank.x - from.x, tank.y - from.y), shots: shots.length })
            }
        return results
    }, places)
    expect(results.length).toBe(100)
    for(const { what, inWall, way, shots } of results) {
        expect(inWall, what).toBe(false)
        expect(shots, what).toBe(40)
        expect(way, `${what}: drives off`).toBeGreaterThan(20)
    }
})

test('the rocking moves neither the hit area nor the muzzle', rule, async ({ game }) => {
    await game.start('Claymore')
    await setUp(game)
    await put(game, 900, 500, 90)
    const muzzles = () => game.page.evaluate(() => shots.map(s => [Math.round(s.x0 * 1e3) / 1e3 + 0, Math.round(s.y0 * 1e3) / 1e3]))
    await fire(game, [0], 2000)
    expect(new Set((await muzzles()).map(String))).toEqual(new Set(['0,10']))
    // A turret that is not in the middle of its tank.
    await game.page.evaluate(() => { tank.tank.turretOffset.x = 6; tank._turretSprite.x = 6 })
    await fire(game, [0], 2000)
    expect(new Set((await muzzles()).map(String))).toEqual(new Set(['0,16']))
    // Bolts that just hit or miss the edge of a tank that leans and of one that does not.
    const hits = async rocks => {
        const lost = []
        for(const beside of [-22, -20, -18, 0, 18, 20, 22]) {
            await game.page.evaluate(async ([beside, rocks]) => {
                const { LightLaser } = await import('/entities/templates/Projectiles.ts'), r = room()
                place(tank, 900, 500); setHull(tank); tank.shields = 0
                window.hull = hullOf(tank)
                tank._rocking = rocks ? { from: 3, to: 3, age: 0 } : { from: 0, to: 0, age: Infinity }
                window.hold = rocks
                window.keep ??= r.events.on('update', () => { if(hold) tank._rocking = { from: 3, to: 3, age: 0 } })
                LightLaser.instantiate(r, { position: { x: 1000, y: 500 + beside }, direction: 180, owner: { team: 3, name: 'somebody' }, providers: r.enemyProviderCollection, colliderFunc: r.colliders.addEnemyProjectileFunc, salvo: [] })
            }, [beside, rocks])
            await game.run(100)
            if(rocks) expect((await game.page.evaluate(() => shift()))[0]).toBeCloseTo(3, 5)
            await game.run(400)
            lost.push(await game.page.evaluate(() => hull - hullOf(tank) > 0))
        }
        return lost
    }
    const without = await hits(false)
    expect(new Set(without).size).toBe(2)
    expect(await hits(true)).toEqual(without)
})

test('recoil and rocking end with a room change, but not with the trigger', rule, async ({ game }) => {
    await game.start('Claymore')
    await setUp(game)
    await put(game, 900, 500, 90)
    await fire(game, [0], 300)
    expect(await game.page.evaluate(() => [shots.length < 20, Math.round(shift()[0] * 10) / 10])).toEqual([true, -2])
    await game.run(400)
    expect(await game.page.evaluate(() => shots.length)).toBe(20)

    await put(game, 900, 500, 60)

    await fire(game, [0], 200)
    // A kick that no step has applied waits in the sleeping room.
    await game.page.evaluate(name => { window.old = tank; old._kick = { turn: 30, speed: -50 }; room().switchScene(name) }, secondRoom)
    await game.runUntilActive(secondRoom)
    await game.page.evaluate(() => { enter() })
    await game.run(300)
    expect(await game.page.evaluate(() => [tank._speed, ...shift()])).toEqual([0, 0, 0, 0])
    await game.page.evaluate(name => room().switchScene(name), firstRoom)
    await game.runUntilActive(firstRoom)
    await game.page.evaluate(() => { window.tank = old; input.aim.direction = tank.angle })
    const before = await at(game)
    await game.run(300)
    expect(await at(game)).toEqual(before)
    expect(await game.page.evaluate(() => [tank._speed, tank.turretAngle, ...shift()])).toEqual([0, 0, 0, 0, 0])
})
