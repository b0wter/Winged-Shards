const { test, expect, rule } = require('./game')

test('shots hit at any distance and direction, straight ones with full damage', rule, async ({ game }) => {
    await game.start('Wasp')
    await game.page.evaluate(() => {
        const enemy = keepOneEnemy(), takeDamage = enemy.takeDamage
        window.hits = []
        enemy.takeDamage = function(damage, ...rest) { hits.push(damage.energy); return takeDamage.call(this, damage, ...rest) }
        window.counter = countShots(room().colliders.playerProjectiles)
    })
    for(const [distance, angle] of [[20, 0], [45, 0], [45, 30], [90, 90], [250, 0], [250, -35]]) {
        const [x, y] = [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)]
        await game.page.evaluate(([x, y, angle]) => {
            const player = room().players[0]
            player.heat = 0
            player.setAngle(angle)
            place(player, 900, 500)
            place(room().enemies[0], 900 + x, 500 + y)
            // Seen straight from behind, because flat hits do less.
            room().enemies[0].setAngle(angle)
            hits.length = counter.shots = 0
        }, [x * distance, y * distance, angle])
        await game.aim(900 + x * 400, 500 + y * 400)
        await game.run(50)
        await game.fire(1200)
        const { shots, damage } = await game.page.evaluate(() => ({ shots: counter.shots, damage: hits }))
        expect(shots).toBeGreaterThan(2)
        expect(damage.length, `${distance} px at ${angle} degrees`).toBe(shots)
        damage.forEach(d => expect(d, `${distance} px at ${angle} degrees`).toBeCloseTo(20, 3))
    }
})

test('friendly fire does a third of the damage and stops the shot', rule, async ({ game }) => {
    await game.start('Wasp')
    const lost = await game.page.evaluate(() => {
        const [player] = room().players
        // Has no shield. Like the enemy, the teammate faces the shooter, so both are hit in the front.
        const mate = addTeammate('Broadsword', 900, 400, 180)
        const enemy = keepOneEnemy()
        player.setAngle(0)
        place(player, 700, 400)
        place(enemy, 1050, 400)
        const hull = { mate: hullOf(mate), enemy: hullOf(enemy) }
        window.lost = () => {
            const result = { mate: hull.mate - hullOf(mate), enemy: hull.enemy - hullOf(enemy), own: player.shieldValue.max - player.shields }
            Object.assign(hull, { mate: hullOf(mate), enemy: hullOf(enemy) })
            return result
        }
        return lost()
    })
    expect(lost).toEqual({ mate: 0, enemy: 0, own: 0 })
    await game.aim(1500, 400)
    await game.run(50)

    await game.fire(50)
    const blocked = await game.page.evaluate(() => lost())
    await game.page.evaluate(() => place(room().players[1], 900, 700))
    await game.fire(50)
    const free = await game.page.evaluate(() => lost())

    expect(blocked).toEqual({ mate: expect.any(Number), enemy: 0, own: 0 })
    expect(free).toEqual({ mate: 0, enemy: expect.any(Number), own: 0 })
    expect(free.enemy).toBeGreaterThan(0)
    expect(blocked.mate / free.enemy).toBeCloseTo(0.33, 5)
})

test('enemies shoot through each other', rule, async ({ game }) => {
    await game.start('Broadsword')
    const { other, player } = await game.page.evaluate(() => {
        const [shooter, other, ...rest] = room().enemies
        rest.forEach(e => e.kill())
        for(const enemy of [shooter, other])
            enemy._ai.compute = () => ({ desiredAngle: 180, desiredVelocity: { x: 0, y: 0 }, equipmentTriggers: [], route: [] })
        place(room().players[0], 700, 400)
        place(other, 900, 400)
        place(shooter, 1050, 400)
        shooter.setAngle(180)
        shooter.fireWeapon(room().time.now, shooter.equipment[0])
        window.other = other
        return { other: other.shields + hullOf(other), player: hullOf(room().players[0]) }
    })
    await game.run(1500)
    expect(await game.page.evaluate(() => other.shields + hullOf(other))).toBe(other)
    expect(await game.page.evaluate(() => hullOf(room().players[0]))).toBeLessThan(player)
})

