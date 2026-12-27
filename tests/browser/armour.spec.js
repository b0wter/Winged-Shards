const { test, expect, firstRoom, rule } = require('./game')

/** Leaves an idle Bulwark in the open, and adds helpers for shooting at any tank from any direction. */
async function setUp(game) {
    await game.page.evaluate(async () => {
        window.projectiles = { ...await import('/entities/templates/Projectiles.ts'), ...await import('/entities/templates/Missiles.ts') }
        room().objectivesLayer = undefined
        window.bulwark = room().enemies.find(e => e.hullValue.max === 450)
        room().enemies.slice().filter(e => e !== bulwark).forEach(e => e.kill())
        bulwark._ai.compute = () => ({ desiredAngle: bulwark.angle, desiredVelocity: { x: 0, y: 0 }, equipmentTriggers: [], route: [] })
        place(bulwark, 1000, 500)
        bulwark.setAngle(0)
        place(room().players[0], 700, 200)
        // Lets a projectile of the given team fly at the target. By default it starts 100 px away and flies straight at it.
        window.shoot = (name, target, flight, { by = 'players', from } = {}) => {
            const r = room(), radians = flight * Math.PI / 180, isPlayer = by === 'players'
            const [x, y] = from ?? [target.x - Math.cos(radians) * 100, target.y - Math.sin(radians) * 100]
            return projectiles[name].instantiate(r, x, y, isPlayer ? r.players[0].team : bulwark.team, flight,
                isPlayer ? r.colliders.addPlayerProjectileFunc : r.colliders.addEnemyProjectileFunc, 'somebody',
                isPlayer ? r.playerProviderCollection : r.enemyProviderCollection, r.time.now)
        }
        // Counts the bursts of hits in the rear.
        window.bursts = () => room().children.list.filter(c => c.type === 'ParticleEmitter').length
        window.bar = target => ({ color: target._rearBar.fillColor, alpha: target._rearBar.alpha })
    })
}

/** Hull that a tank loses from one projectile. `target` is the name of a variable in the page. */
async function hullLost(game, projectile, flight, options = {}) {
    await game.page.evaluate(([projectile, flight, options]) => {
        toughen(bulwark)
        shoot(projectile, bulwark, flight, options)
    }, [projectile, flight, options])
    await game.run(options.time ?? 700)
    return game.page.evaluate(() => 1e6 - bulwark.hull)
}

test('every kind of projectile does double damage in the rear', rule, async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    const front = {}
    for(const projectile of ['LightLaser', 'LightLaserShotgun', 'Bullet', 'MediumBullet', 'FusionGun', 'SmallMissile', 'SmallDummyMissile']) {
        front[projectile] = await hullLost(game, projectile, 180)
        expect(front[projectile], projectile).toBeGreaterThan(0)
        expect(await hullLost(game, projectile, 90), `${projectile} from the side`).toBeCloseTo(front[projectile], 5)
        expect(await hullLost(game, projectile, 0), `${projectile} from behind`).toBeCloseTo(front[projectile] * 2, 5)
    }
    // The image of the fusion shot spins, only its flight counts: here it has turned by more than 30 degrees.
    expect(await hullLost(game, 'FusionGun', 40, { from: [847, 371], time: 2000 }), 'spinning image').toBeCloseTo(front.FusionGun * 2, 5)
    // Fired towards the side, the missile curves into the rear.
    await game.page.evaluate(() => place(bulwark, 1100, 650))
    expect(await hullLost(game, 'SmallMissile', 55, { from: [400, 300], time: 3000 }), 'curved flight').toBeCloseTo(front.SmallMissile * 2, 5)
})

test('the direction of the hull decides which side is hit', rule, async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    await game.page.evaluate(() => bulwark.setAngle(170))
    // Every angle is checked in tests/damage.check.js.
    const [rear, side, front] = [await hullLost(game, 'LightLaser', 200), await hullLost(game, 'LightLaser', 260), await hullLost(game, 'LightLaser', -10)]
    expect(front).toBeGreaterThan(0)
    expect(side).toBeCloseTo(front, 5)
    expect(rear).toBeCloseTo(front * 2, 5)
})

