const { test, expect, firstRoom, rule } = require('./game')

/**
 * A Bumblebee at 600, 500 that faces right, in the free part of the room. Enemies are placed with `fighters`, none of them moves or fires.
 * `salvos` has the missiles of every trigger, `hits` whom they have hit.
 */
async function setUp(game) {
    await game.page.evaluate(async () => {
        const { EnemyTemplates } = await import('/entities/templates/Enemies.ts')
        const r = room()
        closeExits()
        r.enemies.slice().forEach(e => e.kill())
        ;[window.bumblebee] = r.players
        window.launcher = bumblebee.tank.triggeredEquipmentGroup(0)[0][0]
        window.generator = bumblebee.barrier.generator
        place(bumblebee, 600, 500)
        bumblebee.setAngle(0)
        window.salvos = []
        window.hits = []
        const { projectile } = launcher, instantiate = projectile.instantiate
        projectile.instantiate = function(scene, launch) {
            const shot = instantiate.call(this, scene, launch), { hit } = shot
            shot.hit = function(tank, ...args) { hits.push(tank); return hit.call(shot, tank, ...args) }
            if(salvos.at(-1)?.[0]._launch.salvo !== launch.salvo) salvos.push([])
            salvos.at(-1).push(shot)
            return shot
        }
        window.fighters = (...places) => places.map(([x, y]) => {
            r.createEnemy(x, y, 180, EnemyTemplates.light_fighter)
            const enemy = r.enemies.at(-1)
            enemy._ai.compute = () => ({ desiredAngle: 180, desiredVelocity: { x: 0, y: 0 }, equipmentTriggers: [], route: [] })
            return enemy
        })
        /** How many missiles of the last salvo have chosen each of them. */
        window.chosen = tanks => tanks.map(tank => salvos.at(-1).filter(shot => shot._target === tank).length)
    })
    await game.page.mouse.move(1500, 500)
    await game.run(50)
}

/** Presses the left button once with a launcher that is ready, and waits. */
async function fire(game, ms = 3000) {
    await game.page.evaluate(() => { launcher.lastUsedAt = -1e6 })
    await game.page.mouse.down()
    await game.run(50)
    await game.page.mouse.up()
    await game.run(ms - 50)
}

const shotsInRoom = game => game.page.evaluate(() => room().colliders.allProjectiles.length)
const emitters = game => game.page.evaluate(() => room().children.list.filter(c => c.type === 'ParticleEmitter').length)

test('one press fires twelve missiles in a fan that follows the turret', async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    expect(await game.page.evaluate(() => [bumblebee.tank.triggeredEquipmentGroup(0).length, launcher.modelName, launcher.ammo.current])).toEqual([1, 'Swarm 12', 24])
    await game.page.evaluate(() => {
        window.started = []
        const { projectile } = launcher, { instantiate } = projectile
        projectile.instantiate = function(...args) {
            const shot = instantiate.apply(this, args), { width, height } = shot.body
            started.push({ at: room().time.now, beside: shot._launch.direction - bumblebee.angle - bumblebee.turretAngle, size: [width, height, shot.displayWidth, shot.displayHeight].map(n => Math.round(n * 1000) / 1000) })
            return shot
        }
    })
    // Held, so that the second salvo follows as soon as possible.
    await game.page.mouse.down()
    await game.run(300)
    await game.aim(600, 900)
    await game.run(6400)
    await game.page.mouse.up()
    const started = await game.page.evaluate(() => started)
    expect(started.length).toBeGreaterThan(12)
    const salvo = started.slice(0, 12), beside = salvo.map(shot => shot.beside)
    expect(Math.abs(salvo[11].at - salvo[0].at - 660)).toBeLessThanOrEqual(40)
    expect(Math.abs(started[12].at - salvo[0].at - 6000)).toBeLessThanOrEqual(40)
    // The last ones have left while the turret was turning.
    expect(Math.max(...beside.map(Math.abs))).toBeLessThanOrEqual(25)
    expect(Math.max(...beside) - Math.min(...beside)).toBeGreaterThan(25)
    expect(salvo.map(shot => shot.size)).toEqual(Array(12).fill([14, 7, 14, 7]))
    expect(await game.page.evaluate(() => [launcher.ammo.current, salvos[0][0]._launch.direction > 40, salvos[0][11]._launch.direction > 25])).toEqual([22, false, true])
})