/** Leaves two idle enemies, and adds helpers for bolts from anywhere and for what the two have lost since the last call. */
const setUpTargets = game => game.page.evaluate(async () => {
    const { LightLaser } = await import('/entities/templates/Projectiles.ts')
    const r = room(), [player] = r.players, [first, second, ...rest] = r.enemies
    rest.forEach(e => e.kill())
    place(player, 300, 850)
    window.targets = [first, second]
    targets.forEach(e => {
        e._ai.compute = () => ({ desiredAngle: 0, desiredVelocity: { x: 0, y: 0 }, equipmentTriggers: [], route: [] })
        e.setAngle(0)
        e.shields = 0
        toughen(e)
    })
    window.shoot = (x, y, angle) => LightLaser.instantiate(r, { position: { x, y }, direction: angle, owner: player, providers: r.playerProviderCollection, colliderFunc: r.colliders.addPlayerProjectileFunc, salvo: [] })
    window.lost = () => targets.map(e => { const lost = hullLost(e); setHull(e); return Math.round(lost) })
})

test('the hit area turns with the hull, and only the thickness of the shot is added', rule, async ({ game }) => {
    await game.start('Wasp')
    await setUpTargets(game)
    // One bolt flies 0.3 px inside of the edge, one 0.3 px outside, along the hull and across it.
    for(const hull of [0, 30, 45, -110])
        for(const flight of [hull, hull + 90])
            for(const inside of [0, 1]) {
                await game.page.evaluate(([hull, flight, inside]) => {
                    const [cos, sin] = [Math.cos(flight * Math.PI / 180), Math.sin(flight * Math.PI / 180)]
                    targets.forEach((target, i) => {
                        place(target, 800 + 400 * i, 400)
                        target.setAngle(hull)
                        target._ai.compute = () => ({ desiredAngle: hull, desiredVelocity: { x: 0, y: 0 }, equipmentTriggers: [], route: [] })
                        const beside = ((flight === hull ? target.hitArea.width : target.hitArea.length) + 9) / 2 + (i === inside ? -0.3 : 0.3)
                        shoot(target.x - 100 * cos - beside * sin, target.y - 100 * sin + beside * cos, flight)
                    })
                }, [hull, flight, inside])
                await game.run(400)
                const lost = await game.page.evaluate(() => { room().colliders.allProjectiles.forEach(s => s.kill()); return window.lost() })
                expect(lost.map(l => l > 0), `hull at ${hull}, bolt at ${flight}`).toEqual([inside === 0, inside === 1])
            }
})

test('a shot hits the first of two tanks that it reaches in the same step', rule, async ({ game }) => {
    await game.start('Wasp')
    await setUpTargets(game)
    for(const order of [[0, 1], [1, 0]]) {
        await game.page.evaluate(([near, far]) => {
            place(targets[near], 1000, 400)
            place(targets[far], 1002, 400)
            for(let i = 0; i < 7; i++) shoot(800 + i, 400, 0)
        }, order)
        await game.run(1000)
        const lost = await game.page.evaluate(() => lost())
        expect([lost[order[0]] > 0, lost[order[1]]]).toEqual([true, 0])
    }
})

test('shots that arrive with the one that destroys a tank fly on', rule, async ({ game }) => {
    await game.start('Wasp')
    await setUpTargets(game)
    await game.page.evaluate(() => {
        const [weak, behind] = targets
        place(weak, 900, 400)
        place(behind, 1050, 400)
        setHull(weak, 1)
        weak.structure = 1
        for(const y of [385, 400, 415]) shoot(800, y, 0)
    })
    await game.run(1500)
    expect(await game.page.evaluate(() => targets[0].active)).toBe(false)
    const both = await game.page.evaluate(() => hullLost(targets[1]))
    await game.page.evaluate(() => { setHull(targets[1]); shoot(950, 400, 0) })
    await game.run(500)
    const single = await game.page.evaluate(() => hullLost(targets[1]))
    expect(both / single).toBeCloseTo(2, 5)
})

test('enemies back off without getting into walls', rule, async ({ game }) => {
    await game.start('Broadsword')
    await game.page.evaluate(() => {
        const enemy = keepOneEnemy(true)
        enemy.fireWeapon = () => {}
        window.framesInWall = 0
        room().events.on('postupdate', () => {
            const isWall = ([x, y]) => (room().collisionLayer.getTileAtWorldXY(enemy.x + x, enemy.y + y, true)?.index ?? 0) !== -1
            if([[31, 0], [-31, 0], [0, 31], [0, -31]].some(isWall)) framesInWall++
        })
    })
    const setUp = (enemy, player) => game.page.evaluate(([enemy, player]) => {
        place(room().enemies[0], ...enemy)
        place(room().players[0], ...player)
    }, [enemy, player])

    for(const [x, y] of [[190, 0], [-190, 0], [0, 190], [0, -190]]) {
        await setUp([1000 + x, 500 + y], [1000, 500])
        await game.run(3500)
        const distance = await game.page.evaluate(() => Math.hypot(room().enemies[0].x - room().players[0].x, room().enemies[0].y - room().players[0].y))
        expect(distance, `enemy at ${x}, ${y}`).toBeGreaterThan(290)
    }
    for(const [enemy, player] of [[[100, 300], [280, 300]], [[1000, 110], [1000, 300]], [[110, 110], [230, 230]]]) {
        await setUp(enemy, player)
        await game.run(2000)
    }
    expect(await game.page.evaluate(() => framesInWall)).toBe(0)
})

