const { test, expect, firstRoom, rule } = require('./game')

/**
 * Leaves one enemy with the given width of its hit area at the left of the open part of room 1. It fires, but stays where it is.
 * `log` has what became of every bolt fired, and `drive(player, throttle)` controls a tank.
 */
async function setUp(game, width = 36) {
    await game.page.evaluate(width => {
        const r = room()
        closeExits()
        const enemy = r.enemies.find(e => e.hitArea.width === width)
        r.enemies.slice().filter(e => e !== enemy).forEach(e => e.kill())
        enemy._maxVelocity = 0
        place(enemy, 600, 512)
        enemy.setAngle(0)
        r.players.forEach(toughen)
        window.enemy = enemy
        window.log = []
        const { enemyProjectiles } = r.colliders, { add } = enemyProjectiles
        enemyProjectiles.add = function(shot, ...args) {
            const bolt = { hit: false }, { hit } = shot
            log.push(bolt)
            shot.hit = function(...args) { bolt.hit = true; return hit.apply(shot, args) }
            return add.call(this, shot, ...args)
        }
        window.drive = (player, throttle) => { player._input = { request: () => ({ throttle, steering: 0, triggers: [false, false] }) } }
        window.directionTo = tank => Math.atan2(tank.y - enemy.y, tank.x - enemy.x) * 180 / Math.PI
    }, width)
}

/** Lets a player drive down across the line of fire at 350 px, already for 3 s when it returns. */
async function cross(game, y = 160) {
    await game.page.evaluate(y => {
        const [player] = room().players
        place(player, 950, y)
        player.setAngle(90)
        drive(player, 1)
    }, y)
    await game.run(3000)
}

/** Whether each of the next bolts hits. All of them have landed when it returns. */
async function nextBolts(game, count) {
    const first = await game.page.evaluate(() => log.length)
    await expect(async () => {
        await game.run(100)
        expect(await game.page.evaluate(() => log.length)).toBeGreaterThanOrEqual(first + count)
    }).toPass({ timeout: 30_000, intervals: [1] })
    await game.run(1500)
    return game.page.evaluate(([from, to]) => log.slice(from, to).map(bolt => bolt.hit), [first, first + count])
}
const hits = bolts => bolts.filter(hit => hit).length

test('a light fighter hits who stands and who drives straight on, but not who changes direction', rule, async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    await game.page.evaluate(() => { place(room().players[0], 950, 512); drive(room().players[0], 0) })
    expect(hits(await nextBolts(game, 10)), 'standing').toBeGreaterThanOrEqual(9)

    await cross(game)
    expect(hits(await nextBolts(game, 10)), 'crossing').toBeGreaterThanOrEqual(9)

    await cross(game, 300)
    await game.page.evaluate(() => drive(room().players[0], -1))
    const missed = (await nextBolts(game, 8)).indexOf(true)
    expect(missed, 'misses after the change').toBeGreaterThanOrEqual(2)
    expect(missed, 'misses after the change').toBeLessThanOrEqual(4)
})

test('a Bulwark misses who drives across', rule, async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game, 30)
    await cross(game)
    expect(hits(await nextBolts(game, 10))).toBe(0)
})

test('a tank that pushes against a wall counts as standing', rule, async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    await game.page.evaluate(() => {
        const [player] = room().players
        place(enemy, 700, 200)
        place(player, 1050, 60)
        player.setAngle(-90)
        drive(player, 1)
    })
    await game.run(3000)
    expect(hits(await nextBolts(game, 10))).toBeGreaterThanOrEqual(9)
    // The point ahead would be inside the wall, where the enemy does not aim anyway.
    const { x, y } = await game.page.evaluate(() => enemy._ai.targetVelocity)
    expect(Math.hypot(x, y)).toBeLessThan(0.5)
})

