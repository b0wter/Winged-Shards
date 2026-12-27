const { test, expect, firstRoom } = require('./game')

/** Difference between two directions, from -180 to 180 degrees. */
const difference = (a, b) => ((a - b) % 360 + 540) % 360 - 180

/** Where hull, turret and ring are right now. Directions are in the room, the ring is seen from the tank. */
const turretOf = game => game.page.evaluate(() => {
    const [player] = room().players, { _turretRing: ring, body: { center } } = player
    return {
        hull: player.angle,
        turret: player.angle + player._turretSprite.angle,
        line: player.angle + player._turretDirection.angle,
        ring: { direction: Math.atan2(ring.y - center.y, ring.x - center.x) * 180 / Math.PI, distance: Math.hypot(ring.y - center.y, ring.x - center.x), filled: ring.isFilled }
    }
})

/** Removes enemies and exits, and puts the tank into the open middle of the room. */
const setUp = (game, angle = 0) => game.page.evaluate(angle => {
    room().objectivesLayer = undefined
    room().enemies.slice().forEach(e => e.kill())
    const [player] = room().players
    place(player, 900, 500)
    player.setAngle(angle)
    player._turretSprite.setAngle(0)
}, angle)

test('the turret takes its time, and the ring shows where it points', async ({ game }) => {
    await game.start('Claymore')
    await setUp(game)
    await game.aim(900, 800)
    await game.run(500)
    const turning = await turretOf(game)
    expect(Math.abs(turning.turret - 45), `turret at ${turning.turret} after half of the time`).toBeLessThan(4)
    expect(turning.ring.filled, 'ring while turning').toBe(false)
    await game.run(550)
    const { ring, turret } = await turretOf(game)
    expect(turret).toBeCloseTo(90, 1)
    expect(ring.filled, 'ring on target').toBe(true)
    for(const { turret, line, ring } of [turning, await turretOf(game)]) {
        expect(line).toBeCloseTo(turret, 5)
        expect(ring.direction).toBeCloseTo(turret, 3)
        expect(Math.abs(ring.distance - 300), `ring at ${ring.distance}`).toBeLessThan(2)
    }

    // The ring keeps a minimum and a maximum distance.
    for(const [y, distance] of [[530, 70], [990, 450]]) {
        await game.aim(900, y)
        await game.run(100)
        expect((await turretOf(game)).ring.distance).toBeCloseTo(distance, 3)
    }

    // The hull carries the turret, which holds its aim.
    await game.page.keyboard.down('KeyA')
    for(let i = 0; i < 10; i++) {
        await game.run(100)
        const { turret, ring } = await turretOf(game)
        expect(Math.abs(difference(turret, 90)), `turret at ${turret}`).toBeLessThan(1)
        expect(ring.filled).toBe(true)
    }
    await game.page.keyboard.up('KeyA')
    expect((await turretOf(game)).hull).toBeLessThan(-50)

    // The ring goes with the tank.
    expect(await game.page.evaluate(() => {
        const [player] = room().players
        player.kill()
        return player._turretRing.active
    })).toBe(false)
})

test('shots leave along the turret, not towards the pointer', async ({ game }) => {
    await game.start('Claymore')
    await setUp(game)
    const spread = await game.page.evaluate(() => {
        const [player] = room().players, group = room().colliders.playerProjectiles, add = group.add
        window.shots = []
        group.add = function(projectile, ...args) {
            shots.push({ projectile, turret: player.angle + player._turretSprite.angle })
            return add.call(this, projectile, ...args)
        }
        return player.tank.triggeredEquipmentGroup(0)[0][0].spread.maxDegrees
    })
    await game.aim(900, 800)
    await game.page.mouse.down()
    // Short enough for every shot to be still in the air.
    await game.run(600)
    await game.page.mouse.up()
    const shots = await game.page.evaluate(() => shots.map(({ projectile, turret }) => ({ turret, angle: projectile.angle, flight: Math.atan2(projectile.body.velocity.y, projectile.body.velocity.x) * 180 / Math.PI })))
    expect(shots.length).toBeGreaterThan(10)
    for(const { turret, angle, flight } of shots) {
        expect(Math.abs(angle - turret), `shot at ${angle}, turret at ${turret}`).toBeLessThanOrEqual(spread / 2 + 0.01)
        expect(flight).toBeCloseTo(angle, 1)
    }
    // The pointer is at 90 degrees, and the salvo follows the swing.
    expect(shots[0].turret).toBeLessThan(10)
    expect(shots[shots.length - 1].turret - shots[0].turret).toBeGreaterThan(30)
    expect(Math.max(...shots.map(s => s.angle))).toBeLessThan(70)
})

test('the turret points forward after entering a room', async ({ game }) => {
    await game.start('Claymore')
    const secondRoom = 'Campaign_01_Room_002'
    // The pointer stays at the left edge, so the turret starts to turn again at once: 9 degrees in 100 ms.
    const enter = async name => {
        await game.page.evaluate(name => room().switchScene(name), name)
        await game.runUntilActive(name)
        const { hull, turret } = await turretOf(game)
        expect(Math.abs(difference(turret, hull)), `turret in ${name}`).toBeLessThan(20)
    }
    const turnBack = async () => {
        await setUp(game)
        await game.aim(100, 500)
        await game.run(2100)
        const { hull, turret } = await turretOf(game)
        expect(Math.abs(difference(turret, hull))).toBeGreaterThan(170)
    }
    await turnBack()
    await enter(secondRoom)
    await turnBack()
    await enter(firstRoom)
    await turnBack()
    await enter(secondRoom)
})
