const { test, expect, firstRoom, rule } = require('./game')

const secondRoom = 'Campaign_01_Room_002'

/**
 * Puts the carrier (a Bumblebee) at 1000, 500 with the hull at 0 degrees and nobody else around, and adds helpers:
 * `bolt` lets a bolt fly at a target, `outcome` tells what has become of it, `stops` has the heat of each stopped shot.
 */
async function setUp(game, playerNumber = 0) {
    await game.page.evaluate(async playerNumber => {
        window.projectiles = await import('/entities/templates/Projectiles.ts')
        closeExits()
        const r = room()
        r.enemies.slice().forEach(e => e.kill())
        window.carrier = r.players.find(p => p.playerNumber === playerNumber)
        window.generator = game.registry.get('team')[playerNumber].barrier.generator
        carrier.setAngle(0)
        place(carrier, 1000, 500)
        toughen(carrier)
        carrier.shields = 0
        window.stops = []
        const { stop } = carrier.barrier
        carrier.barrier.stop = function(shot, ...args) {
            const before = carrier.heat
            stop.call(this, shot, ...args)
            stops.push(carrier.heat - before)
            shot.outcome = 'stopped'
        }
        /** Notes in the shot itself which tank it hits. */
        window.watch = shot => {
            const { hit } = shot
            shot.hit = function(tank, ...args) { shot.outcome = tank; return hit.call(shot, tank, ...args) }
            return shot
        }
        /** Seen from the target, the bolt comes from the given direction. */
        window.bolt = (target, from, { distance = 300, by = 'enemies', beside = 0 } = {}) => {
            const radians = from * Math.PI / 180, isPlayer = by === 'players', { x, y } = target
            return watch(projectiles.LightLaser.instantiate(r, {
                position: { x: x + Math.cos(radians) * distance, y: y + Math.sin(radians) * distance + beside }, direction: from + 180, owner: { team: isPlayer ? 1 : 3, name: 'somebody' },
                providers: isPlayer ? r.playerProviderCollection : r.enemyProviderCollection,
                colliderFunc: isPlayer ? r.colliders.addPlayerProjectileFunc : r.colliders.addEnemyProjectileFunc,
                salvo: []
            }))
        }
        window.outcome = ({ outcome = 'nothing' }) => outcome === carrier ? 'carrier' : outcome === window.mate ? 'mate' : outcome
    }, playerNumber)
    // The mouse has to be somewhere, and the trigger is silent until it has been seen released.
    await game.page.mouse.move(1500, 500)
    await game.run(50)
}

const raise = async game => {
    await game.page.mouse.down({ button: 'right' })
    await game.run(50)
}
const letGo = async game => {
    await game.page.mouse.up({ button: 'right' })
    await game.run(50)
}
const state = game => game.page.evaluate(() => ({ isUp: generator.isUp, heat: carrier.heat }))
const isUp = async game => (await state(game)).isUp
const setHeat = (game, heat) => game.page.evaluate(heat => { carrier.heat = heat }, heat)
/** Lets a bolt fly at the carrier and tells what has become of it. */
const outcomeOfBolt = async (game, from = 0) => {
    await game.page.evaluate(from => { window.shot = bolt(carrier, from) }, from)
    await game.run(1000)
    return game.page.evaluate(() => outcome(shot))
}

test('holding the right mouse button raises the barrier and builds up heat', async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    expect(await game.page.evaluate(() => [carrier.shieldValue.max, game.registry.get('team')[0].tank.allEquipment.filter(e => e.maxShields).length])).toEqual([100, 1])
    const line = () => game.page.evaluate(() => {
        const { sign, line } = carrier.barrier
        return sign.visible && { x: sign.x, y: sign.y, angle: sign.angle, width: line.width, height: line.height, color: line.fillColor }
    })
    // The left button fires the missiles.
    await game.page.mouse.down()
    await game.run(500)
    expect([await isUp(game), await line()]).toEqual([false, false])
    await game.page.mouse.up()

    // Frame by frame, because it already gets warmer in the next one.
    await setHeat(game, 0)
    await game.page.evaluate(() => { window.frames = []; room().events.on('postupdate', () => frames.push([generator.isUp, carrier.heat, room().time.now])) })
    await game.page.mouse.down({ button: 'right' })
    await game.run(5000)
    const [start, end] = await game.page.evaluate(() => [frames.find(([isUp]) => isUp), frames[frames.length - 1]])
    expect(start[1]).toBeCloseTo(15, 5)
    expect(Math.abs(end[1] - 15 - 7 * (end[2] - start[2]) / 1000)).toBeLessThan(0.5)
    expect(Math.abs(end[1] - 50)).toBeLessThan(1)
    expect(await line()).toEqual({ x: 1060, y: 500, angle: 0, width: 5, height: 160, color: await game.page.evaluate(() => carrier._turretRingCircle.fillColor) })

    await game.page.mouse.up({ button: 'right' })
    await game.run(20)
    expect([await isUp(game), await line()]).toEqual([false, false])
    const before = (await state(game)).heat
    await game.run(1000)
    expect(Math.abs(before - (await state(game)).heat - 18)).toBeLessThan(1)

    // Too hot: holding on does not raise it later.
    await setHeat(game, 115)
    await game.page.mouse.down({ button: 'right' })
    for(let i = 0; i < 20; i++) {
        await game.run(100)
        expect(await isUp(game), `${i / 10} s`).toBe(false)
    }
    await letGo(game)
    await raise(game)
    expect(await isUp(game)).toBe(true)
})

