const { test, expect, firstRoom } = require('./game')

const secondRoom = 'Campaign_01_Room_002'

/** What has to survive a room change, and what the interface shows of it. */
const condition = game => game.page.evaluate(() => {
    const [player] = room().players, equipment = player.tank.allEquipment
    const hud = game.scene.getScene('HudScene'), { shieldNumbers, numbers } = hud.plates[0].tankPlate, points = [shieldNumbers, numbers].flatMap(sides => Object.values(sides ?? {}))
    const texts = hud.children.list.filter(c => c.type === 'Text' && !points.includes(c)).map(c => c.text.trim())
    return {
        hull: sidesOf(player),
        structure: player.structure,
        ammo: equipment.filter(e => e.ammo).map(e => e.ammo.current),
        destroyed: equipment.map(e => e.isDestroyed),
        shownAmmo: texts.filter(t => /^\d+$/.test(t)),
        shownDestroyed: texts.filter(t => t === 'DESTROYED').length
    }
})
/** Turns and drives with the keyboard in the open middle of the room. */
async function expectToDrive(game) {
    const position = () => game.page.evaluate(() => {
        const [player] = room().players
        return { x: player.x, y: player.y, angle: player.angle, maxSpeed: player.tank.maxSpeed, timeToFullSpeed: player.tank.maxSpeed / player.tank.acceleration * 1000, angularSpeed: player.tank.angularSpeed }
    })
    await game.page.evaluate(() => { room().players[0].setAngle(0); place(room().players[0], 900, 500) })
    await game.hold('KeyD', 500)
    const turned = await position()
    expect(turned.angle / (turned.angularSpeed * 0.5), 'turning').toBeCloseTo(1, 1)
    await game.page.keyboard.down('KeyW')
    await game.run(turned.timeToFullSpeed + 100)
    const atFullSpeed = await position()
    await game.run(1000)
    const driven = await position()
    await game.page.keyboard.up('KeyW')
    expect(Math.hypot(driven.x - atFullSpeed.x, driven.y - atFullSpeed.y) / turned.maxSpeed, 'driving').toBeCloseTo(1, 1)
    await game.run(100)
}
const pacify = game => game.page.evaluate(() => {
    closeExits()
    room().enemies.slice().forEach(e => e.kill())
})

test('tanks turn and drive at their speed, also after returning to a room', async ({ game }) => {
    await game.start('Broadsword')
    for(const name of [secondRoom, firstRoom]) {
        await pacify(game)
        await expectToDrive(game)
        await game.switchRoom(name)
    }
    await expectToDrive(game)
})

test('tanks keep their condition and ammunition when changing rooms', async ({ game }) => {
    await game.start('Bumblebee')
    await pacify(game)
    const full = await condition(game)
    await game.aim(1500, 500)
    await game.fire(2000)
    await game.page.evaluate(() => {
        const [player] = room().players
        player.tank.allEquipment.find(e => !e.ammo && !e.maxShields).destroy()
        setHull(player, { front: 40, left: 30, right: 20, rear: 10 })
        player.structure = 33
    })
    await game.run(100)
    const first = await condition(game)
    expect(first.hull).toEqual({ front: 40, left: 30, right: 20, rear: 10 })
    // Shield and heat recover all the time, so they only stay about the same.
    await game.page.evaluate(() => { room().players[0].shields = 20; room().players[0].heat = 50 })
    expect(first.ammo[0]).toBeLessThan(full.ammo[0])
    expect(first.shownAmmo).toContain(String(first.ammo[0]))

    await game.switchRoom(secondRoom)
    expect(await condition(game)).toEqual(first)
    const { shield, heat } = await game.page.evaluate(() => ({ shield: room().players[0].shields, heat: room().players[0].heat }))
    expect(Math.abs(shield - 20), `shield ${shield}`).toBeLessThan(10)
    expect(Math.abs(heat - 50), `heat ${heat}`).toBeLessThan(15)
    await pacify(game)
    await game.fire(2000)
    await game.page.evaluate(() => room().players[0].tank.allEquipment.find(e => e.ammo).destroy())
    await game.run(100)
    const second = await condition(game)
    expect(second.ammo[0]).toBeLessThan(first.ammo[0])
    expect(second.shownDestroyed).toBe(1)

    await game.switchRoom(firstRoom)
    expect(await condition(game)).toEqual(second)
})

