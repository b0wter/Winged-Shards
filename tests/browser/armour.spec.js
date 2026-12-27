const { test, expect, firstRoom, rule } = require('./game')

/** Leaves an idle Bulwark in the open, and adds helpers for shooting at any tank from any direction. */
async function setUp(game) {
    await game.page.evaluate(async () => {
        window.projectiles = { ...await import('/entities/templates/Projectiles.ts'), ...await import('/entities/templates/Missiles.ts') }
        closeExits()
        window.bulwark = room().enemies.find(e => e.hull.front.max === 450)
        room().enemies.slice().filter(e => e !== bulwark).forEach(e => e.kill())
        bulwark._ai.compute = () => ({ desiredAngle: bulwark.angle, desiredVelocity: { x: 0, y: 0 }, equipmentTriggers: [], route: [] })
        place(bulwark, 1000, 500)
        bulwark.setAngle(0)
        place(room().players[0], 700, 200)
        // Lets a projectile of the given team fly at the target. By default it starts 100 px away and flies straight at it.
        window.shoot = (name, target, flight, { by = 'players', from } = {}) => {
            const r = room(), radians = flight * Math.PI / 180, isPlayer = by === 'players'
            const [x, y] = from ?? [target.x - Math.cos(radians) * 100, target.y - Math.sin(radians) * 100]
            return projectiles[name].instantiate(r, {
                position: { x, y }, direction: flight, owner: { team: isPlayer ? r.players[0].team : bulwark.team, name: 'somebody' },
                providers: isPlayer ? r.playerProviderCollection : r.enemyProviderCollection,
                colliderFunc: isPlayer ? r.colliders.addPlayerProjectileFunc : r.colliders.addEnemyProjectileFunc,
                salvo: []
            })
        }
        // Counts the bursts of hits on the structure.
        window.bursts = () => room().children.list.filter(c => c.type === 'ParticleEmitter' && c.texture.key === 'particle_red_mini').length
        window.bar = target => ({ color: target._rearBar.fillColor, alpha: target._rearBar.alpha })
    })
}

/** What each side of the Bulwark loses from one projectile. */
async function sidesLost(game, projectile, flight, options = {}) {
    await game.page.evaluate(([projectile, flight, options]) => {
        toughen(bulwark)
        shoot(projectile, bulwark, flight, options)
    }, [projectile, flight, options])
    await game.run(options.time ?? 700)
    return game.page.evaluate(() => sidesLost(bulwark))
}

/** Expects that a hit has only taken points from the given side. */
function expectOnly(lost, side, points, what) {
    for(const name of ['front', 'left', 'right', 'rear'])
        expect(lost[name], `${what ?? 'a hit'}: ${name}`).toBeCloseTo(name === side ? points : 0, 5)
}

test('straight hits of every kind of projectile do the same damage on every side, and only there', rule, async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    const front = {}
    for(const projectile of ['LightLaser', 'LightLaserShotgun', 'Bullet', 'MediumBullet', 'FusionGun', 'SmallMissile', 'SmallDummyMissile']) {
        const lost = await sidesLost(game, projectile, 180)
        front[projectile] = lost.front
        expect(lost.front, projectile).toBeGreaterThan(0)
        // The hull faces right, so left is at the top of the screen.
        for(const [side, flight] of [['front', 180], ['left', 90], ['right', -90], ['rear', 0]])
            expectOnly(side === 'front' ? lost : await sidesLost(game, projectile, flight), side, front[projectile], `${projectile} at ${flight}`)
    }
    // The image of the fusion shot spins, only its flight counts: here it has turned by more than 30 degrees.
    expectOnly(await sidesLost(game, 'FusionGun', 40, { from: [847, 371], time: 2000 }), 'rear', front.FusionGun * Math.cos(40 * Math.PI / 180), 'spinning image')
    expect(await game.page.evaluate(() => Math.abs(room().colliders.allProjectiles.at(-1).angle - 40)), 'spinning image').toBeGreaterThan(30)
    // Fired towards the side, the missile curves into the rear. Its last step decides the angle, not the direction it was fired in.
    await game.page.evaluate(() => {
        place(bulwark, 1100, 650)
        const { takeDamage } = Object.getPrototypeOf(bulwark)
        bulwark.takeDamage = function(...args) {
            // The fusion shot from before can still be on its way.
            const { prev, position } = room().colliders.allProjectiles.at(-1).body
            window.way = Math.atan2(position.y - prev.y, position.x - prev.x)
            return takeDamage.apply(this, args)
        }
    })
    const lost = await sidesLost(game, 'SmallMissile', 55, { from: [400, 300], time: 3000 }), way = await game.page.evaluate(() => way)
    expect(Math.abs(way * 180 / Math.PI), 'has turned').toBeLessThan(45)
    expect(Math.abs(way * 180 / Math.PI), 'comes at an angle').toBeGreaterThan(5)
    expectOnly(lost, 'rear', front.SmallMissile * Math.cos(way), 'curved flight')
})