test('only LT raises the barrier with a gamepad', rule, async ({ game }) => {
    await game.startTeam('Claymore', 'Bumblebee')
    await setUp(game, 1)
    for(const button of ['A', 'B', 'X', 'Y', 'LB', 'RB', 'RT', 'LT']) {
        await game.pads.button(0, button, 1)
        await game.run(50)
        expect(await isUp(game), button).toBe(button === 'LT')
        await game.pads.button(0, button, 0)
        await game.run(50)
        expect(await isUp(game), `${button} released`).toBe(false)
    }
    // The other player's trigger does nothing for it.
    await raise(game)
    expect(await isUp(game)).toBe(false)
})

test('the barrier stops bolts from the front', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    await raise(game)
    const directions = [0, 45, -45, 60, -60, 90, 180]
    for(const hull of [0, 30, 45, 170]) {
        await game.page.evaluate(([hull, directions]) => {
            carrier.setAngle(hull)
            carrier.heat = stops.length = 0
            window.bolts = directions.map(from => bolt(carrier, hull + from))
        }, [hull, directions])
        await game.run(1000)
        const { outcomes, heat } = await game.page.evaluate(() => ({ outcomes: bolts.map(outcome), heat: stops }))
        expect(outcomes, `hull at ${hull}`).toEqual(['stopped', 'stopped', 'stopped', 'carrier', 'carrier', 'carrier', 'carrier'])
        expect(heat.map(h => +h.toFixed(5))).toEqual([6, 6, 6])
    }
    // Without the barrier the same bolt hits.
    await letGo(game)
    expect(await outcomeOfBolt(game, 170)).toBe('carrier')
})

test('the barrier stops shots that it is driven or turned into', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    await raise(game)
    for(const [key, x, y] of [['KeyW', 1066, 500], ['KeyD', 1063, 430]]) {
        await game.page.evaluate(([x, y]) => {
            carrier.setAngle(0)
            carrier._speed = 0
            place(carrier, 1000, 500)
            window.shot = bolt({ x, y }, 0, { distance: 0 })
            // It hangs in the air.
            shot.setVelocity(0, 0)
            shot._flight = { ...shot._flight, speed: 0 }
        }, [x, y])
        await game.run(50)
        expect(await game.page.evaluate(() => outcome(shot)), key).toBe('nothing')
        await game.hold(key, 700)
        expect(await game.page.evaluate(() => outcome(shot)), key).toBe('stopped')
    }
})

test('the barrier covers a teammate behind it, unless the tank reaches through', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    await game.page.evaluate(() => { window.mate = addTeammate('Broadsword', 900, 500, 0); toughen(mate) })
    await raise(game)
    const shootAtMate = async (x, y, directions) => {
        await game.page.evaluate(([x, y, directions]) => {
            place(mate, x, y)
            carrier.heat = 0
            window.bolts = directions.map(from => bolt(mate, from))
        }, [x, y, directions])
        await game.run(1000)
        return game.page.evaluate(() => bolts.map(outcome))
    }
    expect(await shootAtMate(900, 500, [0, 20, -20, 35, -35])).toEqual(['stopped', 'stopped', 'stopped', 'mate', 'mate'])
    // The line is at x = 1060.
    expect(await shootAtMate(1010, 560, [0])).toEqual(['stopped'])
    expect(await shootAtMate(1030, 560, [0])).toEqual(['stopped'])
    expect(await shootAtMate(1040, 560, [0])).toEqual(['mate'])
})

test('the team shoots out through the barrier', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    await raise(game)
    const salvo = await game.page.evaluate(() => {
        window.mate = addTeammate('Claymore', 900, 560, 0)
        const { playerProjectiles } = room().colliders, { add } = playerProjectiles
        window.shots = []
        playerProjectiles.add = function(shot, ...args) { shots.push(watch(shot)); return add.call(this, shot, ...args) }
        room().events.on('postupdate', () => shots.forEach(s => { s.furthest = Math.max(s.furthest ?? 0, s.active ? s.x : 0) }))
        const [[weapon]] = mate.tank.triggeredEquipmentGroup(0)
        weapon.lastUsedAt = -1e6
        mate.triggerEquipmentGroup(mate.tank.triggeredEquipmentGroup(0), room().time.now)
        return weapon.shotsPerTrigger
    })
    await game.run(1800)
    const result = () => game.page.evaluate(() => ({ passed: shots.filter(s => s.furthest > 1200).length, all: shots.length, outcomes: [...new Set(shots.map(outcome))], stops: stops.length }))
    expect(await result()).toEqual({ passed: 20, all: salvo, outcomes: ['nothing'], stops: 0 })

    await game.page.evaluate(() => { shots.length = 0; carrier.heat = 0 })
    await game.page.mouse.down()
    await game.run(100)
    await game.page.mouse.up()
    await game.run(2900)
    expect(await result()).toEqual({ passed: 12, all: 12, outcomes: ['nothing'], stops: 0 })
})