test('enemies stop firing once they have lost the player', rule, async ({ game }) => {
    await game.start('Broadsword')
    await game.page.evaluate(() => {
        const enemy = keepOneEnemy(true), [player] = room().players
        toughen(player)
        place(player, 900, 300)
        place(enemy, 1200, 300)
        window.counter = countShots(room().colliders.enemyProjectiles)
    })
    const shotsIn = async ms => {
        await game.page.evaluate(() => counter.shots = 0)
        await game.run(ms)
        return game.page.evaluate(() => counter.shots)
    }
    expect(await shotsIn(1500)).toBeGreaterThan(0)
    await game.page.evaluate(() => place(room().players[0], 200, 850))
    // Time to drive to the last known position.
    await game.run(4500)
    expect(await shotsIn(3000)).toBe(0)
    await game.page.evaluate(() => place(room().players[0], room().enemies[0].x + 330, room().enemies[0].y))
    expect(await shotsIn(1500)).toBeGreaterThan(0)
})

for(const side of ['player', 'enemy'])
    test(`a burst stops when the ${side} that fires it is destroyed`, rule, async ({ game }) => {
        await game.start('Broadsword')
        const burst = await game.page.evaluate(side => {
            const [player] = room().players, enemy = keepOneEnemy()
            const [weapon] = player.tank.allEquipment
            place(player, 700, 400)
            place(enemy, 1050, 700)
            window.counter = countShots(room().colliders[`${side}Projectiles`])
            window.shooter = side === 'player' ? player : enemy
            weapon.lastUsedAt = -1e6
            if(side === 'player')
                fireGroup(player, 0)
            else
                enemy.fireWeapon(room().time.now, weapon)
            return weapon.shotsPerTrigger
        }, side)
        await game.run(150)
        const shots = await game.page.evaluate(() => { shooter.kill(); return counter.shots })
        expect(shots).toBeGreaterThan(0)
        expect(shots).toBeLessThan(burst)
        await game.run(1000)
        expect(await game.page.evaluate(() => counter.shots)).toBe(shots)
    })

test('places out of sight no longer count as visible', rule, async ({ game }) => {
    await game.start('Broadsword')
    const isVisible = async (x, y) => {
        await game.page.evaluate(([x, y]) => place(room().players[0], x, y), [x, y])
        await game.run(700)
        return game.page.evaluate(() => room().visibility.isVisiblePoint({ x: 1200, y: 300 }))
    }
    await game.page.evaluate(() => { keepOneEnemy(); closeExits() })
    expect(await isVisible(900, 300)).toBe(true)
    expect(await isVisible(200, 850)).toBe(false)
})

test('shots fired next to a wall into it do not pass through', rule, async ({ game }) => {
    await game.start('Broadsword')
    await game.page.evaluate(async () => {
        const { LightLaser, HeavyShell, FusionGun } = await import('/entities/templates/Projectiles.ts')
        const r = room(), [player] = r.players, enemy = keepOneEnemy()
        // Vertical 1-tile wall at column 14 (x in [448, 480], y in [544, 928]).
        place(player, 580, 700)
        place(enemy, 446, 700)
        toughen(player)
        window.initialHull = hullOf(player)
        window.shotsPassed = 0
        window.tracked = []
        for(const [template, dist] of [[LightLaser, 2], [LightLaser, 0], [HeavyShell, 2], [FusionGun, 8]]) {
            const shot = template.instantiate(r, {
                position: { x: 448 - dist, y: 700 },
                direction: 0,
                owner: enemy,
                providers: r.enemyProviderCollection,
                colliderFunc: r.colliders.addEnemyProjectileFunc,
                salvo: []
            })
            tracked.push(shot)
        }
        r.physics.world.on('worldstep', () => {
            for(const shot of tracked)
                if(shot.active && shot.body.center.x > 480) shotsPassed++
        })
    })
    await game.run(800)
    expect(await game.page.evaluate(() => shotsPassed)).toBe(0)
    expect(await game.page.evaluate(() => hullOf(room().players[0]))).toBe(await game.page.evaluate(() => initialHull))
})