test('a salvo destroys a single light fighter', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    for(const distance of [350, 150]) {
        await game.page.evaluate(distance => { hits.length = 0; [window.fighter] = fighters([600 + distance, 500]); toughen(fighter) }, distance)
        await fire(game)
        expect(await game.page.evaluate(() => hits.filter(tank => tank === fighter).length), `hits at ${distance} px`).toBeGreaterThanOrEqual(10)
        await game.page.evaluate(distance => { fighter.kill(); [window.fighter] = fighters([600 + distance, 500]); bumblebee.heat = 0 }, distance)
        await fire(game)
        expect(await game.page.evaluate(() => fighter.active), `at ${distance} px`).toBe(false)
        await game.page.evaluate(() => { bumblebee.heat = 0 })
    }
})

test('a salvo shares out the enemies that it sees', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    // One is much closer, so its missiles have hit before the last ones choose.
    const places = [[720, 500], [1100, 350], [1100, 650], [1150, 500]]
    for(const count of [2, 3, 4]) {
        const result = await game.page.evaluate(places => { hits.length = 0; bumblebee.heat = 0; window.tanks = fighters(...places); tanks.forEach(toughen) }, places.slice(0, count))
            .then(() => fire(game, 1050))
            .then(() => game.page.evaluate(() => ({ chosen: chosen(tanks), hits: hits.length })))
        expect(result.chosen, `${count} in sight`).toEqual(Array(count).fill(12 / count))
        expect(result.hits, 'some have hit already').toBeGreaterThan(0)
        await game.run(2500)
        await game.page.evaluate(() => tanks.forEach(tank => tank.kill()))
    }
})

test('a salvo spares enemies behind walls and teammates, but hits who is in the way', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    // Enemies that no point of the way of the missiles can see, although they are in range.
    const hidden = await game.page.evaluate(() => {
        const { los } = room().playerProviderCollection, way = []
        for(let x = 600; x <= 1400; x += 50) for(let y = 200; y <= 800; y += 50) way.push({ x, y })
        for(let x = 200; x < 2000; x += 40) for(let y = 1050; y < 1400; y += 40)
            if(Math.hypot(x - 700, y - 500) < 900 && way.every(from => !los.seesPoint(from, { x, y }) && !los.seesPoint({ x, y }, from))) return [x, y]
    })
    expect(hidden).toBeDefined()
    await game.page.evaluate(hidden => { window.tanks = fighters([1000, 500], hidden); tanks.forEach(toughen) }, hidden)
    await fire(game, 1000)
    expect(await game.page.evaluate(() => chosen(tanks))).toEqual([12, 0])
    await game.run(2000)

    // One in sight that is too far away gets none either (QA-07-r1-1).
    await game.page.evaluate(() => { tanks.forEach(tank => tank.kill()); bumblebee.heat = 0; window.tanks = fighters([900, 500], [1450, 450]); tanks.forEach(toughen) })
    await fire(game, 1000)
    expect(await game.page.evaluate(() => [chosen(tanks), tanks[1].visible])).toEqual([[12, 0], true])
    await game.run(2000)

    // A teammate alone is no target. One in front of the enemy gets what is meant for it.
    await game.page.evaluate(() => {
        tanks.forEach(tank => tank.kill())
        window.mate = addTeammate('Claymore', 1100, 800, 180)
        toughen(mate)
        bumblebee.heat = hits.length = 0
    })
    await fire(game)
    expect(await game.page.evaluate(() => [chosen([mate]), salvos.at(-1).length])).toEqual([[0], 12])
    await game.page.evaluate(() => {
        place(mate, 850, 500)
        bumblebee.heat = hits.length = 0
        window.tanks = fighters([1000, 500])
        toughen(tanks[0])
    })
    await fire(game)
    expect(await game.page.evaluate(() => [chosen([tanks[0], mate]), hits.filter(tank => tank === mate).length > 0])).toEqual([[12, 0], true])
})

test('missiles turn to another enemy when theirs is destroyed, and fly on without any', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    await game.page.evaluate(() => { window.tanks = fighters([1200, 400], [1200, 600]); tanks.forEach(toughen) })
    await fire(game, 1000)
    expect(await game.page.evaluate(() => [chosen(tanks), hits.length])).toEqual([[6, 6], 0])
    await game.page.evaluate(() => tanks[0].kill())
    await game.run(50)
    expect(await game.page.evaluate(() => chosen(tanks))).toEqual([0, 12])
    await game.run(2000)
    expect(await game.page.evaluate(() => hits.filter(tank => tank === tanks[1]).length)).toBeGreaterThanOrEqual(10)

    await game.page.evaluate(() => { tanks[1].kill(); bumblebee.heat = 0 })
    await fire(game, 1000)
    const directions = () => game.page.evaluate(() => salvos.at(-1).map(shot => shot._flight.direction))
    const before = await directions()
    await game.run(300)
    expect(await directions()).toEqual(before)
    await game.run(3000)
    expect(await shotsInRoom(game)).toBe(0)
})