test('the first bolt at a new target flies to where it is', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore')
    await setUp(game)
    await game.page.evaluate(() => {
        const [, mate] = room().players
        place(mate, 1500, 900)
        drive(mate, 0)
    })
    await cross(game)
    // Just before the next bolt the second player drives past in front of the first one.
    await nextBolts(game, 1)
    const fired = await game.page.evaluate(() => log.length)
    await expect(async () => {
        await game.run(10)
        expect(await game.page.evaluate(() => log.length)).toBe(fired + 1)
    }).toPass({ timeout: 30_000, intervals: [1] })
    await game.run(500)
    const ahead = await game.page.evaluate(() => {
        const [player, mate] = room().players, direction = directionTo(player)
        const aheadOfPlayer = enemy.angle - direction
        place(mate, enemy.x + 160 * Math.cos(direction * Math.PI / 180), enemy.y + 160 * Math.sin(direction * Math.PI / 180))
        mate.setAngle(90)
        // Already at full speed.
        mate._speed = mate.tank.maxSpeed
        mate.body.setVelocity(0, mate._speed)
        drive(mate, 1)
        const { fireWeapon } = enemy
        enemy.fireWeapon = function(...args) {
            const before = log.length
            fireWeapon.apply(this, args)
            if(log.length > before) window.offset ??= enemy.angle - directionTo(mate)
        }
        return aheadOfPlayer
    })
    expect(ahead, 'ahead of the first player').toBeGreaterThan(8)
    await game.run(600)
    const { offset, isTarget, speed } = await game.page.evaluate(() => ({ offset: window.offset, isTarget: enemy._ai.target === room().players[1], speed: room().players[1].body.velocity.y }))
    expect(isTarget).toBe(true)
    expect(speed, 'the second player drives').toBeGreaterThan(55)
    // It is as wide as 8 degrees to each side at this distance.
    expect(Math.abs(offset)).toBeLessThan(3)
})

test('an enemy looks at the tank itself if a wall is in front of the point ahead', rule, async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    await game.page.evaluate(() => {
        const [player] = room().players
        place(enemy, 600, 200)
        place(player, 950, 400)
        player.setAngle(-90)
        drive(player, 1)
    })
    const ahead = () => game.page.evaluate(() => ({ y: room().players[0].y, speed: -room().players[0].body.velocity.y, ahead: directionTo(room().players[0]) - enemy.angle }))
    await game.run(3500)
    const inTheOpen = await ahead()
    expect(inTheOpen.y).toBeGreaterThan(130)
    expect(inTheOpen.ahead).toBeGreaterThan(8)
    // The wall ends at 32, and the point ahead is 57 px above the tank.
    await game.run(1900)
    const atTheWall = await ahead()
    expect(atTheWall.y).toBeLessThan(85)
    expect(atTheWall.speed, 'still at full speed').toBeGreaterThan(60)
    expect(Math.abs(atTheWall.ahead)).toBeLessThan(0.5)
})

test('back in a room, an enemy has forgotten how its target moved', rule, async ({ game }) => {
    await game.start('Broadsword')
    await setUp(game)
    await cross(game)
    const remembered = () => game.page.evaluate(() => Math.hypot(enemy._ai.targetVelocity.x, enemy._ai.targetVelocity.y))
    expect(await remembered()).toBeGreaterThan(50)
    await game.page.evaluate(() => {
        drive(room().players[0], 0)
        // The same tank again, already in the first frame.
        window.forgotten = undefined
        enemy.scene.events.on('wake', () => { forgotten = Math.hypot(enemy._ai.targetVelocity.x, enemy._ai.targetVelocity.y) })
    })
    await game.switchRoom('Campaign_01_Room_002')
    await game.switchRoom(firstRoom)
    expect(await game.page.evaluate(() => forgotten)).toBe(0)
})

test('the barrier covers its carrier while it drives past a light fighter at an angle', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    /** For 5 s, starting with full points. */
    const drivePast = async isUp => {
        await game.page.evaluate(isUp => {
            const [player] = room().players
            log.length = 0
            // The enemy is 20 degrees beside the front at first and 36 at the end.
            place(player, 1000, 700)
            player.setAngle(-135)
            player.shields = player.shieldValue.max
            setHull(player)
            player._input = { request: () => ({ throttle: 1, steering: 0, triggers: [0, 1, 2, 3].map(group => isUp && group === player._state.barrier.group) }) }
        }, isUp)
        for(let i = 0; i < 10; i++) {
            // Otherwise the barrier would collapse.
            await game.page.evaluate(() => { room().players[0].heat = 0 })
            await game.run(500)
            expect(await game.page.evaluate(() => room().players[0].barrier.isUp)).toBe(isUp)
        }
        return game.page.evaluate(() => {
            const [player] = room().players
            return { bolts: log.length, hits: log.filter(bolt => bolt.hit).length, lost: hullLost(player) + player.shieldValue.remaining, way: Math.hypot(player.x - 1000, player.y - 700) }
        })
    }
    const open = await drivePast(false)
    expect(open.hits, 'without the barrier').toBeGreaterThanOrEqual(4)
    // Bolts of the first drive are gone.
    await game.page.evaluate(() => { drive(room().players[0], 0); place(room().players[0], 1500, 900) })
    await game.run(1500)
    const covered = await drivePast(true)
    expect(covered.way).toBeGreaterThan(150)
    expect(covered.bolts).toBeGreaterThanOrEqual(6)
    expect(covered.hits).toBe(0)
    expect(covered.lost).toBe(0)
})