test('the direction of the hull decides which side is hit', rule, async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    await game.page.evaluate(() => bulwark.setAngle(170))
    // Every angle is checked in tests/shots.check.js.
    for(const [side, flight, factor] of [['rear', 200, Math.cos(Math.PI / 6)], ['left', 260, 1], ['right', 80, 1], ['front', -10, 1]])
        expectOnly(await sidesLost(game, 'LightLaser', flight), side, 13.2 * factor, `at ${flight}`)
})

test('the edge that a shot enters decides the side, and flat hits do less damage', rule, async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    // The hull faces right. The shots do not fly at its centre, but at a point on an edge of the hit area.
    const lost = async (flight, ahead, beside, { projectile = 'LightLaser', by = 'enemies', shield = 0 } = {}) => {
        await game.page.evaluate(([flight, ahead, beside, projectile, by, shield]) => {
            const [player] = room().players, radians = flight * Math.PI / 180
            setHull(player)
            player.shieldValue.max = shield
            player.shields = shield
            player.setAngle(0)
            const from = [player.x + ahead - Math.cos(radians) * 100, player.y + beside - Math.sin(radians) * 100]
            shoot(projectile, player, flight, { by, from })
        }, [flight, ahead, beside, projectile, by, shield])
        await game.run(700)
        return game.page.evaluate(() => sidesLost(room().players[0]))
    }
    expectOnly(await lost(90, 0, -21.5), 'left', 13.2, 'straight into the left')
    expectOnly(await lost(30, 0, -21.5), 'left', 6.6, 'from behind at 30 degrees to the edge on the left')
    expectOnly(await lost(-30, 0, 21.5), 'right', 6.6, 'the same on the right')
    expectOnly(await lost(60, -23.5, 10), 'rear', 6.6, 'from the side, through the rear edge')
    const bullet = 15 * 0.33 * 1.25
    expectOnly(await lost(90, 0, -21.5, { projectile: 'Bullet', by: 'players' }), 'left', bullet, 'a teammate, straight')
    expectOnly(await lost(30, 0, -21.5, { projectile: 'Bullet', by: 'players' }), 'left', bullet / 2, 'a teammate, at 30 degrees')
    // The shield takes less too.
    for(const [flight, points] of [[90, 75], [30, 87.5]]) {
        await lost(flight, 0, -21.5, { shield: 100 })
        expect(await game.page.evaluate(() => room().players[0].shields), `shield, at ${flight}`).toBeCloseTo(points, 5)
    }
})

test('the shield protects all sides of a player alike, the turret does not matter', rule, async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    const lost = async (flight, shield) => {
        await game.page.evaluate(([flight, shield]) => {
            const [player] = room().players
            player.shieldValue.max = 100
            player.shields = shield
            setHull(player)
            player.setAngle(0)
            shoot('LightLaser', player, flight, { by: 'enemies' })
        }, [flight, shield])
        await game.run(700)
        return game.page.evaluate(() => { const [p] = room().players; return { hull: sidesLost(p), shield: p.shields, structure: p.structure } })
    }
    // The turret looks back.
    await game.aim(300, 200)
    await game.run(2000)
    for(const [side, flight] of [['front', 180], ['left', 90], ['right', -90], ['rear', 0]]) {
        expectOnly((await lost(flight, 5)).hull, side, 10.56, `5 shield, at ${flight}`)
        expect(await lost(flight, 100), `absorbed at ${flight}`).toEqual({ hull: { front: 0, left: 0, right: 0, rear: 0 }, shield: 75, structure: 50 })
    }
})