test('a swarm shares the heat with the barrier', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    await game.page.evaluate(() => {
        const { stop } = bumblebee.barrier
        window.stopped = 0
        bumblebee.barrier.stop = function(...args) { stopped++; return stop.apply(this, args) }
        // Exactly this heat when the trigger is asked, after the cooling of the frame.
        const { handleTriggers } = bumblebee
        bumblebee.handleTriggers = function(triggers, ...args) {
            const before = window.heatAtTrigger
            if(triggers[0] !== 'held' || before === undefined) return handleTriggers.call(this, triggers, ...args)
            window.heatAtTrigger = undefined
            this.heat = before
            handleTriggers.call(this, triggers, ...args)
            window.heatAfter = this.heat
        }
    })
    const isUp = () => game.page.evaluate(() => generator.isUp)
    for(const [heat, after, up, missiles] of [[30, 70, true, 12], [78, 118, true, 12], [80, 120, false, 12], [81, 81, true, 0]]) {
        await game.page.evaluate(() => { bumblebee.heat = salvos.length = hits.length = 0; [window.fighter] = fighters([950, 500]); toughen(fighter) })
        await game.page.mouse.down({ button: 'right' })
        await game.run(100)
        expect(await isUp()).toBe(true)
        await game.page.evaluate(heat => { window.heatAtTrigger = heat }, heat)
        await fire(game, 100)
        expect(await game.page.evaluate(() => heatAfter), `heat after ${heat}`).toBeCloseTo(after, 5)
        expect(await isUp(), `barrier after ${heat}`).toBe(up)
        await game.page.evaluate(() => { bumblebee.heat = Math.min(bumblebee.heat, 60) })
        await game.run(2500)
        expect(await game.page.evaluate(() => [salvos.flat().length, hits.length, stopped]), `missiles at ${heat}`).toEqual([missiles, missiles, 0])
        await game.page.mouse.up({ button: 'right' })
        await game.page.evaluate(() => { fighter.kill() })
        await game.run(100)
    }
})

test('a salvo ends with a room change and with the tank, and leaves neither missiles nor flames', async ({ game }) => {
    await game.startTeam('Claymore', 'Bumblebee')
    await game.page.evaluate(() => {
        closeExits()
        room().enemies.slice().forEach(e => e.kill())
        window.bumblebee = room().players.find(p => p.playerNumber === 1)
        window.launcher = bumblebee.tank.triggeredEquipmentGroup(0)[0][0]
        place(bumblebee, 600, 500)
        bumblebee.setAngle(0)
        window.first = room()
    })
    await game.run(1500)
    const fireSome = async () => {
        await game.page.evaluate(() => { launcher.lastUsedAt = -1e6; bumblebee.heat = 0 })
        await game.pads.button(0, 'RT', 1)
        await game.run(50)
        await game.pads.button(0, 'RT', 0)
        await game.run(400)
        expect(await shotsInRoom(game)).toBeGreaterThan(4)
        expect(await emitters(game), 'the first engines run').toBeGreaterThan(1)
    }
    await fireSome()
    await game.page.evaluate(() => room().switchScene('Campaign_01_Room_002'))
    await game.runUntilActive('Campaign_01_Room_002')
    await game.page.evaluate(() => { closeExits(); room().enemies.slice().forEach(e => e.kill()) })
    await game.run(1500)
    expect([await shotsInRoom(game), await emitters(game)]).toEqual([0, 0])
    await game.page.evaluate(() => room().switchScene('Campaign_01_Room_001'))
    await game.runUntilActive(firstRoom)
    await game.page.evaluate(() => { closeExits(); window.bumblebee = room().players.find(p => p.playerNumber === 1); place(bumblebee, 600, 500); bumblebee.setAngle(0) })
    await game.run(1500)
    expect([await shotsInRoom(game), await emitters(game)]).toEqual([0, 0])

    await fireSome()
    await game.page.evaluate(() => bumblebee.kill())
    const left = await shotsInRoom(game)
    await game.run(100)
    expect(await shotsInRoom(game)).toBeLessThanOrEqual(left)
    // Longer than the slowest flight and the last explosion.
    await game.run(4000)
    expect([await shotsInRoom(game), await emitters(game)]).toEqual([0, 0])
})