test('players are weak in the rear as well, the shield and the turret do not matter', rule, async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    const lost = async (flight, shield) => {
        await game.page.evaluate(([flight, shield]) => {
            const [player] = room().players
            player.shieldValue.max = 100
            player.shields = shield
            player.hull = 100
            player.setAngle(0)
            shoot('LightLaser', player, flight, { by: 'enemies' })
        }, [flight, shield])
        await game.run(700)
        return game.page.evaluate(() => { const [p] = room().players; return { hull: p.hull, shield: p.shields } })
    }
    // The turret looks back.
    await game.aim(300, 200)
    await game.run(2000)
    const front = await lost(180, 5), side = await lost(90, 5), rear = await lost(0, 5)
    expect(front.hull).toBeCloseTo(89.44, 2)
    expect(side.hull).toBeCloseTo(89.44, 2)
    expect(rear.hull).toBeCloseTo(78.88, 2)
    for(const flight of [0, 90, 180])
        expect(await lost(flight, 100), `absorbed at ${flight}`).toEqual({ hull: 100, shield: 75 })
})

/** Fires bullets of a teammate or, at the Bulwark, of a player. Returns how many destroy the tank, and what the first one takes from the hull. */
async function bulletsToDestroy(game, target, flight) {
    await game.page.evaluate(target => {
        window.target = target === 'bulwark' ? bulwark : teammate
        Object.assign(window.target, { hull: window.target.hullValue.max, structure: window.target.structureValue.max, kill: () => { window.destroyed = true } })
        window.destroyed = false
    }, target)
    let bullets = 0, first
    while(!await game.page.evaluate(() => destroyed) && bullets < 50) {
        await game.page.evaluate(flight => { shoot('Bullet', target, flight) }, flight)
        await game.run(250)
        bullets++
        first ??= await game.page.evaluate(() => target.hullValue.max - target.hull)
    }
    return { bullets, first }
}

/** Lets an enemy face right and puts the player above it. Returns how many seconds it takes to turn there, and the distance after 4 s. */
async function quarterTurn(game, enemy, distance) {
    await game.page.evaluate(([name, distance]) => {
        const enemy = window[name], [player] = room().players
        enemy.hull = enemy.hullValue.max
        enemy.setAngle(0)
        toughen(player)
        place(player, enemy.x, enemy.y - distance)
        const start = room().time.now
        window.turned = undefined
        room().events.on('postupdate', () => { if(turned === undefined && enemy.angle < -89.99) turned = (room().time.now - start) / 1000 })
    }, [enemy, distance])
    await game.run(4000)
    return game.page.evaluate(name => ({ turned, distance: Math.hypot(window[name].x - room().players[0].x, window[name].y - room().players[0].y) }), enemy)
}

test('hits by teammates count in the rear and destroy a tank', rule, async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    await game.page.evaluate(() => { window.teammate = addTeammate('Broadsword', 1300, 300, 0) })
    const front = await bulletsToDestroy(game, 'teammate', 180), rear = await bulletsToDestroy(game, 'teammate', 0)
    expect([front.bullets, rear.bullets]).toEqual([27, 14])
    expect(front.first).toBeCloseTo(15 * 0.33 * 1.25, 5)
    expect(rear.first).toBeCloseTo(front.first * 2, 5)
})

test('only a hit that hurts the rear flashes the bar and shows a burst', async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    await game.run(500)
    const orange = await game.page.evaluate(() => bar(bulwark))
    // Follows one shot in small steps: was there a flash, for how long, and how many bursts?
    const watch = async (target, flight, by) => {
        await game.page.evaluate(([target, flight, by]) => {
            window.watched = target === 'bulwark' ? bulwark : room().players[0]
            window.seen = { flash: 0, bursts: 0 }
            shoot('LightLaser', watched, flight, { by })
        }, [target, flight, by])
        for(let i = 0; i < 40; i++) {
            await game.run(20)
            await game.page.evaluate(() => {
                const { color, alpha } = bar(watched)
                if(color === 0xffffff && alpha === 1) seen.flash += 20
                seen.bursts = Math.max(seen.bursts, bursts())
            })
        }
        expect(await game.page.evaluate(() => bar(watched)), 'the flash ends').toEqual(orange)
        return game.page.evaluate(() => seen)
    }
    for(const [target, by] of [['bulwark', 'players'], ['player', 'enemies']]) {
        await game.page.evaluate(() => { room().players[0].setAngle(0); toughen(room().players[0]) })
        const rear = await watch(target, 0, by)
        expect(Math.abs(rear.flash - 200), `${target}: flash of ${rear.flash} ms`).toBeLessThanOrEqual(40)
        expect(rear.bursts, target).toBe(1)
        for(const flight of [90, 180])
            expect(await watch(target, flight, by), `${target}, hit at ${flight}`).toEqual({ flash: 0, bursts: 0 })
        await game.page.evaluate(target => {
            const tank = target === 'bulwark' ? bulwark : room().players[0]
            tank.shieldValue.max = 200
            tank.shields = 200
        }, target)
        expect(await watch(target, 0, by), `${target}, absorbed by the shield`).toEqual({ flash: 0, bursts: 0 })
    }

    // Bar and burst stay hidden on an enemy that the player cannot see.
    await game.page.evaluate(() => { bulwark.shieldValue.max = 0; bulwark.shields = 0; place(room().players[0], 200, 850); place(bulwark, 1000, 850) })
    await game.run(800)
    expect(await game.page.evaluate(() => [bulwark.visible, bulwark._rearBar.parentContainer === bulwark])).toEqual([false, true])
    const { flash, bursts } = await watch('bulwark', 0, 'players')
    expect(flash).toBeGreaterThan(0)
    expect(bursts).toBe(0)
})

