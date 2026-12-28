const { test, expect, firstRoom, rule } = require('./game')

const secondRoom = 'Campaign_01_Room_002', fourthRoom = 'Campaign_01_Room_004', fifthRoom = 'Campaign_01_Room_005'

const activeRoom = game => game.page.evaluate(() => room().scene.key)
const killEnemies = game => game.page.evaluate(() => room().enemies.slice().forEach(e => e.kill()))
/** Texts at the exits. */
const signs = game => game.page.evaluate(() => room().children.list.filter(c => c.type === 'Text' && c.visible).map(c => c.text))
/** Places the tanks of the players who are left, in the order of their numbers. */
const placePlayers = (game, ...points) => game.page.evaluate(points => points.forEach(([x, y], i) => place(room().players[i], x, y)), points)

test('an enemy keeps its target until somebody is twice as close or it is hidden', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore')
    await game.page.evaluate(() => {
        closeExits()
        window.enemy = keepOneEnemy(true)
        room().players.forEach(toughen)
    })
    /** Where the enemy looks after 1.5 s with the players at these places, seen from the enemy. It backs off by at most 70 px. */
    const look = async (...points) => {
        await game.page.evaluate(points => {
            place(enemy, 1000, 500)
            points.forEach(([x, y], i) => place(room().players[i], 1000 + x, 500 + y))
        }, points)
        await game.run(1500)
        return game.page.evaluate(() => {
            const direction = p => Math.atan2(p.y - enemy.y, p.x - enemy.x) * 180 / Math.PI
            return room().players.findIndex(p => Math.abs(direction(p) - enemy.angle) <= 1)
        })
    }
    expect(await look([350, 0], [700, -300]), 'the nearest first').toBe(0)
    expect(await look([350, 0], [0, -200])).toBe(0)
    expect(await look([350, 0], [0, -170])).toBe(1)
    expect(await look([350, 0], [0, -200])).toBe(1)
    // Behind the wall at the right.
    expect(await look([350, 0], [750, -350])).toBe(0)
})

test('two enemies at a wall do not lock a tank in', rule, async ({ game }) => {
    await game.start('Wasp')
    await game.switchRoom(fifthRoom)
    await game.page.evaluate(() => {
        closeExits()
        const [player] = room().players, [a, b, ...others] = room().enemies
        others.forEach(e => e.kill())
        ;[player, a, b].forEach(toughen)
    })
    const position = () => game.page.evaluate(() => { const [p] = room().players; return { left: 1866 - p.x, angle: Math.abs(p.angle) } })
    // The enemies touch the wall, or are a little inside it.
    for(const x of [1856, 1856.5]) {
        const lockIn = () => game.page.evaluate(x => {
            const [player] = room().players, [a, b] = room().enemies
            player.setAngle(0)
            place(player, 1866, 526)
            place(a, x, 480)
            place(b, x, 572)
        }, x)
        await lockIn()
        await game.run(1000)
        // The upper one is soon in a corner and stays there, the lower one backs off.
        const [upper, lower] = await game.page.evaluate(() => room().enemies.map(e => ({ y: Math.round(e.y), speed: e.body.velocity.length() })))
        expect(upper, `upper enemy at ${x}`).toEqual({ y: 469, speed: 0 })
        expect(lower.y, `lower enemy at ${x}`).toBeGreaterThan(600)

        await lockIn()
        let ms = 0
        await game.page.keyboard.down('KeyA')
        for(; (await position()).angle < 175; ms += 50) await game.run(50)
        await game.page.keyboard.up('KeyA')
        await game.page.keyboard.down('KeyW')
        for(; (await position()).left < 70 && ms < 5000; ms += 50) await game.run(50)
        await game.page.keyboard.up('KeyW')
        test.info().annotations.push({ type: 'time', description: `${ms} ms` })
        expect((await position()).left, `enemies at ${x}`).toBeGreaterThanOrEqual(70)
    }
})