/** Places around a shooter: direction as seen from its line of fire, and distance. */
const around = (...directions) => directions.flatMap(direction => [46, 48.5, 56.5, 66].map(distance => [direction, distance]))
for(const [tank, shots, away] of [['Wasp', 3, around(90, 120, 150, 180, -90, -120, -150)], ['Bumblebee', 12, around(100, 140, 180, 220, 260)]])
    test(`a ${tank} that fires away from a teammate in contact does not hurt it`, rule, async ({ game }) => {
        await game.start('Bumblebee')
        await setUp(game)
        await game.page.evaluate(tank => {
            window.mate = addTeammate(tank, 1000, 700, 45)
            const { playerProjectiles } = room().colliders, { add } = playerProjectiles
            window.shots = []
            playerProjectiles.add = function(shot, ...args) { shots.push(watch(shot)); return add.call(this, shot, ...args) }
        }, tank)
        // Its ammunition is loaded a moment later.
        await game.run(50)
        const fireNextTo = async ([direction, distance]) => {
            await game.page.evaluate(([direction, distance]) => {
                const radians = (45 + direction) * Math.PI / 180, group = mate.tank.triggeredEquipmentGroup(0)
                shots.length = 0
                place(mate, 1000, 700)
                mate.setAngle(45)
                mate.heat = 0
                place(carrier, 1000 + Math.cos(radians) * distance, 700 + Math.sin(radians) * distance)
                group.forEach(([weapon]) => { weapon.lastUsedAt = -1e6 })
                mate.triggerEquipmentGroup(group, room().time.now)
            }, [direction, distance])
            // The salvo of a Bumblebee takes 0.7 s.
            await game.run(1200)
            return game.page.evaluate(() => shots.map(outcome))
        }
        for(const place of away)
            expect(await fireNextTo(place), `teammate at ${place}`).toEqual(Array(shots).fill('nothing'))
        // Whoever is in front is hit as before.
        expect(await fireNextTo([0, 46])).toEqual(Array(shots).fill('carrier'))
    })

test('a salvo of a teammate from the front costs a third of the heat', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    await raise(game)
    await game.page.evaluate(() => {
        window.mate = addTeammate('Claymore', 1200, 500, 180)
        window.hull = [hullOf(mate), hullOf(carrier)]
        const [[weapon]] = mate.tank.triggeredEquipmentGroup(0)
        weapon.lastUsedAt = -1e6
        mate.triggerEquipmentGroup(mate.tank.triggeredEquipmentGroup(0), room().time.now)
    })
    await game.run(1800)
    expect(await game.page.evaluate(() => stops.length)).toBe(20)
    expect(await game.page.evaluate(() => stops.reduce((a, b) => a + b))).toBeCloseTo(29.7, 5)
    expect(await game.page.evaluate(() => [hullOf(mate) - hull[0], hullOf(carrier) - hull[1]])).toEqual([0, 0])
})

test('the barrier collapses at the maximum heat, and only then', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    await raise(game)
    // Three bolts that reach the line in the same step: the first one is still stopped.
    await game.page.evaluate(() => {
        window.bolts = [-10, 0, 10].map(beside => bolt(carrier, 0, { distance: 200, beside }))
        const { stop } = carrier.barrier
        carrier.barrier.stop = function(...args) { carrier.heat = 117; stop.apply(this, args); window.collapsedAt = room().time.now }
        room().events.on('postupdate', () => { if(window.collapsedAt && carrier.heat <= 60) window.readyAt ??= room().time.now })
    })
    await game.run(1000)
    expect(await game.page.evaluate(() => bolts.map(outcome))).toEqual(['stopped', 'carrier', 'carrier'])
    expect(await isUp(game)).toBe(false)

    // Still held: it does not come back. Nor does a new press before it is ready.
    await setHeat(game, 100)
    await letGo(game)
    await setHeat(game, 70)
    await raise(game)
    expect(await isUp(game)).toBe(false)
    await setHeat(game, 55)
    await game.run(200)
    expect(await isUp(game), 'still held').toBe(false)
    await letGo(game)
    await setHeat(game, 55)
    await raise(game)
    expect(await isUp(game)).toBe(true)
})

test('after a collapse it takes 3.3 s until the barrier is ready', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    await raise(game)
    await setHeat(game, 119)
    await game.page.evaluate(() => {
        window.times = {}
        room().events.on('postupdate', () => {
            const { isCollapsed } = generator.barrier
            if(isCollapsed) times.collapsed ??= room().time.now
            else if(times.collapsed) times.ready ??= room().time.now
        })
    })
    await game.run(4000)
    const { collapsed, ready } = await game.page.evaluate(() => times)
    expect(Math.abs((ready - collapsed) / 1000 - 60 / 18)).toBeLessThan(0.05)
    expect(await isUp(game), 'still held').toBe(false)
})