/** Fires bullets of a teammate or, at the Bulwark, of a player. Returns how many destroy the tank, and what the first one takes from the hull. */
async function bulletsToDestroy(game, target, flight) {
    await game.page.evaluate(target => {
        window.target = target === 'bulwark' ? bulwark : teammate
        setHull(window.target)
        Object.assign(window.target, { structure: window.target.structureValue.max, kill: () => { window.destroyed = true } })
        window.destroyed = false
    }, target)
    let bullets = 0, first
    while(!await game.page.evaluate(() => destroyed) && bullets < 50) {
        await game.page.evaluate(flight => { shoot('Bullet', target, flight) }, flight)
        await game.run(250)
        bullets++
        first ??= await game.page.evaluate(() => hullLost(target))
    }
    return { bullets, first }
}

/** Lets an enemy face right and puts the player above it. Returns how many seconds it takes to turn there, and the distance after 4 s. */
async function quarterTurn(game, enemy, distance) {
    await game.page.evaluate(([name, distance]) => {
        const enemy = window[name], [player] = room().players
        setHull(enemy)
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

test('bullets of a teammate destroy a tank, soonest from behind', rule, async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    await game.page.evaluate(() => { window.teammate = addTeammate('Broadsword', 1300, 300, 0) })
    for(const [flight, expected] of [[180, 27], [90, 23], [0, 14]]) {
        const { bullets, first } = await bulletsToDestroy(game, 'teammate', flight)
        expect(bullets, `at ${flight}`).toBe(expected)
        expect(first).toBeCloseTo(15 * 0.33 * 1.25, 5)
    }
})

test('a hit that hurts the rear flashes the bar, and one that hurts the structure shows a burst', async ({ game }) => {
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
        const prepare = (hull, shield = 0) => game.page.evaluate(([target, hull, shield]) => {
            const tank = target === 'bulwark' ? bulwark : room().players[0]
            tank.setAngle(0)
            toughen(tank)
            if(hull !== undefined) setHull(tank, hull)
            tank.structureValue.max = 1e6
            tank.structure = 1e6
            tank.shieldValue.max = shield
            tank.shields = shield
        }, [target, hull, shield])
        // The laser does 13.2 hull damage. With 5 points left, one hit takes hull and structure.
        for(const [hull, bursts] of [[undefined, 0], [5, 1], [0, 1]])
            for(const flight of [0, 90, 180, -90]) {
                await prepare(hull)
                const seen = await watch(target, flight, by), what = `${target}, ${hull ?? 'all'} hull points, hit at ${flight}`
                expect(seen.bursts, what).toBe(bursts)
                if(flight === 0) expect(Math.abs(seen.flash - 200), `${what}: flash of ${seen.flash} ms`).toBeLessThanOrEqual(40)
                else expect(seen.flash, what).toBe(0)
            }
        await prepare(0, 200)
        expect(await watch(target, 0, by), `${target}, absorbed by the shield`).toEqual({ flash: 0, bursts: 0 })
    }

    // Bar and burst stay hidden on an enemy that the player cannot see.
    await game.page.evaluate(() => { bulwark.shieldValue.max = 0; bulwark.shields = 0; setHull(bulwark, 0); place(room().players[0], 200, 850); place(bulwark, 1000, 850) })
    await game.run(800)
    expect(await game.page.evaluate(() => [bulwark.visible, bulwark._rearBar.parentContainer === bulwark])).toEqual([false, true])
    const { flash, bursts } = await watch('bulwark', 0, 'players')
    expect(flash).toBeGreaterThan(0)
    expect(bursts).toBe(0)
})

test('a flat hit throws a spark along the edge, one on the structure only a burst', async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    await game.page.evaluate(() => { window.teammate = addTeammate('Broadsword', 1300, 300, 0) })
    // Flies through the middle of the left edge, or at another point of the hull. Follows its particles in small steps.
    const hit = async (target, flight, { by = 'enemies', name = 'LightLaser', hull, shield = 0, ahead = 0, beside = target === 'bulwark' ? -19.5 : -21.5 } = {}) => {
        await game.page.evaluate(([target, flight, by, name, hull, shield, ahead, beside]) => {
            const tank = window.target = { bulwark, teammate, player: room().players[0] }[target], radians = flight * Math.PI / 180
            tank.setAngle(0)
            toughen(tank)
            if(hull !== undefined) setHull(tank, hull)
            tank.structureValue.max = 1e6
            tank.structure = 1e6
            tank.shieldValue.max = shield
            tank.shields = shield
            window.seen = { particles: 0, directions: [], ms: 0, bursts: 0 }
            shoot(name, tank, flight, { by, from: [tank.x + ahead - Math.cos(radians) * 100, tank.y + beside - Math.sin(radians) * 100] })
        }, [target, flight, by, name, hull, shield, ahead, beside])
        for(let i = 0; i < 50; i++) {
            await game.run(20)
            await game.page.evaluate(() => {
                const sparks = room().children.list.filter(c => c.type === 'ParticleEmitter' && c.texture.key === '__WHITE').flatMap(c => c.alive)
                if(sparks.length > 0) seen.ms += 20
                seen.particles = Math.max(seen.particles, sparks.length)
                seen.directions.push(...sparks.map(p => Math.atan2(p.velocityY, p.velocityX) * 180 / Math.PI))
                seen.bursts = Math.max(seen.bursts, bursts())
            })
        }
        return game.page.evaluate(() => ({ ...seen, lost: hullLost(target) }))
    }
    const nothing = { particles: 0, directions: [], ms: 0, bursts: 0 }
    const expectSpark = ({ particles, directions, ms, bursts }, along, what) => {
        expect([particles, bursts], what).toEqual([4, 0])
        expect(ms, what).toBeLessThanOrEqual(250)
        for(const direction of directions)
            expect(Math.abs((direction - along + 540) % 360 - 180), `${what}: flies at ${direction}`).toBeLessThanOrEqual(20)
    }
    for(const [target, by] of [['player', 'enemies'], ['teammate', 'enemies'], ['bulwark', 'players']])
        for(const shield of [0, 200]) {
            const what = `${target}, ${shield} shield`
            expectSpark(await hit(target, 25, { by, shield }), 0, `${what}, from behind`)
            expectSpark(await hit(target, 155, { by, shield }), 180, `${what}, from the front`)
            expect(await hit(target, 35, { by, shield }), what).toMatchObject(nothing)
        }
    // Along the front edge, for a hull at 0 degrees that is up or down.
    expectSpark(await hit('player', 115, { ahead: 23.5, beside: 0 }), 90, 'front')
    expect(await hit('player', 25, { hull: 0 }), 'broken side').toMatchObject({ ...nothing, bursts: 1 })
    const mate = await hit('teammate', 90, { by: 'players', name: 'Bullet' })
    expect(mate, 'bullet of a teammate').toMatchObject(nothing)
    expect(mate.lost).toBeGreaterThan(0)

    // Neither on an enemy that the player cannot see.
    await game.page.evaluate(() => { place(room().players[0], 200, 850); place(teammate, 200, 700); place(bulwark, 1000, 850) })
    await game.run(800)
    expect(await game.page.evaluate(() => bulwark.visible)).toBe(false)
    const hidden = await hit('bulwark', 25, { by: 'players' })
    expect(hidden, 'out of sight').toMatchObject(nothing)
    expect(hidden.lost).toBeGreaterThan(0)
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
        setHull(bulwark, 0)
        bulwark.structure = 20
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
        const e = room().enemies.find(e => e.hull.front.max === 450)
        return { x: e.x, y: e.y, angle: Math.abs(e.angle), shield: e.shields, structure: e.structure, glow: e._shieldGlow.alpha }
    })).toEqual({ x: 1184, y: 512, angle: 180, shield: 0, structure: 100, glow: 0 })
    await setUp(game)
    for(const [flight, expected] of [[180, 31], [-90, 23], [0, 16]])
        expect((await bulletsToDestroy(game, 'bulwark', flight)).bullets, `at ${flight}`).toBe(expected)

    // 90 degrees in 3 s towards a player who is too close for a light fighter.
    await game.page.evaluate(() => { delete bulwark._ai.compute })
    const { turned, distance } = await quarterTurn(game, 'bulwark', 150)
    expect(Math.abs(turned - 3), `turned in ${turned} s`).toBeLessThan(0.05)
    expect(distance).toBeCloseTo(150, 5)
})