test('an enemy that slides along a tank does not end up in a wall', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore')
    await game.page.evaluate(() => {
        closeExits()
        const [player, mate] = room().players, enemy = window.enemy = keepOneEnemy(true)
        ;[player, mate].forEach(toughen)
        // The wall begins at y = 992, so tanks touch it at y = 960.
        player.setAngle(-90)
        place(player, 900, 930)
        place(mate, 1500, 955)
        place(enemy, 700, 955)
        // It would turn to a player that near, but here it is on its way to the other one.
        const { visibility } = room(), { seesPoint } = visibility
        visibility.seesPoint = (from, to) => to.x !== player.x && seesPoint.call(visibility, from, to)
        window.depths = []
        room().events.on('postupdate', () => depths.push(enemy.body.center.y - 960))
        window.shots = countShots(room().colliders.enemyProjectiles)
    })
    await game.run(4000)
    const state = () => game.page.evaluate(() => {
        const { x, y, angle, body } = enemy
        return { x, y, angle, speed: body.velocity.length(), depth: Math.max(...depths), shots: shots.shots }
    })
    const blocked = await state()
    expect(blocked.depth).toBeGreaterThan(5)
    expect(blocked.depth).toBeLessThanOrEqual(17)
    expect(blocked.speed).toBe(0)
    // Meanwhile it fights on.
    await game.page.evaluate(() => place(room().players[1], 1500, 300))
    await game.run(1500)
    const turned = await state()
    expect(turned.shots).toBeGreaterThan(blocked.shots)
    expect(turned.angle).toBeLessThan(-30)

    await game.page.evaluate(() => place(room().players[1], 1500, 955))
    await game.hold('KeyW', 3000)
    const after = await state()
    expect(after.x).toBeGreaterThan(1000)
    expect(after.depth).toBeLessThanOrEqual(17)
})

test('the room changes when everybody who counts is in the exit', async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore')
    await killEnemies(game)
    const inside = [1710, 60], alsoInside = [1810, 60], outside = [1400, 300]
    await placePlayers(game, inside, outside)
    await game.run(3000)
    expect([await activeRoom(game), await signs(game)]).toEqual([firstRoom, ['1 / 2']])
    await placePlayers(game, outside, outside.map(v => v + 100))
    await game.run(50)
    expect(await signs(game)).toEqual([])
    await placePlayers(game, inside, alsoInside)
    await game.runUntilActive(secondRoom)

    // The entrance opens after one of them has left it.
    await killEnemies(game)
    await game.run(1000)
    expect([await activeRoom(game), await signs(game)]).toEqual([secondRoom, []])
    await placePlayers(game, [832, 700])
    await game.run(100)
    expect(await signs(game)).toEqual(['1 / 2'])
    await placePlayers(game, [832, 960])
    await game.runUntilActive(firstRoom)
    // Back in the exit of the first room, which is now the entrance. The sign from before is gone.
    for(let i = 0; i < 20; i++) {
        await game.run(50)
        expect([await activeRoom(game), await signs(game)]).toEqual([firstRoom, []])
    }
})

for(const [what, lose] of [
    ['is destroyed', game => game.page.evaluate(() => room().players[1].kill())],
    ['loses the gamepad', game => game.pads.disconnect(0)]
])
    test(`the room changes at once when the last one missing ${what}`, rule, async ({ game }) => {
        await game.startTeam('Broadsword', 'Claymore')
        await killEnemies(game)
        await placePlayers(game, [1710, 60], [1400, 300])
        await game.run(500)
        expect(await activeRoom(game)).toBe(firstRoom)
        await lose(game)
        await game.run(50)
        await game.runUntilActive(secondRoom)
    })

test('nothing happens at the exits while nobody counts', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore')
    await killEnemies(game)
    await placePlayers(game, [1400, 300], [1710, 60])
    await game.run(100)
    await game.pads.disconnect(0)
    await game.page.evaluate(() => room().players[0].kill())
    await game.run(4000)
    expect([await activeRoom(game), await signs(game)]).toEqual([firstRoom, []])
    await game.pads.connect(3, 'A')
    await game.runUntilActive(secondRoom)
    // The same in the entrance: nobody has left it, also not while nobody counted.
    await killEnemies(game)
    await game.pads.disconnect(3)
    await game.run(100)
    await placePlayers(game, [832, 700])
    await game.run(500)
    await placePlayers(game, [832, 960])
    await game.pads.connect(3, 'A')
    await game.run(1000)
    expect(await activeRoom(game)).toBe(secondRoom)
})