test('driving into an exit leads to the next room', async ({ game }) => {
    await game.start('Broadsword')
    const target = await game.page.evaluate(() => {
        const exit = room().map.getObjectLayer('objectives').objects.find(o => o.type === 'objectives_change_room')
        window.exit = exit
        place(room().players[0], 900, 500)
        return exit.properties.find(p => p.name === 'target').value
    })
    await game.run(100)
    // The first exit is at the top.
    await game.page.evaluate(() => { place(room().players[0], exit.x + exit.width / 2, exit.y + exit.height + 60); room().players[0].setAngle(-90) })
    await game.page.keyboard.down('KeyW')
    await game.runUntilActive(target)
    await game.page.keyboard.up('KeyW')
    expect(target).not.toBe(firstRoom)
})

test('every room can be entered', async ({ game }) => {
    await game.start('Broadsword')
    const rooms = await game.page.evaluate(() => game.scene.scenes.map(s => s.scene.key).filter(key => /_Room_/.test(key)))
    expect(rooms.length).toBeGreaterThan(7)
    for(const name of [...rooms.slice(1), firstRoom]) {
        await game.switchRoom(name)
        await game.run(500)
        expect(await game.page.evaluate(() => [room().scene.key, room().players.length])).toEqual([name, 1])
    }
})

test('an enemy is still without its broken side when the team returns', async ({ game }) => {
    await game.start('Broadsword')
    const bulwark = () => game.page.evaluate(() => sidesOf(room().enemies.find(e => e.hull.front.max === 450)))
    expect(await bulwark()).toEqual({ front: 450, left: 300, right: 300, rear: 160 })
    const damaged = { front: 400, left: 0, right: 250, rear: 100 }
    await game.page.evaluate(damaged => {
        toughen(room().players[0])
        setHull(room().enemies.find(e => e.hull.front.max === 450), damaged)
    }, damaged)
    await game.switchRoom(secondRoom)
    await game.switchRoom(firstRoom)
    expect(await bulwark()).toEqual(damaged)
})

test('after a defeat a new run starts with a fresh tank', async ({ game }) => {
    await game.start('Broadsword')
    await game.page.evaluate(() => {
        const [player] = room().players
        place(player, room().enemies[0].x - 320, room().enemies[0].y)
        setHull(player, 1)
        player.structure = 5
    })
    await game.runUntilActive('DefeatScene')
    const reloaded = game.page.waitForEvent('load')
    await game.run(8000)
    await reloaded
    await game.selectTank('Wasp')
    const [current, max] = await game.page.evaluate(() => {
        const [player] = room().players, values = [player.shieldValue, ...Object.values(player.hull), player.structureValue]
        return [values.map(v => v.current), values.map(v => v.max)]
    })
    expect(Math.min(...max)).toBeGreaterThan(0)
    expect(current).toEqual(max)
})

test('a fight with mouse and keyboard', async ({ game }) => {
    await game.start('Broadsword')
    const enemies = await game.page.evaluate(() => {
        const [player] = room().players
        closeExits()
        toughen(player)
        place(player, 700, 400)
        return room().enemies.length
    })
    await game.page.mouse.down()
    for(let i = 0; i < 100; i++) {
        const target = await game.page.evaluate(() => {
            const [player] = room().players
            const distance = e => Math.hypot(e.x - player.x, e.y - player.y)
            const [enemy] = room().enemies.filter(e => e.visible).sort((a, b) => distance(a) - distance(b))
            return enemy && [enemy.x, enemy.y]
        })
        if(target) await game.aim(...target)
        if(i % 40 === 0) await game.page.keyboard.down('KeyW')
        if(i % 40 === 20) await game.page.keyboard.up('KeyW')
        await game.run(150)
    }
    const after = await game.page.evaluate(() => ({ enemies: room().enemies.length, lost: hullLost(room().players[0]) }))
    expect(after.enemies).toBeLessThan(enemies)
    expect(after.lost).toBeGreaterThan(0)
})