test('the flash ends after a room change, and the last hit still shows its burst', async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    await game.page.evaluate(() => {
        const [player] = room().players
        player.setAngle(0)
        shoot('LightLaser', player, 0, { by: 'enemies' })
    })
    for(let i = 0; i < 30 && await game.page.evaluate(() => bar(room().players[0]).color) !== 0xffffff; i++) await game.run(20)
    expect(await game.page.evaluate(() => bar(room().players[0]).color)).toBe(0xffffff)
    // A timer of the scene only starts to count with the next frame. Leaving the room earlier would not remove it.
    await game.run(100)
    expect(await game.page.evaluate(() => bar(room().players[0]).color), 'still flashing').toBe(0xffffff)
    await game.switchRoom('Campaign_01_Room_002')
    await game.switchRoom(firstRoom)
    expect(await game.page.evaluate(() => bar(room().players[0]).color)).not.toBe(0xffffff)

    const destroyed = await game.page.evaluate(() => {
        place(room().players[0], 700, 200)
        bulwark.hull = 0
        bulwark.structure = 30
        shoot('LightLaser', bulwark, 0)
        const add = room().add, particles = add.particles
        window.tints = []
        add.particles = function(x, y, texture, config, ...rest) { window.tints.push(config.tint); return particles.call(this, x, y, texture, config, ...rest) }
        return bulwark.active
    })
    expect(destroyed).toBe(true)
    await game.run(1500)
    expect(await game.page.evaluate(() => [bulwark.active, room().enemies.length])).toEqual([false, 0])
    // The explosion of the enemy has no tint.
    expect(await game.page.evaluate(() => window.tints.filter(tint => tint !== undefined).length)).toBe(1)
})

test('the Bulwark is sturdy, turns slowly and does not back off', rule, async ({ game }) => {
    await game.start('Broadsword')
    expect(await game.page.evaluate(() => {
        const e = room().enemies.find(e => e.hullValue.max === 450)
        return { x: e.x, y: e.y, angle: Math.abs(e.angle), shield: e.shields, structure: e.structure, ring: e.shieldSprite.alpha }
    })).toEqual({ x: 1184, y: 512, angle: 180, shield: 0, structure: 100, ring: 0 })
    await setUp(game)
    const front = await bulletsToDestroy(game, 'bulwark', 180), rear = await bulletsToDestroy(game, 'bulwark', 0)
    expect([front.bullets, rear.bullets]).toEqual([31, 16])

    // 90 degrees in 3 s towards a player who is too close for a light fighter.
    await game.page.evaluate(() => { delete bulwark._ai.compute })
    const { turned, distance } = await quarterTurn(game, 'bulwark', 150)
    expect(Math.abs(turned - 3), `turned in ${turned} s`).toBeLessThan(0.05)
    expect(distance).toBeCloseTo(150, 5)
})

test('the light fighter turns 90 degrees in 0.75 s', rule, async ({ game }) => {
    await game.start('Broadsword')
    await game.page.evaluate(() => {
        room().objectivesLayer = undefined
        window.fighter = room().enemies.find(e => e.hullValue.max === 20)
        room().enemies.slice().filter(e => e !== fighter).forEach(e => e.kill())
        place(fighter, 1000, 500)
    })
    // It keeps 300 to 400 px away, so it stays where it is.
    const { turned } = await quarterTurn(game, 'fighter', 350)
    expect(Math.abs(turned - 0.75), `turned in ${turned} s`).toBeLessThan(0.05)
})