test('three tanks fit into every exit', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore', 'Hornet')
    const rooms = await game.page.evaluate(() => game.scene.scenes.map(s => s.scene.key).filter(key => /^Campaign_/.test(key)))
    let count = 0
    for(const name of rooms) {
        for(let exit = 0, exits = 1; exit < exits; exit++, count++) {
            if(await activeRoom(game) !== name) await game.switchRoom(name)
            await killEnemies(game)
            const objects = await game.page.evaluate(() => room().map.getObjectLayer('objectives').objects.filter(o => o.type === 'objectives_change_room').map(({ x, y, width, height, properties }) => ({ x, y, width, height, target: properties[0].value })))
            exits = objects.length
            const { x, y, width, height, target } = objects[exit]
            // Out of the entrance, then side by side into the exit.
            await game.page.evaluate(() => {
                const { exits } = room(), { update } = exits
                exits.update = () => update.call(exits, [{ x: -1000, y: -1000, playerNumber: 0 }])
                window.reopen = () => { exits.update = update }
            })
            const points = [32, 96, 160].map(d => width > height ? [x + d, y + height / 2] : [x + width / 2, y + d])
            await placePlayers(game, ...points)
            await game.run(200)
            const stand = await game.page.evaluate(() => room().players.map(({ body, x, y }) => ({
                at: [x, y],
                isInWall: room().collisionLayer.getTilesWithinWorldXY(body.x + 1, body.y + 1, body.width - 2, body.height - 2, { isNotEmpty: true }).length > 0
            })))
            expect(stand, `exit ${exit} in ${name}`).toEqual(points.map(at => ({ at, isInWall: false })))
            await game.page.evaluate(() => reopen())
            await game.runUntilActive(target)
        }
    }
    expect(count).toBe(13)
})

test('the entrance leads back only when somebody drives back into it', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore', 'Hornet')
    // The exit begins at y = 928. All start in it.
    const enter = async () => {
        await game.switchRoom(secondRoom)
        await killEnemies(game)
        await placePlayers(game, [832, 960], [750, 960], [914, 960])
        await game.run(100)
    }
    const stays = async what => {
        await game.run(3000)
        expect(await activeRoom(game), what).toBe(secondRoom)
    }
    await enter()
    await placePlayers(game, [832, 828])
    await game.run(100)
    await placePlayers(game, [832, 960])
    await game.runUntilActive(firstRoom)

    // Player 2 drives ahead and loses the gamepad.
    await enter()
    await placePlayers(game, [832, 960], [750, 828])
    await game.run(100)
    await game.pads.disconnect(0)
    await stays('without the gamepad')
    await game.pads.connect(0, 'A')
    await game.run(100)

    // The notes from before are gone. Player 1 drives ahead and is destroyed.
    await game.page.evaluate(name => {
        room().players.forEach((p, i) => place(p, [832, 750, 914][i], 960))
        room().switchScene(name)
    }, firstRoom)
    await game.runUntilActive(firstRoom)
    await enter()
    await placePlayers(game, [832, 828])
    await game.run(100)
    await game.page.evaluate(() => room().players[0].kill())
    await stays('without player 1')
})

test('one player gets back through the entrance after 64 px', rule, async ({ game }) => {
    await game.start('Broadsword')
    await game.switchRoom(secondRoom)
    await killEnemies(game)
    for(const [distance, target] of [[40, secondRoom], [80, firstRoom]]) {
        await placePlayers(game, [832, 928 - distance])
        await game.run(100)
        await placePlayers(game, [832, 960])
        await game.run(500)
        expect(await activeRoom(game), `${distance} px`).toBe(target)
    }
})