test('the light fighter turns 90 degrees in 0.75 s', rule, async ({ game }) => {
    await game.start('Broadsword')
    await game.page.evaluate(() => {
        closeExits()
        window.fighter = room().enemies.find(e => e.hull.front.max === 20)
        room().enemies.slice().filter(e => e !== fighter).forEach(e => e.kill())
        place(fighter, 1000, 500)
    })
    // It keeps 300 to 400 px away, so it stays where it is.
    const { turned } = await quarterTurn(game, 'fighter', 350)
    expect(Math.abs(turned - 0.75), `turned in ${turned} s`).toBeLessThan(0.05)
})

for(const query of ['', '?renderer=canvas'])
    test(`the glow of the shield is a narrow outline behind the tank${query}`, async ({ game }) => {
        await game.start('Wasp', query)
        const { layers, name, rows } = await game.page.evaluate(() => {
            const [player] = room().players, { _shieldGlow: glow, mainSprite, _rearBar, _turretSprite } = player
            const alphaOf = (key, x, y) => window.game.textures.getPixelAlpha(x, y, key)
            // From the middle of the picture upwards: where it ends, and how strong the glow is from there on.
            const rows = [...new Set([player, ...room().enemies].map(e => e.mainSprite.texture.key))].map(key => {
                const { width, height } = window.game.textures.get(key).getSourceImage(), x = Math.floor(width / 2)
                let top = 0
                while(alphaOf(key, x, top) === 0) top++
                const source = window.game.textures.get(`${key}_glow`).getSourceImage()
                return { key, size: [source.width - width, source.height - height], next: alphaOf(`${key}_glow`, x + 5, top + 4), edge: alphaOf(`${key}_glow`, 0, 0) }
            })
            return { layers: [glow, mainSprite, _rearBar, _turretSprite].map(l => player.list.indexOf(l)), name: glow.texture.key, rows }
        })
        expect(name).toBe('hover_tank_01_glow')
        expect(layers).toEqual([...layers].sort((a, b) => a - b))
        expect(layers[0]).toBe(0)
        expect(rows).toHaveLength(3)
        for(const { key, size, next, edge } of rows) {
            expect(size, key).toEqual([10, 10])
            expect(next, `${key} at the outline`).toBeGreaterThan(150)
            expect(edge, `${key} at the corner`).toBeLessThan(10)
        }
    })