test('the barrier stops neither tanks nor whoever is too close', rule, async ({ game }) => {
    await game.start('Bumblebee')
    const enemy = await game.page.evaluate(() => {
        // Survives the preparation, because it is not in the list of the room meanwhile.
        window.bulwark = room().enemies.find(e => e.hull.front.max === 450)
        room().enemies.splice(room().enemies.indexOf(bulwark), 1)
        return bulwark.equipment.length
    })
    expect(enemy).toBe(1)
    await setUp(game)
    await game.page.evaluate(() => {
        room().enemies.push(bulwark)
        bulwark._ai.compute = () => ({ desiredAngle: 180, desiredVelocity: { x: 0, y: 0 }, equipmentTriggers: [], route: [] })
        bulwark.setAngle(180)
        window.mate = addTeammate('Broadsword', 200, 850, 0)
        window.hurt = 0
        const { takeDamage } = carrier
        carrier.takeDamage = function(...args) { hurt++; return takeDamage.apply(this, args) }
    })
    await raise(game)
    const fire = async distance => {
        await game.page.evaluate(distance => {
            hurt = 0
            carrier.heat = 0
            place(bulwark, 1000 + distance, 500)
            bulwark.equipment[0].lastUsedAt = -1e6
            bulwark.fireWeapon(room().time.now, bulwark.equipment[0])
        }, distance)
        await game.run(800)
        return game.page.evaluate(() => hurt)
    }
    expect([await fire(46), await fire(200)]).toEqual([1, 0])

    // Both drive past the carrier, through one end of the line.
    const drive = async () => {
        await game.page.evaluate(() => {
            carrier.heat = 0
            place(bulwark, 1160, 430)
            bulwark._ai.compute = () => ({ desiredAngle: 180, desiredVelocity: { x: -60, y: 0 }, equipmentTriggers: [], route: [] })
            mate.setAngle(180)
            mate._speed = 0
            mate._input = { request: () => ({ throttle: 1, steering: 0, triggers: [] }) }
            place(mate, 1160, 570)
        })
        const positions = () => game.page.evaluate(() => [bulwark.x, mate.x])
        await game.run(500)
        const from = await positions()
        await game.run(2500)
        const to = await positions()
        // The line is at x = 1060.
        expect(Math.min(...from)).toBeGreaterThan(1070)
        expect(Math.max(...to)).toBeLessThan(1030)
        return to.map((x, i) => from[i] - x)
    }
    const through = await drive()
    expect(await isUp(game)).toBe(true)
    await letGo(game)
    const free = await drive()
    // Of about 150 px. Each measurement can be off by one step of the physics.
    through.forEach((way, i) => expect(Math.abs(way - free[i])).toBeLessThan(3))
})

test('enemies keep firing at a raised barrier', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await game.page.evaluate(() => {
        const [player] = room().players
        closeExits()
        const enemy = keepOneEnemy(true)
        toughen(player)
        place(enemy, 1000, 300)
        place(player, 700, 300)
        player.setAngle(0)
        window.counter = countShots(room().colliders.enemyProjectiles)
        window.hurt = 0
        const { takeDamage } = player
        player.takeDamage = function(...args) { hurt++; return takeDamage.apply(this, args) }
    })
    await game.page.mouse.move(1500, 300)
    await game.run(1500)
    const fight = async () => {
        await game.page.evaluate(() => { counter.shots = hurt = 0; room().players[0].heat = 0 })
        await game.run(4000)
        return game.page.evaluate(() => ({ shots: counter.shots, hurt }))
    }
    const open = await fight()
    await raise(game)
    // What was already behind the line may still hit.
    await game.run(500)
    const covered = await fight()
    expect(open.shots).toBeGreaterThan(4)
    expect(open.hurt).toBeGreaterThan(4)
    expect(Math.abs(covered.shots - open.shots)).toBeLessThanOrEqual(1)
    expect(covered.hurt).toBe(0)
})

