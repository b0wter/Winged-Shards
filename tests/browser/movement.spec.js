const { test, expect, firstRoom } = require('./game')

/** Difference between two directions, from -180 to 180 degrees. */
const difference = (a, b) => ((a - b) % 360 + 540) % 360 - 180

/** Where hull, turret and ring are right now. Directions are in the room, the ring is seen from the tank. */
const turretOf = game => game.page.evaluate(() => {
    const [player] = room().players, { _turretRing: ring, _turretRingCircle: circle, body: { center } } = player
    return {
        hull: player.angle,
        turret: player.angle + player._turretSprite.angle,
        line: player.angle + player._turretDirection.angle,
        ring: { direction: Math.atan2(ring.y - center.y, ring.x - center.x) * 180 / Math.PI, distance: Math.hypot(ring.y - center.y, ring.x - center.x), filled: circle.isFilled }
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

/** Records the tank after every step of the physics, and its distance to the first enemy. */
const record = game => game.page.evaluate(() => {
    window.steps = []
    room().physics.world.on('worldstep', () => {
        const [player] = room().players, { center } = player.body, enemy = room().enemies[0]?.body.center
        steps.push({ x: center.x, y: center.y, speed: player._speed, hull: player.angle, distance: enemy && Math.hypot(enemy.x - center.x, enemy.y - center.y) })
    })
})

/** Puts the tank somewhere, standing still. */
const placeTank = (game, x, y, angle) => game.page.evaluate(([x, y, angle]) => {
    const [player] = room().players
    place(player, x, y)
    player.setAngle(angle)
    player._speed = 0
}, [x, y, angle])

/** Holds the keys for the given time and returns every step from the moment they were pressed. */
async function drive(game, keys, ms) {
    await game.page.evaluate(() => { steps.length = 0 })
    for(const key of keys) await game.page.keyboard.down(key)
    await game.run(ms)
    for(const key of keys) await game.page.keyboard.up(key)
    return game.page.evaluate(() => steps)
}

const valuesOf = game => game.page.evaluate(() => {
    const { maxSpeed, acceleration, braking } = room().players[0].tank
    return { maxSpeed, acceleration, braking }
})
const way = (from, to) => Math.hypot(to.x - from.x, to.y - from.y)
const lastOf = steps => steps[steps.length - 1]

/** Checks time and distance of a change of speed that starts with the first step. */
function expectChange(what, steps, from, to, rate) {
    const last = steps.findIndex(s => (s.speed - to) * Math.sign(to - from) > -1e-6)
    expect(last, `${what}: reaches ${to} px/s`).toBeGreaterThan(-1)
    const seconds = (last + 1) / 60, distance = way(steps[0], steps[last + 1])
    expect(Math.abs(seconds - Math.abs(to - from) / rate), `${what}: ${seconds} s`).toBeLessThan(0.05)
    expect(Math.abs(distance - Math.abs(to ** 2 - from ** 2) / (2 * rate)), `${what}: ${distance} px`).toBeLessThan(2)
}

for(const tank of ['Claymore', 'Wasp'])
    test(`the ${tank} needs time and distance to speed up and to stop`, async ({ game }) => {
        await game.start(tank)
        await setUp(game)
        await placeTank(game, 700, 500, 0)
        await record(game)
        const { maxSpeed, acceleration, braking } = await valuesOf(game)

        const forwards = await drive(game, ['KeyW'], 2000)
        expectChange('to full speed', forwards, 0, maxSpeed, acceleration)
        expect(lastOf(forwards).speed).toBe(maxSpeed)
        const rolling = await drive(game, [], 1500)
        expectChange('letting go', rolling, maxSpeed, 0, braking)
        expect(way(lastOf(rolling), rolling[rolling.length - 10]), 'stands still').toBe(0)

        const backwards = await drive(game, ['KeyS'], 2000)
        expectChange('to full reverse', backwards, 0, -0.6 * maxSpeed, acceleration)
        expect(lastOf(backwards).speed).toBeCloseTo(-0.6 * maxSpeed, 9)

        await drive(game, ['KeyW'], 3000)
        const opposite = await drive(game, ['KeyS'], 2000)
        expectChange('opposite input', opposite, maxSpeed, 0, braking + acceleration)
        expect(lastOf(opposite).speed).toBeCloseTo(-0.6 * maxSpeed, 9)

        // Without an input device a tank rolls to a stop as well.
        await drive(game, ['KeyW'], 3000)
        await game.page.evaluate(() => { room().userInputs.length = 0 })
        expectChange('without input', await drive(game, [], 1500), maxSpeed, 0, braking)
    })

test('the tank turns at any speed and moves along its hull', async ({ game }) => {
    await game.start('Hornet')
    await setUp(game)
    await record(game)
    const rate = await game.page.evaluate(() => room().players[0].tank.angularSpeed)
    for(const [keys, sign] of [[['KeyD'], 0], [['KeyW', 'KeyD'], 1], [['KeyS', 'KeyD'], -1]]) {
        await placeTank(game, 900, 500, 0)
        const steps = await drive(game, keys, 2000)
        for(let i = 1; i < steps.length; i++) {
            expect(difference(steps[i].hull, steps[i - 1].hull), `${keys}: right is clockwise`).toBeCloseTo(rate / 60, 6)
            const [dx, dy] = [steps[i].x - steps[i - 1].x, steps[i].y - steps[i - 1].y], hull = steps[i - 1].hull * Math.PI / 180
            expect(dx * Math.sin(hull) - dy * Math.cos(hull), `${keys}: sideways`).toBeCloseTo(0, 6)
            const along = dx * Math.cos(hull) + dy * Math.sin(hull)
            expect(sign === 0 ? along === 0 : along * sign > 0, `${keys}: moves ${along} px along the hull`).toBe(true)
        }
        await drive(game, [], 1500)
    }
})

test('a tank slides along walls at a flat angle and stops at a steep one', async ({ game }) => {
    await game.start('Wasp')
    await setUp(game)
    await record(game)
    const { maxSpeed, acceleration } = await valuesOf(game)

    // The top and the left wall in both directions. At 30 degrees the tank arrives with full speed.
    for(const [x, y, angle] of [[300, 110, -30], [900, 110, -150], [110, 200, 120], [110, 700, -120]]) {
        await placeTank(game, x, y, angle)
        const steps = (await drive(game, ['KeyW'], 4000)).slice(60)
        const hit = steps.findIndex(s => Math.min(s.x, s.y) < 64.01), sliding = steps.slice(hit + 1)
        expect(hit).toBeGreaterThan(0)
        expect(Math.min(...steps.map(s => s.speed)), `speed at ${angle} degrees`).toBe(maxSpeed)
        const expected = maxSpeed * Math.cos(Math.PI / 6) / 60
        for(let i = 1; i < sliding.length; i++)
            expect(way(sliding[i], sliding[i - 1]), `sliding at ${angle} degrees, step ${i}`).toBeCloseTo(expected, 3)
        expect(way(sliding[0], lastOf(sliding)), 'several tiles').toBeGreaterThan(4 * 32)
    }

    // The wall takes more than half of the speed from 60 degrees on.
    for(const [angle, keeps] of [[-55, true], [-65, false]]) {
        await placeTank(game, 600, 110, angle)
        const steps = (await drive(game, ['KeyW'], 2000)).slice(30)
        const atWall = steps.filter(s => s.y < 64.01).map(s => s.speed)
        expect(keeps ? Math.min(...atWall) : Math.max(...atWall.slice(1)), `speed at ${-angle} degrees to the wall`)[keeps ? 'toBe' : 'toBeLessThan'](keeps ? maxSpeed : 5)
    }

    // Head-on, then in reverse: from 0.
    await placeTank(game, 600, 200, -90)
    const headOn = await drive(game, ['KeyW'], 2500)
    expect(Math.max(...headOn.map(s => s.speed))).toBe(maxSpeed)
    expect(lastOf(headOn).y).toBeCloseTo(64, 3)
    expectChange('reverse from the wall', await drive(game, ['KeyS'], 1000), 0, -0.6 * maxSpeed, acceleration)
})

test('tanks in contact get no closer and can always leave', async ({ game }) => {
    await game.start('Wasp')
    await game.page.evaluate(() => {
        room().objectivesLayer = undefined
        const enemy = keepOneEnemy(), idle = enemy._ai.compute
        window.setEnemy = (x, y, charges) => {
            place(enemy, x, y)
            enemy._ai.compute = charges ? () => {
                const [player] = room().players, [dx, dy] = [player.x - enemy.x, player.y - enemy.y], distance = Math.hypot(dx, dy) || 1
                return { ...idle(), desiredVelocity: { x: dx / distance * enemy.maxVelocity, y: dy / distance * enemy.maxVelocity } }
            } : idle
        }
    })
    await record(game)
    const { maxSpeed } = await valuesOf(game)
    const setTanks = async (x, y, charges = false) => {
        await placeTank(game, 800, 500, 0)
        await game.page.evaluate(([x, y, charges]) => setEnemy(x, y, charges), [800 + x, 500 + y, charges])
    }
    const closest = steps => Math.min(...steps.map(s => s.distance))

    for(const [what, x, charges, keys] of [
        ['driving at a standing enemy', 200, false, ['KeyW']],
        ['waiting for a charging enemy', 400, true, []],
        ['driving at a charging enemy', 400, true, ['KeyW']]
    ]) {
        await setTanks(x, 0, charges)
        const steps = await drive(game, keys, 3500)
        expect(closest(steps), `${what}: distance`).toBeGreaterThan(50)
        expect(closest(steps), `${what}: contact`).toBeLessThan(56)
        const before = lastOf(steps)
        const leaving = await drive(game, ['KeyS'], 1500)
        expect(before.x - lastOf(leaving).x, `${what}: leaving`).toBeGreaterThan(0.6 * maxSpeed)
        if(!charges) expect(lastOf(leaving).distance).toBeGreaterThan(80)
    }

    // Touching it at the edge, the tank slides past.
    await setTanks(200, 45)
    const past = await drive(game, ['KeyW'], 4000)
    expect(closest(past)).toBeGreaterThan(50)
    expect(closest(past)).toBeLessThan(56)
    expect(lastOf(past).x).toBeGreaterThan(1060)

    // Nobody is pushed.
    await setTanks(200, 0)
    await drive(game, ['KeyW'], 3000)
    expect(await game.page.evaluate(() => room().enemies[0].x)).toBe(1000)

    // Inside each other: no way further in, but out in every other direction, and from the same spot everywhere.
    for(const [x, key, distance] of [[20, 'KeyW', 20], [20, 'KeyS', undefined], [-20, 'KeyW', undefined], [0, 'KeyW', undefined], [0, 'KeyS', undefined]]) {
        await setTanks(x, 0)
        const last = lastOf(await drive(game, [key], 2000))
        if(distance !== undefined)
            expect(last.distance, `${key} with the enemy at ${x}`).toBeCloseTo(distance, 1)
        else
            expect(last.distance, `${key} with the enemy at ${x}`).toBeGreaterThan(70)
    }
})

test('a tank enters a room standing still with the turret forward', async ({ game }) => {
    await game.start('Claymore')
    const secondRoom = 'Campaign_01_Room_002'
    const motion = () => game.page.evaluate(() => {
        const [player] = room().players, { velocity } = player.body
        return { x: player.x, y: player.y, speed: player._speed, velocity: velocity.length() }
    })
    // The pointer stays at the left edge, so the turret starts to turn again at once: 9 degrees in 100 ms.
    const enter = async name => {
        await game.page.evaluate(name => room().switchScene(name), name)
        const inside = await game.page.evaluate(name => {
            const [player] = game.scene.getScene(name).players
            return player && { x: player.x, y: player.y }
        }, name)
        await game.runUntilActive(name)
        await game.page.keyboard.up('KeyW')
        const { hull, turret } = await turretOf(game)
        expect(Math.abs(difference(turret, hull)), `turret in ${name}`).toBeLessThan(20)
        const start = await motion()
        expect(start, `motion in ${name}`).toMatchObject({ ...inside, speed: 0, velocity: 0 })
        await game.run(300)
        expect(await motion(), `motion in ${name} after a while`).toEqual(start)
    }
    const speedUp = async () => {
        await setUp(game)
        await game.aim(100, 500)
        await game.page.keyboard.down('KeyW')
        await game.run(2100)
        const { hull, turret } = await turretOf(game)
        expect(Math.abs(difference(turret, hull))).toBeGreaterThan(170)
        expect((await motion()).velocity).toBeCloseTo(60, 5)
    }
    await speedUp()
    await enter(secondRoom)
    await speedUp()
    await enter(firstRoom)
    await speedUp()
    await enter(secondRoom)
})