const hint = 'DRIVE OUT\nAND BACK IN'
/** Like `switchRoom`, but returns as soon as the team is in the room. */
const enterRoom = async (game, name) => {
    await game.page.evaluate(name => room().switchScene(name), name)
    await game.runUntilActive(name)
}

test('the closed entrance tells one player what to do', rule, async ({ game }) => {
    await game.start('Broadsword')
    // The second time the team returns to the room, and the time starts anew.
    for(let visit = 0; visit < 2; visit++) {
        await enterRoom(game, fourthRoom)
        await killEnemies(game)
        await game.run(1900)
        expect(await signs(game), `visit ${visit}, after 2 s`).toEqual([])
        if(visit === 0) await enterRoom(game, secondRoom)
    }
    await game.run(1500)
    expect([await activeRoom(game), await signs(game)]).toEqual([fourthRoom, [hint]])
    await placePlayers(game, [960, 900])
    await game.run(50)
    expect(await signs(game)).toEqual([])
})

test('the closed entrance tells who is left what to do', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore')
    await enterRoom(game, fourthRoom)
    await killEnemies(game)
    await placePlayers(game, [960, 700])
    await game.run(3500)
    expect(await signs(game)).toEqual(['1 / 2'])
    await game.page.evaluate(() => room().players[0].kill())
    await game.run(2800)
    expect(await signs(game)).toEqual([])
    await game.run(400)
    expect([await activeRoom(game), await signs(game)]).toEqual([fourthRoom, [hint]])
})

test('the text at both exits of room 1 is completely on the screen', async ({ game }) => {
    await game.start('Broadsword')
    await killEnemies(game)
    for(const [y, target] of [[60, secondRoom], [960, fifthRoom]]) {
        await placePlayers(game, [1760, y])
        await game.runUntilActive(target)
        await enterRoom(game, firstRoom)
        await game.run(3500)
        expect(await signs(game)).toEqual([hint])
        const isOnScreen = await game.page.evaluate(() => {
            const { left, right, top, bottom } = room().children.list.find(c => c.type === 'Text' && c.visible).getBounds()
            const { worldView } = room().cameras.main
            return left >= worldView.left && right <= worldView.right && top >= worldView.top && bottom <= worldView.bottom
        })
        expect(isOnScreen, `exit at y = ${y}`).toBe(true)
    }
})

/** Notes every shot of the players from now on, in all rooms, as the player number. */
const recordShots = game => game.page.evaluate(() => {
    window.shots = []
    const proto = Object.getPrototypeOf(room().colliders.playerProjectiles), { add } = proto
    proto.add = function(child, ...args) {
        const owner = game.scene.getScenes(false).flatMap(s => s.players ?? []).find(p => p === child._launch?.owner)
        if(owner) shots.push(owner.playerNumber)
        return add.call(this, child, ...args)
    }
})
/** The numbers of the players who have fired since the last call. */
const shooters = game => game.page.evaluate(() => [...new Set(window.shots.splice(0))].sort())