for(const device of ['mouse', 'gamepad'])
    test(`the barrier is down after a room change, held with the ${device}`, rule, async ({ game }) => {
        const playerNumber = device === 'mouse' ? 0 : 1
        await (playerNumber ? game.startTeam('Claymore', 'Bumblebee') : game.start('Bumblebee'))
        await setUp(game, playerNumber)
        const hold = isHeld => playerNumber ? game.pads.button(0, 'LT', isHeld ? 1 : 0) : game.page.mouse[isHeld ? 'down' : 'up']({ button: 'right' })
        await game.page.evaluate(() => {
            window.stepsUp = 0
            // Runs in every step of the physics in which a barrier is up, also before the first update of a room.
            const proto = Object.getPrototypeOf(carrier.barrier), { nextStep } = proto
            proto.nextStep = function() { stepsUp++; return nextStep.call(this) }
        })
        const enter = async name => {
            await game.page.evaluate(name => { room().switchScene(name); window.stepsUp = 0 }, name)
            await game.runUntilActive(name)
            await game.page.evaluate(n => {
                room().enemies.slice().forEach(e => e.kill())
                closeExits()
                window.carrier = room().players.find(p => p.playerNumber === n)
            }, playerNumber)
        }
        // First visit, then return.
        for(const name of [secondRoom, firstRoom]) {
            await setHeat(game, 0)
            await hold(true)
            await game.run(100)
            expect(await isUp(game)).toBe(true)
            await setHeat(game, 80)
            await enter(name)
            expect(Math.abs((await state(game)).heat - 80)).toBeLessThan(5)
            await game.run(3000)
            expect([await isUp(game), await game.page.evaluate(() => stepsUp)], name).toEqual([false, 0])
            await hold(false)
            await game.run(50)
            await hold(true)
            await game.run(50)
            expect(await isUp(game), name).toBe(true)
            await hold(false)
            await game.run(50)
        }

        // A collapse lasts through the change.
        await setHeat(game, 0)
        await hold(true)
        await game.run(50)
        await setHeat(game, 120)
        await hold(false)
        await enter(secondRoom)
        await setHeat(game, 80)
        await game.run(50)
        await hold(true)
        await game.run(50)
        expect(await isUp(game)).toBe(false)
    })

test('without its gamepad the barrier goes down, and whoever takes over has to press again', rule, async ({ game }) => {
    await game.startTeam('Claymore', 'Bumblebee')
    await setUp(game, 1)
    await game.pads.button(0, 'LT', 1)
    await game.run(100)
    expect(await isUp(game)).toBe(true)
    await game.pads.disconnect(0)
    await game.run(20)
    expect(await isUp(game)).toBe(false)
    await game.pads.connect(2, 'LT')
    await game.run(1000)
    expect(await game.page.evaluate(() => carrier.hasInput)).toBe(true)
    expect(await isUp(game)).toBe(false)
    await game.pads.button(2, 'LT', 0)
    await game.run(50)
    await game.pads.button(2, 'LT', 1)
    await game.run(50)
    expect(await isUp(game)).toBe(true)
})

test('the barrier goes down with its generator and with its carrier', rule, async ({ game }) => {
    await game.startTeam('Claymore', 'Bumblebee')
    await setUp(game, 1)
    await game.pads.button(0, 'LT', 1)
    await game.run(50)
    expect(await outcomeOfBolt(game)).toBe('stopped')
    const boltAtMate = async () => {
        await game.page.evaluate(() => {
            window.mate = room().players.find(p => p.playerNumber === 0)
            place(mate, 900, 500)
            toughen(mate)
            // Fired right before the carrier is destroyed.
            window.shot = bolt(mate, 0)
        })
        await game.run(100)
    }
    await boltAtMate()
    await game.run(900)
    expect(await game.page.evaluate(() => outcome(shot))).toBe('stopped')
    await boltAtMate()
    await game.page.evaluate(() => { window.sign = carrier.barrier.sign; carrier.kill() })
    await game.run(900)
    expect(await game.page.evaluate(() => [outcome(shot), generator.isUp, sign.active])).toEqual(['mate', false, false])
})

test('a destroyed generator holds no barrier', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    await raise(game)
    await game.page.evaluate(() => generator.destroy())
    expect(await isUp(game)).toBe(false)
    expect(await outcomeOfBolt(game)).toBe('carrier')
    await letGo(game)
    await setHeat(game, 0)
    await raise(game)
    expect(await state(game)).toEqual({ isUp: false, heat: 0 })
})

/** What the line shows. `parts` counts what is seen for a moment: circles of stopped shots and pieces of the line. */
const look = game => game.page.evaluate(() => {
    const { sign, cross, line, ends } = carrier.barrier, colorOf = shape => shape.fillColor.toString(16).padStart(6, '0')
    const parts = room().children.list.filter(c => c.visible && c.depth === sign.depth && c !== sign && c !== cross)
    return {
        line: sign.visible && colorOf(line), ends: sign.visible && colorOf(ends[0]), cross: cross.visible && colorOf(cross.list[3]), alpha: sign.alpha,
        circles: parts.filter(p => p.type === 'Arc').length, pieces: parts.filter(p => p.type === 'Rectangle').length
    }
})
/** What the bars show, by player number. */
const plate = (game, player = 0) => game.page.evaluate(player => {
    const { drawing, condition, countdown } = game.scene.getScene('HudScene').plates[player].barrierPlate
    return { color: drawing[0].fillColor.toString(16).padStart(6, '0'), condition: condition.text, countdown: countdown.text }
}, player)
const red = 'ff0700', dimmed = '606060'