test('the glow follows the shield, also into the next room, and is gone without one', rule, async ({ game }) => {
    await game.start('Wasp')
    await setUp(game)
    const glow = () => game.page.evaluate(() => { const [p] = room().players; return { alpha: p._shieldGlow.alpha, share: p.shields / p.shieldValue.max } })
    expect((await glow()).alpha).toBe(1)
    await game.page.evaluate(() => { const [p] = room().players; p.shields = p.shieldValue.max / 2 })
    expect((await glow()).alpha).toBe(0.5)
    await game.run(1000)
    const recharged = await glow()
    expect(recharged.alpha).toBeGreaterThan(0.5)
    expect(recharged.alpha).toBeCloseTo(recharged.share, 5)

    // The shield is lost in the second room. In the first one the tank is another object with the same shield.
    await game.switchRoom('Campaign_01_Room_002')
    const next = await glow()
    expect(next.alpha).toBeGreaterThanOrEqual(recharged.alpha)
    expect(next.alpha).toBeCloseTo(next.share, 5)
    await game.page.evaluate(() => { room().players[0].shields = 0 })
    expect((await glow()).alpha).toBe(0)
    await game.page.evaluate(() => { room().players[0].tank.update = () => ({ shield: 0, structure: 0, heat: 0 }) })
    await game.switchRoom(firstRoom)
    expect((await glow()).alpha).toBe(0)
})