test('shots leave nothing behind', rule, async ({ game }) => {
    await game.start('Wasp')
    const colliders = () => game.page.evaluate(() => room().physics.world.colliders.getActive().length)
    await game.page.evaluate(() => {
        place(keepOneEnemy(), 1500, 900)
        place(room().players[0], 200, 300)
        window.counter = countShots(room().colliders.playerProjectiles)
    })
    const before = await colliders()
    // Two walls, and to the right more free space than the range of the weapon.
    for(const [x, y] of [[100, 300], [200, 100], [1400, 300]]) {
        await game.page.evaluate(() => counter.shots = room().players[0].heat = 0)
        await game.aim(x, y)
        await game.fire(1500)
        expect(await game.page.evaluate(() => counter.shots)).toBeGreaterThan(5)
        expect(await game.page.evaluate(() => room().colliders.allProjectiles.length), `shots left after firing at ${x}, ${y}`).toBe(0)
    }
    expect(await colliders()).toBe(before)
})

test('a bolt ends at its range, and a missile that circles after twice of it', rule, async ({ game }) => {
    await game.start('Wasp')
    await game.page.evaluate(async () => {
        const { LightLaser } = await import('/entities/templates/Projectiles.ts'), { SmallMissile } = await import('/entities/templates/Missiles.ts')
        const r = room(), [player] = r.players
        r.enemies.slice().forEach(e => e.kill())
        place(player, 1000, 530)
        window.flights = []
        const launch = (template, y, foes) => {
            const flight = { steps: 0, distance: 0 }, from = { x: 850, y }
            const providers = { foes: { all: () => foes }, los: { seesPoint: () => true, isVisiblePoint: () => true } }
            flight.shot = template.instantiate(r, { position: from, direction: 0, owner: player, providers, colliderFunc: r.colliders.addPlayerProjectileFunc, salvo: [] })
            r.physics.world.on('worldstep', () => {
                if(!flight.shot.active) {
                    flight.explosions ??= r.children.list.filter(c => c.type === 'ParticleEmitter').length
                    return
                }
                const { x, y } = flight.shot.body.center
                flight.steps++
                flight.distance = Math.max(flight.distance, Math.hypot(x - from.x, y - from.y))
            })
            flights.push(flight)
            return flight.shot
        }
        launch(LightLaser, 100, [])
        // Its target always stays at its left, so it flies in a circle with a radius of 322 px.
        const beside = {
            active: true,
            get body() {
                const { body: { center }, rotation } = circling
                return { position: { x: center.x + 100 * Math.sin(rotation), y: center.y - 100 * Math.cos(rotation) }, width: 0, height: 0 }
            }
        }
        const circling = launch(SmallMissile, 860, [beside])
    })
    await game.run(7000)
    const [bolt, missile] = await game.page.evaluate(() => flights.map(({ steps, distance, explosions }) => ({ steps, distance, explosions })))
    // Undefined for one that has not ended.
    expect([bolt.explosions, missile.explosions]).toEqual([0, 1])
    expect(bolt.distance).toBeGreaterThan(480)
    expect(bolt.distance).toBeLessThanOrEqual(500)
    // 2 * 1200 px at 450 px/s are 5.33 s.
    expect(missile.distance).toBeLessThan(900)
    expect(missile.steps).toBeGreaterThanOrEqual(318)
    expect(missile.steps).toBeLessThanOrEqual(320)
})

test('shields recharge at the rate of the equipment', rule, async ({ game }) => {
    await game.start('Wasp')
    const start = await game.page.evaluate(() => {
        room().enemies.slice().forEach(e => e.kill())
        const [player] = room().players
        player.shields = 20
        return { time: room().time.now, rate: player.tank.allEquipment.reduce((sum, e) => sum + e.statusChangePerDeltaTime(1000).shield, 0) }
    })
    await game.run(3000)
    const { gained, seconds } = await game.page.evaluate(time => ({ gained: room().players[0].shields - 20, seconds: (room().time.now - time) / 1000 }), start.time)
    expect(start.rate).toBeGreaterThan(0)
    expect(gained / seconds).toBeCloseTo(start.rate, 1)
})