test('the line flashes, blinks and breaks, and an X stays until it is ready', async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    const nothing = { line: false, ends: false, cross: false, circles: 0, pieces: 0 }
    expect(await look(game)).toMatchObject(nothing)
    await raise(game)
    expect(await look(game)).toEqual({ line: red, ends: red, cross: false, alpha: 1, circles: 0, pieces: 0 })

    // Notes frame by frame what is to be seen.
    await game.page.evaluate(() => {
        window.frames = []
        room().events.on('postupdate', () => {
            const { sign, line, effects } = carrier.barrier
            frames.push({ t: room().time.now, isWhite: line.fillColor === 0xffffff, alpha: sign.alpha, circles: effects.filter(e => e.shape.type === 'Arc').map(e => [e.shape.x, e.shape.y, e.shape.radius]) })
        })
    })
    const watchFrames = async ms => {
        await game.page.evaluate(() => { frames.length = 0 })
        await game.run(ms)
        return game.page.evaluate(() => frames)
    }
    await game.page.evaluate(() => { bolt(carrier, 0) })
    const hit = await watchFrames(1000), lasts = list => list.length ? list[list.length - 1].t - list[0].t + 16 : 0
    const circles = hit.filter(f => f.circles.length)
    expect(Math.abs(lasts(circles) - 100)).toBeLessThanOrEqual(20)
    const [[x, y, radius]] = circles[0].circles
    expect([x, y, radius].map(Math.round)).toEqual([1060, 500, 10])
    expect(Math.abs(lasts(hit.filter(f => f.isWhite)) - 50)).toBeLessThanOrEqual(20)

    // The warning begins at 90 heat.
    await setHeat(game, 80)
    expect((await watchFrames(1000)).filter(f => f.alpha < 1)).toEqual([])
    await setHeat(game, 91)
    const blinking = await watchFrames(1000)
    // Between the starts, because the window can begin at any point of a blink.
    const starts = blinking.filter((f, i) => i > 0 && f.alpha < 1 && blinking[i - 1].alpha === 1).map(f => f.t)
    expect(starts.length).toBeGreaterThanOrEqual(4)
    starts.slice(1).forEach((t, i) => expect(Math.abs(t - starts[i] - 200)).toBeLessThanOrEqual(20))

    await setHeat(game, 120)
    await game.run(50)
    expect(await look(game)).toMatchObject({ line: false, ends: false, cross: red, circles: 0, pieces: 5 })
    await game.run(300)
    expect((await look(game)).pieces).toBe(5)
    await game.run(100)
    expect(await look(game)).toMatchObject({ line: false, ends: false, cross: red, pieces: 0 })
    // It stands where the middle of the line was, and stays an X when the hull turns.
    const crossAt = () => game.page.evaluate(() => { const { cross } = carrier.barrier; return [cross.x, cross.y, cross.angle, ...cross.list.map(s => [s.width, s.height, Math.round(s.angle)])] })
    const strokes = [[30, 7, -45], [30, 7, 45], [28, 5, -45], [28, 5, 45]]
    expect(await crossAt()).toEqual([1060, 500, 0, ...strokes])
    await game.page.evaluate(() => carrier.setAngle(45))
    await game.run(20)
    expect((await crossAt()).slice(2)).toEqual([0, ...strokes])
    await setHeat(game, 60)
    await game.run(50)
    expect(await look(game)).toMatchObject(nothing)
})

test('everything seen of the barrier ends with a room change and with the tank, except a collapse', rule, async ({ game }) => {
    await game.startTeam('Claymore', 'Bumblebee')
    await setUp(game, 1)
    const enter = async name => {
        await game.page.evaluate(name => { closeExits(); room().switchScene(name) }, name)
        await game.runUntilActive(name)
        await game.page.evaluate(() => {
            room().enemies.slice().forEach(e => e.kill())
            closeExits()
            carrier = room().players.find(p => p.playerNumber === 1)
        })
    }
    const nothing = { line: false, ends: false, cross: false, circles: 0, pieces: 0 }
    await game.pads.button(0, 'LT', 1)
    await game.run(50)
    // Leaves with a circle, then with the pieces of the line, and comes back both times.
    await game.page.evaluate(() => { bolt(carrier, 0, { distance: 80 }) })
    await game.run(60)
    expect(await look(game)).toMatchObject({ line: 'ffffff', circles: 1 })
    await enter(secondRoom)
    expect(await look(game)).toMatchObject(nothing)
    await enter(firstRoom)
    expect(await look(game)).toMatchObject(nothing)
    await game.pads.button(0, 'LT', 0)
    await game.run(50)
    await game.pads.button(0, 'LT', 1)
    await game.run(50)
    await setHeat(game, 120)
    await game.run(50)
    expect(await look(game)).toMatchObject({ ends: false, cross: '02f4ff', pieces: 5 })
    await enter(secondRoom)
    expect(await look(game)).toMatchObject({ line: false, ends: false, cross: '02f4ff', pieces: 0 })
    await setHeat(game, 120)
    await enter(firstRoom)
    expect(await look(game)).toMatchObject({ line: false, ends: false, cross: '02f4ff', pieces: 0 })

    // Destroyed while circle and pieces are to be seen.
    await setHeat(game, 0)
    await game.pads.button(0, 'LT', 0)
    await game.run(50)
    await game.pads.button(0, 'LT', 1)
    await game.run(50)
    await game.page.evaluate(() => { bolt(carrier, 0, { distance: 80 }) })
    await game.run(60)
    await setHeat(game, 120)
    const left = await game.page.evaluate(() => {
        const { sign } = carrier.barrier, before = room().children.list.filter(c => c.depth === sign.depth).length
        carrier.kill()
        return [before, room().children.list.filter(c => c.depth === sign.depth).length]
    })
    expect(left[0]).toBeGreaterThan(1)
    expect(left[1]).toBe(0)
})