test('triggers held during a room change have to be pressed again', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore')
    await killEnemies(game)
    await recordShots(game)
    const points = () => game.page.evaluate(() => room().registry.get('team').map(s => s.shield.current + hullOf(s) + s.structure.current))
    const hold = async value => {
        for(const button of ['left', 'right']) await game.page.mouse[value ? 'down' : 'up']({ button })
        for(const button of ['RT', 'LT']) await game.pads.button(0, button, value)
    }
    await hold(1)
    await game.pads.sticks(0, { left: [0, -1] })
    await game.run(1000)
    expect(await shooters(game)).toEqual([0, 1])
    // Into a new room, then back into a known one, where each has a place of its own.
    for(const [from, to] of [[[[1710, 60], [1810, 60]], secondRoom], [[[790, 960], [874, 960]], firstRoom]]) {
        await placePlayers(game, [900, 400], [900, 600])
        await game.run(100)
        await placePlayers(game, ...from)
        await game.run(17)
        await shooters(game)
        const before = await points()
        await game.runUntilActive(to)
        await killEnemies(game)
        await placePlayers(game, [600, 300], [600, 700])
        await game.run(8000)
        expect(await shooters(game), `held into ${to}`).toEqual([])
        expect(await points()).toEqual(before)
        expect(await game.page.evaluate(() => Math.hypot(room().players[1].x - 600, room().players[1].y - 700)), 'the stick acts at once').toBeGreaterThan(100)
        await hold(0)
        await game.run(50)
        await hold(1)
        await game.run(500)
        expect(await shooters(game), `pressed again in ${to}`).toEqual([0, 1])
    }
    await game.pads.sticks(0, {})
    await hold(0)

    // A first press counts from the second frame on.
    await game.run(6000)
    await game.page.evaluate(name => room().switchScene(name), secondRoom)
    await game.page.evaluate(() => {
        window.fired = undefined
        let frames = 0
        const count = () => { if(!room()?.players?.length) return; frames++; if(frames === 1) window.pads[0].buttons[7].value = 1 }
        game.events.on('poststep', count)
        const { tank } = game.registry.get('team')[1], original = tank.triggeredEquipmentGroup
        tank.triggeredEquipmentGroup = group => { window.fired ??= frames; return original.call(tank, group) }
    })
    await game.runUntilActive(secondRoom)
    expect(await game.page.evaluate(() => window.fired)).toBe(1)
})

test('the repetition of a held key fires nothing', rule, async ({ game }) => {
    await game.start('Broadsword')
    await killEnemies(game)
    await game.page.evaluate(() => {
        window.groups = []
        const { tank } = room().players[0], original = tank.triggeredEquipmentGroup
        tank.triggeredEquipmentGroup = group => { groups.push(group); return original.call(tank, group) }
    })
    const groups = () => game.page.evaluate(() => [...new Set(window.groups.splice(0))].sort())
    const keys = ['KeyQ', 'KeyE', 'KeyF', 'KeyG']
    // Playwright sends repeated events for a key that is already down.
    const press = async () => { for(const key of keys) await game.page.keyboard.down(key) }
    const release = async () => { for(const key of keys) await game.page.keyboard.up(key) }
    await press()
    await game.run(50)
    expect(await groups()).toEqual([2, 3, 4, 5])
    for(const name of [secondRoom, firstRoom]) {
        await game.switchRoom(name)
        await groups()
        for(let i = 0; i < 5; i++) {
            await press()
            await game.run(50)
        }
        expect(await groups(), `held into ${name}`).toEqual([])
        await release()
        await press()
        await game.run(50)
        expect(await groups(), `pressed again in ${name}`).toEqual([2, 3, 4, 5])
        // Repetition does not end a press either.
        await press()
        await game.run(50)
        expect(await groups()).toEqual([2, 3, 4, 5])
    }
    await release()
})

for(const [what, ms] of [['0.2 s before', 200], ['in the frame of', 0]])
    test(`a salvo triggered ${what} the room change is lost`, rule, async ({ game }) => {
        await game.startTeam('Broadsword', 'Claymore')
        await killEnemies(game)
        await recordShots(game)
        await placePlayers(game, [900, 400], [900, 600])
        await game.run(100)
        const ammo = () => game.page.evaluate(() => room().registry.get('team')[1].tank.triggeredEquipmentGroup(0).map(([e]) => e.numberOfUses))
        const before = await ammo()
        await game.pads.button(0, 'RT', 1)
        if(ms) await game.run(ms)
        await placePlayers(game, [1710, 60], [1810, 60])
        await game.run(17)
        await game.pads.button(0, 'RT', 0)
        await shooters(game)
        await game.runUntilActive(secondRoom)
        await killEnemies(game)
        expect((await ammo())[0], 'it was triggered').toBeLessThan(before[0])
        await game.run(3000)
        expect(await shooters(game), 'in the new room').toEqual([])
        await game.switchRoom(firstRoom)
        await game.run(3000)
        expect(await shooters(game), 'after returning').toEqual([])
    })

