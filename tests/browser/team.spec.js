const { test, expect, firstRoom, rule } = require('./game')

const secondRoom = 'Campaign_01_Room_002', fifthRoom = 'Campaign_01_Room_005'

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
    const position = () => game.page.evaluate(() => { const [p] = room().players; return { left: 1856 - p.x, angle: Math.abs(p.angle) } })
    // The enemies touch the wall, or are a little inside it.
    for(const x of [1856, 1856.5]) {
        const lockIn = () => game.page.evaluate(x => {
            const [player] = room().players, [a, b] = room().enemies
            player.setAngle(0)
            place(player, 1856, 526)
            place(a, x, 470)
            place(b, x, 580)
        }, x)
        await lockIn()
        await game.run(1000)
        // The upper one stands in a corner and stays, the lower one backs off.
        const [upper, lower] = await game.page.evaluate(() => room().enemies.map(e => ({ y: Math.round(e.y), speed: e.body.velocity.length() })))
        expect(upper, `upper enemy at ${x}`).toEqual({ y: 470, speed: 0 })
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
                exits.update = () => update.call(exits, [{ x: -1000, y: -1000 }])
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