test('the bars show whether the barrier can be raised', async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    expect(await plate(game)).toEqual({ color: red, condition: 'READY', countdown: '' })
    await raise(game)
    expect(await plate(game)).toEqual({ color: red, condition: 'UP', countdown: '' })

    // Released at 115 heat: it takes 0.55 s until a press would raise it.
    await game.page.evaluate(() => {
        window.shown = []
        const { condition } = game.scene.getScene('HudScene').plates[0].barrierPlate
        game.scene.getScene('HudScene').events.on('postupdate', () => shown.push([room().time.now, condition.text]))
    })
    await game.page.mouse.up({ button: 'right' })
    await setHeat(game, 115)
    await game.run(300)
    expect(await plate(game)).toEqual({ color: dimmed, condition: '', countdown: '' })
    await game.run(700)
    expect(await plate(game)).toEqual({ color: red, condition: 'READY', countdown: '' })
    const dimmedFor = await game.page.evaluate(() => shown.find(([t, text], i) => text === 'READY' && i > 0 && shown[i - 1][1] === '')[0] - shown.find(([, text]) => text === '')[0])
    expect(Math.abs(dimmedFor / 1000 - 10 / 18)).toBeLessThan(0.05)

    await setHeat(game, 0)
    await raise(game)
    await setHeat(game, 120)
    await game.run(20)
    expect(await plate(game)).toEqual({ color: dimmed, condition: '', countdown: '3.4' })
    await game.run(2300)
    expect(await plate(game)).toEqual({ color: dimmed, condition: '', countdown: '1.1' })
    // With one heat exchanger less it takes longer.
    await game.page.evaluate(() => { game.registry.get('team')[0].tank.allEquipment.find(e => e.heatPerSecond).destroy() })
    await setHeat(game, 86)
    await game.run(20)
    expect((await plate(game)).countdown).toBe('2.0')
    await game.run(2100)
    expect(await plate(game)).toEqual({ color: red, condition: 'READY', countdown: '' })

    // Nothing is drawn again as long as nothing changes.
    const changes = await game.page.evaluate(() => {
        const { drawing, condition, countdown } = game.scene.getScene('HudScene').plates[0].barrierPlate
        window.changes = 0
        drawing.forEach(d => { const { setFillStyle } = d; d.setFillStyle = function(...args) { window.changes++; return setFillStyle.apply(this, args) } })
        ;[condition, countdown].forEach(t => { const { updateText } = t; t.updateText = function() { window.changes++; return updateText.call(this) } })
        return window.changes
    })
    expect(changes).toBe(0)
    await game.run(1000)
    expect(await game.page.evaluate(() => window.changes)).toBe(0)

    await game.page.evaluate(() => generator.destroy())
    await game.run(20)
    expect(await plate(game)).toEqual({ color: '7f0000', condition: '', countdown: '' })
})

test('the bars of the barrier fit between those of the other players', rule, async ({ game }) => {
    await game.startTeam('TEST TEST', 'Bumblebee', 'Hornet')
    await setUp(game, 1)
    // A destroyed weapon has the longest text.
    await game.page.evaluate(() => room().registry.get('team').forEach(s => s.tank.allEquipment.forEach(e => { if(e.numberOfUses) e.destroy() })))
    await game.run(100)
    expect(await plate(game, 1)).toEqual({ color: '02f4ff', condition: 'READY', countdown: '' })
    // The weapons begin beside the frame of the barrier, which is 51 px wide.
    const [frame, others] = await game.page.evaluate(() => {
        const { parts, barrierPlate: { drawing, countdown } } = game.scene.getScene('HudScene').plates[1]
        return [drawing[0].x - 25.5, parts.slice(parts.indexOf(countdown) + 1).filter(p => p.visible).map(p => p.getBounds?.().x ?? p.x)]
    })
    const weapons = others.filter(x => x >= frame)
    expect(weapons.length).toBeGreaterThan(0)
    expect(Math.min(...weapons)).toBeGreaterThanOrEqual(frame + 51)
    const areas = await game.page.evaluate(() => {
        const hud = game.scene.getScene('HudScene'), strips = hud.children.list.filter(c => c.type === 'Rectangle' && c.width === 6)
        return hud.plates.map((plate, i) => {
            // The numbers of the structure have an empty edge below their digits, see hud.spec.js.
            const bounds = [...plate.parts, strips[i]].filter(p => p.visible && p !== plate.structureBar.text).map(p => p.getBounds?.() ?? { x: p.x, y: p.y, width: p.width, height: p.height })
            return { left: Math.min(...bounds.map(b => b.x)), right: Math.max(...bounds.map(b => b.x + b.width)), bottom: Math.max(...bounds.map(b => b.y + b.height)) }
        })
    })
    areas.forEach(({ left, right, bottom }, i) => {
        expect(left, `player number ${i}`).toBeGreaterThanOrEqual(areas[i - 1]?.right ?? 0)
        expect(right, `player number ${i}`).toBeLessThan(1920)
        expect(bottom, `player number ${i}`).toBeLessThanOrEqual(1080)
    })
})

