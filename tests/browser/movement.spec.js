const { test, expect, firstRoom, rule } = require('./game')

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
    closeExits()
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

test('the ring fills within 2 degrees of the aim', async ({ game }) => {
    await game.start('Claymore')
    await setUp(game)
    // Slow enough for several frames on both sides of the limit.
    await game.page.evaluate(() => {
        const [player] = room().players
        Object.defineProperty(player.tank, 'turretAngularSpeed', { value: 15 })
        player._turretSprite.setAngle(80)
        window.frames = []
        room().events.on('postupdate', () => frames.push({ turret: player.angle + player._turretSprite.angle, filled: player._turretRingCircle.isFilled }))
    })
    await game.aim(900, 800)
    await game.run(1000)
    const frames = await game.page.evaluate(() => frames)
    const off = frames.map(({ turret, filled }) => ({ degrees: 90 - turret, filled }))
    for(const [filled, low, high] of [[true, 1.5, 2], [false, 2, 2.5]])
        expect(off.some(f => f.degrees > low && f.degrees < high && f.filled === filled), `${filled ? 'filled' : 'hollow'} close to the limit`).toBe(true)
    for(const { degrees, filled } of off.filter(f => Math.abs(f.degrees - 2) > 0.01))
        expect(filled, `${degrees} degrees off`).toBe(degrees < 2)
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
        await game.page.evaluate(() => { room().inputOf = () => undefined })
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

test('a tank slides along walls, slower at a steep angle, and loses its momentum head-on', async ({ game }) => {
    await game.start('Wasp')
    await setUp(game)
    await record(game)
    const { maxSpeed, acceleration } = await valuesOf(game)

    // The top and the left wall in both directions. At 30 degrees the tank arrives with full speed.
    for(const [x, y, angle] of [[300, 110, -30], [900, 110, -150], [110, 200, 120], [110, 700, -120]]) {
        await placeTank(game, x, y, angle)
        const steps = (await drive(game, ['KeyW'], 4000)).slice(60)
        const hit = steps.findIndex(s => Math.min(s.x, s.y) < 54.01), sliding = steps.slice(hit + 1)
        expect(hit).toBeGreaterThan(0)
        expect(Math.min(...steps.map(s => s.speed)), `speed at ${angle} degrees`).toBe(maxSpeed)
        const expected = maxSpeed * Math.cos(Math.PI / 6) / 60
        for(let i = 1; i < sliding.length; i++)
            expect(way(sliding[i], sliding[i - 1]), `sliding at ${angle} degrees, step ${i}`).toBeCloseTo(expected, 3)
        expect(way(sliding[0], lastOf(sliding)), 'several tiles').toBeGreaterThan(4 * 32)
    }

    // From 60 degrees on the wall limits the speed, but to no less than half.
    for(const degrees of [59, 61, 75, 90]) {
        await placeTank(game, 600, 110, -degrees)
        const steps = (await drive(game, ['KeyW'], 2500)).slice(-31), cosine = Math.cos(degrees * Math.PI / 180)
        const expected = maxSpeed * Math.min(1, Math.max(0.5, 2 * cosine))
        expect(lastOf(steps).y, `${degrees} degrees: at the wall`).toBeCloseTo(54, 3)
        for(const { speed } of steps)
            expect(Math.abs(speed / expected - 1), `${degrees} degrees: ${speed} instead of ${expected} px/s`).toBeLessThan(0.1)
        // 30 steps are half a second.
        expect(Math.abs(way(steps[0], lastOf(steps)) * 2 - expected * cosine), `${degrees} degrees: way along the wall`).toBeLessThan(0.1 * expected * cosine + 0.01)
    }

    // Head-on, then in reverse: from 0.
    await placeTank(game, 600, 200, -90)
    const headOn = await drive(game, ['KeyW'], 2500)
    expect(Math.max(...headOn.map(s => s.speed))).toBe(maxSpeed)
    expect(lastOf(headOn).y).toBeCloseTo(54, 3)
    expectChange('reverse from the wall', await drive(game, ['KeyS'], 1000), 0, -0.6 * maxSpeed, acceleration)
    // Letting go at the wall costs all of the speed as well.
    await placeTank(game, 600, 110, -90)
    await drive(game, ['KeyW'], 1500)
    expect(lastOf(await drive(game, [], 50)).speed).toBe(0)
})

for(const [tank, limits] of [['Claymore', [0.4, 0.3, 0.5, 1.8]], ['Wasp', [0.3, 0.2, 0.35, 1.2]]])
    test(`the ${tank} gets past the end of a wall and around a tank`, rule, async ({ game }) => {
        await game.start(tank)
        await setUp(game)
        await record(game)
        // The wall begins at (448, 544), so the body of 44 px touches it at x = 426 and is free above y = 522.
        for(const [i, [overlap, heading]] of [[8, 30], [1, 12], [2, 12], [4, 5]].entries()) {
            await placeTank(game, 300, 522 + overlap + 126 * Math.tan(heading * Math.PI / 180), -heading)
            const steps = await drive(game, ['KeyW'], 5000), what = `${overlap} px at ${heading} degrees`
            const contact = steps.findIndex(s => s.x > 425.99), past = steps.findIndex(s => s.x > 427)
            expect(steps[contact].y, `${what}: touches the wall`).toBeGreaterThan(522)
            expect(past, `${what}: gets past`).toBeGreaterThan(-1)
            expect((past - contact) / 60, `${what}: seconds at the wall`).toBeLessThanOrEqual(limits[i])
        }

        // 10 px off the centre of a standing tank.
        await game.page.evaluate(() => { addTeammate('Broadsword', 1000, 510, 0) })
        await placeTank(game, 850, 500, 0)
        const steps = await drive(game, ['KeyW'], 7000)
        const contact = steps.findIndex(s => Math.hypot(s.x - 1000, s.y - 510) < 48), beside = steps.findIndex(s => s.x >= 1000)
        expect(contact).toBeGreaterThan(-1)
        expect(beside).toBeGreaterThan(-1)
        expect((beside - contact) / 60, 'seconds around the tank').toBeLessThanOrEqual(3.5)
    })

test('the body of every tank reaches 22 px to all sides, however it stands', rule, async ({ game }) => {
    for(const tank of ['Claymore', 'Wasp']) {
        await game.start(tank)
        await setUp(game)
        await record(game)
        // Walls of 32 px all around a room of 1920 x 1024. Behind the exits is a wall as well.
        for(const [x, y, angle, wall] of [[600, 150, -90, { y: 54 }], [150, 500, 180, { x: 54 }], [900, 890, 90, { y: 970 }], [1780, 600, 0, { x: 1866 }]]) {
            await placeTank(game, x, y, angle)
            const [axis, expected] = Object.entries(wall)[0], stop = lastOf(await drive(game, ['KeyW'], 4000))
            expect(stop[axis], `${tank} at ${angle} degrees`).toBeCloseTo(expected, 3)
            const turned = lastOf(await drive(game, ['KeyD'], 1500))
            expect([turned.x, turned.y], `${tank} turns at ${angle} degrees`).toEqual([stop.x, stop.y])
        }
        // Into the corner, and a full turn there.
        await placeTank(game, 80, 80, -135)
        const corner = lastOf(await drive(game, ['KeyW'], 2500))
        expect([corner.x, corner.y].map(v => Math.round(v * 1000) / 1000), `${tank} in the corner`).toEqual([54, 54])
        const turned = await drive(game, ['KeyD'], 6500)
        expect(turned.every(s => s.x === corner.x && s.y === corner.y), `${tank} turns in the corner`).toBe(true)
    }
})

test('passages of 32, 64 and 96 px', rule, async ({ game }) => {
    await game.start('Wasp')
    await setUp(game)
    await record(game)
    // Two blocks in the middle of the room, 10 tiles long, with a passage from left to right that begins at y = 480.
    const passage = tiles => game.page.evaluate(tiles => {
        const { collisionLayer: layer } = room(), wall = layer.getTileAt(0, 0).index
        for(let row = 12; row < 21; row++)
            for(let column = 24; column < 34; column++)
                if(row >= 15 && row < 15 + tiles) layer.removeTileAt(column, row)
                else layer.putTileAt(wall, column, row)
    }, tiles)
    const through = async (y, angle = 0) => {
        await placeTank(game, 700, y, angle)
        return drive(game, ['KeyW'], 7000)
    }
    const backOut = async what => {
        const { x } = lastOf(await drive(game, ['KeyS'], 9000))
        expect(x, `${what}: back out`).toBeLessThan(740)
    }

    await passage(1)
    for(const [y, angle] of [[496, 0], [490, 3], [500, -3]])
        expect(lastOf(await through(y, angle)).x, 'a gap of 32 px').toBeLessThanOrEqual(746.001)

    await passage(2)
    expect(lastOf(await through(512)).x, 'an empty passage of 64 px').toBeGreaterThan(1090)
    await game.page.evaluate(() => { window.mate = addTeammate('Hornet', 950, 502, 0) })
    // A passage of 64 px leaves room for 20 px sideways.
    for(const [mateY, y] of [[512, 512], [502, 522], [522, 502]]) {
        await game.page.evaluate(y => place(mate, 950, y), mateY)
        expect(lastOf(await through(y)).x, `64 px, the other one at ${mateY}`).toBeLessThan(950)
        await backOut('64 px')
    }

    await passage(3)
    for(const [mateY, y, passes] of [[502, 554, true], [554, 502, true], [528, 554, false], [528, 502, false]]) {
        await game.page.evaluate(y => place(mate, 950, y), mateY)
        const { x } = lastOf(await through(y)), what = `96 px, the other one at ${mateY}`
        if(passes) expect(x, what).toBeGreaterThan(1090)
        else {
            expect(x, what).toBeLessThan(950)
            await backOut(what)
        }
    }
})

test('player tanks block each other', rule, async ({ game }) => {
    await game.start('Wasp')
    await setUp(game)
    await record(game)
    await game.page.evaluate(() => { window.mate = addTeammate('Hornet', 1000, 500, 180) })
    const { maxSpeed } = await valuesOf(game)
    await placeTank(game, 800, 500, 0)
    const distances = steps => steps.map(s => Math.hypot(s.x - 1000, s.y - 500))
    const closest = Math.min(...distances(await drive(game, ['KeyW'], 3500)))
    expect(closest).toBeGreaterThan(42)
    expect(closest).toBeLessThan(48)
    expect(await game.page.evaluate(() => [mate.body.center.x, mate.body.center.y]), 'nobody is pushed').toEqual([1000, 500])
    const leaving = distances(await drive(game, ['KeyS'], 1500))
    expect(lastOf(leaving) - leaving[0], 'leaving').toBeGreaterThan(0.6 * maxSpeed)

    // Several steps per frame, as with a low frame rate. The positions of the tanks themselves are then behind their bodies.
    await game.page.evaluate(() => room().physics.world.setFPS(180))
    await placeTank(game, 900, 500, 0)
    const often = distances(await drive(game, ['KeyW'], 1500)), touching = often.find(d => d < 48)
    expect(touching).toBeGreaterThan(42)
    expect(Math.min(...often), 'no closer after the first contact').toBeCloseTo(touching, 6)
})

for(const tank of ['Claymore', 'Wasp'])
    test(`next to a wall the ${tank} does not get through a tank`, rule, async ({ game }) => {
        await game.start(tank)
        // Leaves the enemy that is given, standing still. The tank pushes for a while and then stands still as well.
        const push = async (name, enemy, [x, y, angle]) => {
            await game.page.evaluate(([x, y]) => place(room().enemies[0], x, y), enemy)
            await placeTank(game, x, y, angle)
            const steps = await drive(game, ['KeyW'], 5000), closest = Math.min(...steps.map(s => s.distance))
            expect(closest, `${name} at ${angle} degrees: distance`).toBeGreaterThan(42)
            expect(closest, `${name} at ${angle} degrees: contact`).toBeLessThan(48)
            expect(steps.slice(-60).every(s => s.x === lastOf(steps).x && s.y === lastOf(steps).y), `${name} at ${angle} degrees: no trembling`).toBe(true)
            // R7: taking a movement back counts like hitting an obstacle head-on. One step of acceleration comes on top.
            const { maxSpeed, acceleration } = await valuesOf(game)
            expect(lastOf(steps).speed, `${name} at ${angle} degrees: speed`).toBeLessThanOrEqual(maxSpeed / 2 + acceleration / 60 + 0.01)
        }
        const prepare = async () => {
            await game.page.evaluate(() => { closeExits(); keepOneEnemy() })
            await record(game)
        }

        // The top wall of the first room, with a gap that is too small for the tank.
        await prepare()
        for(const angle of [0, -20])
            await push('long wall', [700, 100], [600, 66, angle])

        // A passage of 96 px that begins at y = 128.
        await game.switchRoom('Campaign_01_Room_006')
        await prepare()
        for(const angle of [85, 70, 45, 110])
            await push('passage', [432, 192], [432, 108, angle])

        // Backwards out of the passage, also from inside the other tank at the wall and from the same spot.
        for(const [x, y] of [[432, 136], [416, 180], [416, 192], [432, 192]]) {
            await placeTank(game, x, y, 70)
            expect(lastOf(await drive(game, ['KeyS'], 3000)).distance, `leaving from ${x}, ${y}`).toBeGreaterThan(70)
        }
    })

test('tanks in contact get no closer and can always leave', async ({ game }) => {
    await game.start('Wasp')
    await game.page.evaluate(() => {
        closeExits()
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
        expect(closest(steps), `${what}: distance`).toBeGreaterThan(42)
        expect(closest(steps), `${what}: contact`).toBeLessThan(48)
        const before = lastOf(steps)
        const leaving = await drive(game, ['KeyS'], 1500)
        expect(before.x - lastOf(leaving).x, `${what}: leaving`).toBeGreaterThan(0.6 * maxSpeed)
        if(!charges) expect(lastOf(leaving).distance).toBeGreaterThan(80)
    }

    // Touching it at the edge, the tank slides past.
    await setTanks(200, 45)
    const past = await drive(game, ['KeyW'], 4000)
    expect(closest(past)).toBeGreaterThan(42)
    expect(closest(past)).toBeLessThan(48)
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