test('an enemy loses its glow with its shield, and a destroyed tank does not come back with one', rule, async ({ game }) => {
    await game.startTeam('Claymore', 'Wasp')
    const result = await game.page.evaluate(() => {
        closeExits()
        const enemy = room().enemies.find(e => e.shieldValue.max > 0), [claymore, wasp] = room().players
        const alphas = [claymore._shieldGlow.alpha, enemy._shieldGlow.alpha]
        const hit = shield => { enemy.shields = shield; alphas.push(enemy._shieldGlow.alpha) }
        hit(10)
        hit(0)
        const glows = [enemy, wasp].map(e => e._shieldGlow)
        const shield = wasp.shieldValue
        enemy.kill()
        wasp.kill()
        // The shield belongs to the run and outlives the tank.
        shield.current = 50
        return { alphas, left: glows.filter(g => g.scene).length }
    })
    expect(result).toEqual({ alphas: [0, 1, 0.25, 0], left: 0 })
    await game.run(500)
})

/** The strokes of all tanks in the room, by side: colour, or undefined for a broken side. The first tank is the player. */
const strokes = game => game.page.evaluate(() => [...room().players, ...room().enemies].map(tank => Object.fromEntries(
    tank.list.filter(c => c.name.endsWith(' stroke')).map(c => [c.name.split(' ')[0], c.visible ? c.fillColor.toString(16) : undefined])
)))

test('strokes for testing show the sides of every tank, but only with ?debug', rule, async ({ game }) => {
    const [good, worn, weak] = ['3fae2a', 'e0b020', 'd83a2e'], full = { front: good, left: good, right: good, rear: good }
    const pacify = () => game.page.evaluate(() => { closeExits(); room().enemies.forEach(e => { e._ai.compute = () => ({ desiredAngle: e.angle, desiredVelocity: { x: 0, y: 0 }, equipmentTriggers: [], route: [] }) }) })
    await game.start('Broadsword', '?debug')
    await pacify()
    const atStart = await strokes(game)
    expect(atStart.length).toBeGreaterThan(2)
    atStart.forEach(tank => expect(tank).toEqual(full))
    // They lie on the edges of the hit area, front to the right.
    expect(await game.page.evaluate(() => {
        const [player] = room().players, { length, width } = player.hitArea
        return player.list.filter(c => c.name.endsWith(' stroke')).map(c => [c.name, c.x / length, c.y / width])
    })).toEqual([['front stroke', 0.5, 0], ['rear stroke', -0.5, 0], ['left stroke', 0, -0.5], ['right stroke', 0, 0.5]])

    await game.page.evaluate(() => {
        setHull(room().players[0], { front: 100, left: 37, right: 10, rear: 0 })
        room().enemies[0].hull.front.current = 0
    })
    const player = { front: good, left: worn, right: weak, rear: undefined }, enemy = { ...full, front: undefined }
    expect((await strokes(game)).slice(0, 2)).toEqual([player, enemy])
    await game.switchRoom('Campaign_01_Room_002')
    await pacify()
    expect((await strokes(game))[0], 'in the next room').toEqual(player)
    await game.page.evaluate(() => setHull(room().players[0], { front: 0, left: 37, right: 10, rear: 0 }))
    await game.switchRoom(firstRoom)
    expect((await strokes(game)).slice(0, 2), 'on return').toEqual([{ ...player, front: undefined }, enemy])
})

test('without ?debug there are no strokes', rule, async ({ game }) => {
    await game.start('Broadsword')
    const tanks = await strokes(game)
    expect(tanks.length).toBeGreaterThan(2)
    tanks.forEach(tank => expect(tank).toEqual({}))
})