for(const [what, ms] of [['at once', 0], ['after 8 s', 8000]])
    test(`no shot waits in a room for the team that returns ${what}`, rule, async ({ game }) => {
        await game.start('Broadsword')
        await game.page.evaluate(async () => {
            const { LightLaser } = await import('/entities/templates/Projectiles.ts'), { SmallMissile } = await import('/entities/templates/Missiles.ts'), { FusionGun } = await import('/entities/templates/Weapons.ts')
            const r = room(), [player] = r.players, enemy = keepOneEnemy()
            closeExits()
            window.first = r
            window.explosions = () => first.children.list.filter(c => c.type === 'ParticleEmitter').length
            place(player, 700, 500)
            place(enemy, 1100, 500)
            window.points = () => [player, enemy].map(e => e.shields + hullOf(e) + e.structure)
            // Both fire at each other, and the last weapon only a second later.
            const pairs = [[player, 0, r.playerProviderCollection, r.colliders.addPlayerProjectileFunc], [enemy, 180, r.enemyProviderCollection, r.colliders.addEnemyProjectileFunc]]
            for(const [owner, direction, providers, colliderFunc] of pairs) {
                for(const template of [LightLaser, SmallMissile])
                    template.instantiate(r, { position: owner.point, direction, owner, providers, colliderFunc, salvo: [] })
                new FusionGun().trigger(r, colliderFunc, () => owner.point, () => direction, providers, r.time.now, owner, () => {})
            }
        })
        await game.run(200)
        expect(await game.page.evaluate(() => first.colliders.allProjectiles.filter(s => s.visible).length), 'in the air').toBe(4)
        const before = await game.page.evaluate(() => points())
        await game.page.evaluate(name => room().switchScene(name), secondRoom)
        expect(await game.page.evaluate(() => [first.colliders.allProjectiles.length, explosions()]), 'shots and explosions left').toEqual([0, 0])
        await game.runUntilActive(secondRoom)
        await killEnemies(game)
        await game.run(ms)
        await game.page.evaluate(name => room().switchScene(name), firstRoom)
        await game.runUntilActive(firstRoom)
        await game.page.evaluate(() => { place(first.players[0], 700, 500); window.counter = [countShots(first.colliders.playerProjectiles), countShots(first.colliders.enemyProjectiles)] })
        await game.run(3000)
        expect(await game.page.evaluate(() => points())).toEqual(before)
        expect(await game.page.evaluate(() => [counter.map(c => c.shots), first.colliders.allProjectiles.length])).toEqual([[0, 0], 0])
    })

test('a gamepad that takes over in the frame in which the old one disappears does not fire', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore')
    await killEnemies(game)
    await game.run(100)
    await recordShots(game)
    await game.pads.connect(3, 'RT')
    await game.pads.disconnect(0)
    await game.run(3000)
    expect(await shooters(game)).toEqual([])
    await game.pads.button(3, 'RT', 0)
    await game.run(50)
    await game.pads.button(3, 'RT', 1)
    await game.run(500)
    expect(await shooters(game)).toEqual([1])
})

test('enemies stop at every player', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore', 'Hornet')
    await game.page.evaluate(() => {
        closeExits()
        const enemy = window.enemy = keepOneEnemy(), idle = enemy._ai.compute
        enemy._ai.compute = () => {
            const [dx, dy] = [1000 - enemy.x, 500 - enemy.y], distance = Math.hypot(dx, dy)
            return { ...idle(), desiredVelocity: { x: 175 * dx / distance, y: 175 * dy / distance } }
        }
    })
    for(const inTheWay of [0, 1, 2]) {
        await placePlayers(game, ...[0, 1, 2].map(i => [1000, i === inTheWay ? 500 : 150 + 100 * i]))
        await game.page.evaluate(() => place(enemy, 800, 500))
        await game.run(3000)
        const distance = await game.page.evaluate(i => Math.hypot(enemy.x - room().players[i].x, enemy.y - room().players[i].y), inTheWay)
        expect(distance, `player number ${inTheWay}`).toBeGreaterThan(42)
        expect(distance, `player number ${inTheWay}`).toBeLessThan(48)
    }
})