test('the carrier is slower while the barrier is up', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    // One entry per step of the physics.
    await game.page.evaluate(() => {
        window.steps = []
        room().physics.world.on('worldstep', () => { carrier.heat = Math.min(carrier.heat, 50); steps.push({ speed: carrier._speed, angle: carrier.angle, y: carrier.body.center.y }) })
    })
    const drive = async (keys, ms) => {
        await game.page.evaluate(() => { steps.length = 0 })
        for(const key of keys) await game.page.keyboard.down(key)
        await game.run(ms)
        for(const key of keys) await game.page.keyboard.up(key)
        return game.page.evaluate(() => steps)
    }
    const last = steps => steps[steps.length - 1]
    const start = (x, y, angle) => game.page.evaluate(([x, y, angle]) => { carrier._speed = 0; carrier.setAngle(angle); place(carrier, x, y) }, [x, y, angle])
    const turnRate = async () => {
        await start(1000, 500, 0)
        return Math.round(last(await drive(['KeyD'], 1000)).angle / ((await game.page.evaluate(() => steps.length)) / 60))
    }

    // Raised at full speed: it brakes, at 70 px/s per s.
    await start(500, 300, 0)
    await game.page.keyboard.down('KeyW')
    await game.run(1500)
    expect(await game.page.evaluate(() => carrier._speed)).toBe(70)
    await game.page.evaluate(() => { steps.length = 0 })
    await game.page.mouse.down({ button: 'right' })
    await game.run(1000)
    const braking = await game.page.evaluate(() => steps.map(s => s.speed))
    const first = braking.findIndex(v => v < 70), slow = braking.findIndex(v => v <= 42)
    expect(Math.abs((slow - first + 1) / 60 - 0.4)).toBeLessThanOrEqual(0.05)
    expect(last(braking)).toBeCloseTo(42, 5)
    await game.page.keyboard.up('KeyW')

    expect(last(await drive(['KeyS'], 2000)).speed).toBeCloseTo(-25.2, 5)
    expect(Math.abs(await turnRate() - 72)).toBeLessThanOrEqual(1)
    // At the top wall: half of the top speed head-on, slower than it at 75 degrees.
    for(const [degrees, part] of [[90, 0.5], [75, 2 * Math.cos(75 * Math.PI / 180)], [30, 1]]) {
        await start(600, 80, -degrees)
        const { speed, y } = last(await drive(['KeyW'], 2500))
        expect(y).toBeCloseTo(54, 3)
        // One step of acceleration comes on top.
        expect(Math.abs(speed - 42 * part), `${degrees} degrees: ${speed} px/s`).toBeLessThan(80 / 60 + 0.01)
    }

    await letGo(game)
    await start(500, 300, 0)
    expect(last(await drive(['KeyW'], 1500)).speed).toBe(70)
    expect(Math.abs(await turnRate() - 120)).toBeLessThanOrEqual(1)
})

test('two players drive into the second room behind the barrier', async ({ game }) => {
    await game.startTeam('Claymore', 'Bumblebee')
    await game.page.evaluate(() => {
        const [claymore, bumblebee] = room().players, [enemy, ...others] = room().enemies
        others.forEach(e => e.kill())
        toughen(claymore)
        toughen(enemy)
        ;[[bumblebee, 1760, 500], [claymore, 1760, 600], [enemy, 1760, 200]].forEach(([tank, x, y]) => { tank.setAngle(-90); place(tank, x, y) })
        window.stopped = 0
        const { stop } = bumblebee.barrier
        bumblebee.barrier.stop = function(...args) { stopped++; return stop.apply(this, args) }
    })
    await game.pads.button(0, 'LT', 1)
    await game.run(2500)
    expect(await game.page.evaluate(() => stopped)).toBeGreaterThan(0)
    await game.page.evaluate(() => room().enemies.slice().forEach(e => e.kill()))
    await game.pads.button(0, 'LT', 0)
    await game.pads.sticks(0, { left: [0, -1] })
    await game.page.keyboard.down('KeyW')
    await game.runUntilActive(secondRoom)
    await game.page.keyboard.up('KeyW')
    await game.pads.sticks(0, {})
    await game.run(500)
    await game.pads.button(0, 'LT', 1)
    await game.run(500)
    expect(await game.page.evaluate(() => game.registry.get('team')[1].barrier.generator.isUp)).toBe(true)
})
