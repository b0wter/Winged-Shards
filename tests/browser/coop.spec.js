const { test, expect, firstRoom, rule } = require('./game')

const secondRoom = 'Campaign_01_Room_002', thirdRoom = 'Campaign_01_Room_003'

/** Removes enemies and exits. */
const pacify = game => game.page.evaluate(() => {
    closeExits()
    room().enemies.slice().forEach(e => e.kill())
})
const slots = game => game.page.evaluate(() => room().slots.map(({ pad, tank, confirmed }) => [pad ?? 'keys', tank, confirmed]))
const texts = game => game.page.evaluate(() => room().lines.map(l => l.text).filter(t => t))
/** Changes rooms and removes the enemies before they act. */
async function enter(game, name) {
    await game.switchRoom(name)
    await pacify(game)
}
/** The tanks in the active room, by player number. */
const tanks = game => game.page.evaluate(() => {
    const team = room().registry.get('team')
    return Object.fromEntries(room().players.map(p => [team.indexOf(p._state), {
        x: p.body.center.x, y: p.body.center.y, hull: p.angle, turret: p.angle + p._turretSprite.angle, speed: p._speed
    }]))
})
/** What the bars of every player say. */
const notices = game => game.page.evaluate(() => game.scene.getScene('HudScene').plates.map(p => p.notice.visible ? p.notice.text : ''))
const invitation = 'Gamepad: press the bottom button (A or cross) to join before the run starts'

test('players join, choose, leave and start together', rule, async ({ game }) => {
    await game.load()
    await game.openSelection()
    expect(await texts(game)).toEqual([invitation])
    const named = []
    game.page.on('console', m => { if(m.text().startsWith('Gamepad')) named.push(m.text()) })

    // The first press of a gamepad counts although nobody has seen the gamepad before, but only once.
    await game.pads.connect(0, 'A')
    await game.run(1000)
    expect(await slots(game)).toEqual([['keys', 0, false], [0, 1, false]])
    await game.pads.button(0, 'A', 0)
    await game.pads.connect(1, 'A')
    await game.pads.connect(2, 'A')
    await game.run(100)
    expect(await slots(game)).toEqual([['keys', 0, false], [0, 1, false], [1, 2, false]])
    expect(named).toEqual([0, 1, 2].map(i => `Gamepad ${i}: "Test gamepad ${i}", standard layout`))
    expect(await texts(game)).toEqual([expect.stringMatching(/^Player 1: A and D/), expect.stringMatching(/^Player 2: left stick/), expect.stringMatching(/^Player 3: left stick/)])

    // One step per push, over the tanks of the others.
    for(const [x, tank] of [[1, 3], [-0.7, 1]]) {
        await game.pads.sticks(0, { left: [x, 0] })
        await game.run(1000)
        expect((await slots(game))[1]).toEqual([0, tank, false])
        await game.pads.sticks(0, {})
        await game.run(50)
    }

    // A stick that trembles at the threshold is pushed once. After going back it can be pushed again.
    await game.page.evaluate(() => {
        let frame = 0
        const tremble = () => {
            window.pads[0].axes = [frame % 2 ? 0.49 : 0.51, 0, 0, 0]
            if(++frame === 20) game.events.off('poststep', tremble)
        }
        game.events.on('poststep', tremble)
    })
    await game.run(1000)
    expect((await slots(game))[1]).toEqual([0, 3, false])
    await game.pads.sticks(0, { left: [0.2, 0] })
    await game.run(50)
    await game.push(0, [0.6, 0])
    expect((await slots(game))[1]).toEqual([0, 4, false])

    // Player 1 is ready, the others can still change. Player 2 leaves, player 3 moves up, player 1 has to confirm again.
    await game.press('KeyQ')
    await game.pads.button(1, 'A', 0)
    await game.push(1, [1, 0])
    await game.tap(0, 'B')
    expect(await slots(game)).toEqual([['keys', 0, false], [1, 3, false]])
    await game.press('KeyQ')
    expect(await texts(game)).toEqual(['Player 1: ready', expect.stringMatching(/^Player 2: left stick/), invitation])
    await game.run(2000)
    expect(await game.page.evaluate(() => room().scene.key)).toBe('TankSelectionScene')

    // The run starts with the last confirmation. From then on nobody joins, changes or leaves.
    // The confirming button is held into the room and does nothing there.
    await game.pads.button(1, 'A', 1)
    await game.run(50)
    await game.tap(0, 'A')
    await game.push(1, [1, 0])
    await game.press('KeyQ')
    await game.tap(1, 'B')
    expect(await slots(game)).toEqual([['keys', 0, true], [1, 3, true]])
    expect(await texts(game)).toEqual(['Player 1: ready', 'Player 2: ready'])
    await game.enterFirstRoom()
    expect(await game.page.evaluate(() => [room().players[1]._input.request().triggers[4], room().players[1]._silent])).toEqual([true, [false, false, false, false, true, false]])
    expect(Object.keys(await tanks(game))).toEqual(['0', '1'])
    expect(await game.page.evaluate(() => room().registry.get('team').map(s => s.tank.modelName))).toEqual(
        await game.page.evaluate(() => [0, 3].map(i => game.scene.getScene('TankSelectionScene').selectors[i].template.tank.modelName)))
})

test('unplugging a gamepad removes its player from the selection', rule, async ({ game }) => {
    await game.load()
    await game.openSelection()
    await game.chooseTanks('Broadsword', 'Hornet')
    await game.pads.connect(1)
    await game.tap(1, 'A')
    await game.press('KeyQ')
    await game.pads.disconnect(1)
    // The two players who are left had confirmed, but do it again.
    await game.run(3000)
    expect(await slots(game)).toEqual([['keys', expect.any(Number), false], [0, expect.any(Number), false]])
    await game.press('KeyQ')
    await game.tap(0, 'A')
    await game.enterFirstRoom()
    expect(Object.keys(await tanks(game))).toEqual(['0', '1'])
})

test('a gamepad that is missing for a frame does not start the run', rule, async ({ game }) => {
    await game.load()
    await game.openSelection()
    await game.pads.connect(0)
    await game.tap(0, 'A')
    await game.press('KeyQ')
    await game.page.evaluate(() => {
        const { pads } = window
        window.pads = []
        game.events.once('poststep', () => { window.pads = pads })
    })
    await game.run(3000)
    expect(await slots(game)).toEqual([['keys', 0, false]])
    await game.tap(0, 'A')
    expect(await slots(game)).toEqual([['keys', 0, false], [0, 1, false]])
})

for(const [what, getGamepads] of [['is missing', 'undefined'], ['returns nothing', '() => null'], ['throws', '() => { throw new Error("not on https or localhost") }']])
    test(`one player plays as usual if navigator.getGamepads ${what}`, rule, async ({ game }) => {
        await game.page.addInitScript(`Object.defineProperty(navigator, 'getGamepads', { value: ${getGamepads} })`)
        await game.start('Broadsword')
        expect(Object.keys(await tanks(game))).toEqual(['0'])
        expect(await notices(game)).toEqual([''])
        await game.page.evaluate(() => { closeExits() })
        await game.hold('KeyW', 500)
        expect((await tanks(game))[0].speed).toBeGreaterThan(0)
        // Neither a strip nor a cross.
        expect(await game.page.evaluate(() => [game.scene.getScene('HudScene').children.list.filter(c => c.type === 'Rectangle').length, room().players[0]._aimCross])).toEqual([0, undefined])
    })

test('every control of the gamepad has its trigger group', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore')
    await pacify(game)
    await game.page.evaluate(() => {
        window.groups = new Set()
        const { tank } = room().players[1], original = tank.triggeredEquipmentGroup
        tank.triggeredEquipmentGroup = group => { groups.add(group); return original.call(tank, group) }
    })
    const groupsAt = async (button, value) => {
        await game.pads.button(0, button, value)
        await game.run(100)
        await game.pads.button(0, button, 0)
        await game.run(50)
        return game.page.evaluate(() => { const list = [...groups]; groups.clear(); return list })
    }
    for(const [group, button] of ['RT', 'LT', 'RB', 'LB', 'A', 'X'].entries())
        expect(await groupsAt(button, 1), button).toEqual([group])
    for(const button of ['RT', 'LT'])
        expect([await groupsAt(button, 0.2), (await groupsAt(button, 0.35)).length]).toEqual([[], 1])
    expect(await groupsAt('B', 1)).toEqual([])
})

test('the sticks drive, turn and aim', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore')
    await pacify(game)
    const reset = () => game.page.evaluate(() => { const mate = room().players[1]; mate.setAngle(0); place(mate, 700, 500); place(room().players[0], 300, 300) })
    const mate = async () => (await tanks(game))[1]

    for(const [deflection, speed, rate] of [[0.15, 0, 0], [0.45, 30, 30], [1, 60, 60]]) {
        await reset()
        await game.pads.sticks(0, { left: [0, -deflection] })
        await game.run(2200)
        expect((await mate()).speed, `speed at ${deflection}`).toBeCloseTo(speed, 5)
        await game.pads.sticks(0, {})
        await game.run(1000)
        await reset()
        await game.pads.sticks(0, { left: [deflection, 0] })
        await game.run(1000)
        expect(Math.abs((await mate()).hull - rate), `turning at ${deflection}`).toBeLessThan(1.5)
        await game.pads.sticks(0, {})
    }

    // A round stick reaches about 0.7 on both axes, and that is enough for both at full.
    await reset()
    await game.pads.sticks(0, { left: [0, -0.71] })
    await game.run(1500)
    const { hull } = await mate()
    await game.pads.sticks(0, { left: [0.71, -0.71] })
    await game.run(1000)
    const diagonal = await mate()
    expect(diagonal.speed).toBeCloseTo(60, 5)
    expect(Math.abs(diagonal.hull - hull - 60)).toBeLessThan(1.5)
    await game.pads.sticks(0, {})

    // Before the right stick is used, the turret points forward and the cross is there.
    await reset()
    await game.run(1000)
    const aim = () => game.page.evaluate(() => {
        const { angle, body: { center }, _aimCross: cross, _turretRing: ring, _turretSprite: { angle: turret } } = room().players[1]
        const seen = sign => [Math.hypot(sign.x - center.x, sign.y - center.y), Math.atan2(sign.y - center.y, sign.x - center.x) * 180 / Math.PI].map(Math.round)
        return { turret: Math.round(angle + turret), cross: seen(cross), ring: seen(ring) }
    })
    expect(await aim()).toEqual({ turret: 0, cross: [300, 0], ring: [300, 0] })
    await game.pads.sticks(0, { right: [0.4, 0.2] })
    await game.run(500)
    expect((await aim()).cross).toEqual([300, 0])
    // Down on the stick is down on the screen, and it stays there while the hull turns.
    const down = { turret: 90, cross: [300, 90], ring: [300, 90] }
    await game.pads.sticks(0, { right: [0, 0.8] })
    await game.run(1500)
    expect(await aim()).toEqual(down)
    await game.pads.sticks(0, { left: [1, 0] })
    await game.run(2000)
    await game.pads.sticks(0, {})
    await game.run(100)
    expect((await mate()).hull).toBeGreaterThan(110)
    expect(await aim()).toEqual(down)

    // Every room starts with the turret forward, also on return.
    for(const name of [secondRoom, firstRoom]) {
        await game.switchRoom(name)
        const { hull, turret } = await mate()
        expect(turret, name).toBeCloseTo(hull, 5)
        await game.pads.sticks(0, { right: [0, -1] })
        await game.run(500)
        expect((await mate()).turret, name).not.toBeCloseTo(hull, 0)
        await game.pads.sticks(0, {})
    }
})

test('near the edge of the room the aim of a gamepad stays visible', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore')
    await pacify(game)
    const signs = async (x, y, right) => {
        await game.page.evaluate(([x, y]) => place(room().players[1], x, y), [x, y])
        await game.pads.sticks(0, { right })
        // Long enough for the turret.
        await game.run(4000)
        return game.page.evaluate(() => [room().players[1]._aimCross, room().players[1]._turretRing].map(({ x, y }) => ({ x, y })))
    }
    for(const { x, y } of await signs(1760, 500, [1, 0])) {
        expect(x).toBeCloseTo(1888, 0)
        expect(Math.abs(y - 500)).toBeLessThan(2)
    }
    for(const { x, y } of await signs(900, 900, [0, 1])) {
        expect(y).toBeCloseTo(992, 0)
        expect(Math.abs(x - 900)).toBeLessThan(2)
    }
    const [cross] = await signs(1760, 900, [0.8, 0.6])
    expect(Math.max(cross.x - 1888, cross.y - 992)).toBeCloseTo(0, 5)
    expect(Math.atan2(cross.y - 900, cross.x - 1760)).toBeCloseTo(Math.atan2(0.6, 0.8), 5)

    // The ring of player 1 keeps its distance to the tank.
    await game.page.evaluate(() => { const [player] = room().players; player.setAngle(0); place(player, 1760, 300) })
    await game.aim(1910, 300)
    await game.run(3000)
    expect(await game.page.evaluate(() => room().players[0]._turretRing.x)).toBeGreaterThan(1900)
})

test('a tank without its gamepad rolls to a stop until a button takes it over', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore')
    await pacify(game)
    await game.page.evaluate(() => {
        const mate = room().players[1]
        mate.setAngle(0)
        place(mate, 500, 500)
        place(room().players[0], 300, 300)
        window.salvos = 0
        const { tank } = mate, original = tank.triggeredEquipmentGroup
        tank.triggeredEquipmentGroup = group => { salvos++; return original.call(tank, group) }
    })
    const salvos = () => game.page.evaluate(() => { const count = salvos; window.salvos = 0; return count })
    const mate = async () => (await tanks(game))[1]
    await game.pads.sticks(0, { left: [0, -1], right: [0, 1] })
    await game.pads.button(0, 'RT', 1)
    await game.run(2500)
    expect((await mate()).speed).toBeCloseTo(60, 5)
    expect(await salvos()).toBeGreaterThan(0)

    await game.pads.disconnect(0)
    // 60 px/s at 100 px/s² and the tolerance of F-01.
    await game.run(650)
    const stopped = await mate()
    expect(stopped.speed).toBe(0)
    expect(stopped.turret).toBeCloseTo(90, 0)
    expect(await salvos()).toBe(0)
    expect(await notices(game)).toEqual(['', 'NO GAMEPAD, PRESS A BUTTON'])

    // Another gamepad, which is new, and the old one. The button does nothing else until it is released.
    for(const pad of [3, 0]) {
        await game.pads.connect(pad)
        await game.run(500)
        expect(await notices(game)).toEqual(['', 'NO GAMEPAD, PRESS A BUTTON'])
        await game.pads.disconnect(pad)
        await game.pads.connect(pad, 'RT')
        await game.run(500)
        expect(await notices(game)).toEqual(['', ''])
        expect(await salvos()).toBe(0)
        await game.pads.button(pad, 'LT', 1)
        await game.run(50)
        expect(await salvos()).toBeGreaterThan(0)
        await game.pads.button(pad, 'LT', 0)
        await game.pads.button(pad, 'RT', 0)
        await game.run(50)
        await salvos()
        await game.pads.button(pad, 'RT', 1)
        await game.run(50)
        expect(await salvos()).toBeGreaterThan(0)
        await game.pads.disconnect(pad)
        await game.run(50)
        await salvos()
    }
})

test('the gamepad of a destroyed player takes over only after it has been unplugged', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore', 'Hornet')
    await pacify(game)
    await game.page.evaluate(() => room().players[1].kill())
    await game.pads.disconnect(1)
    await game.run(100)
    const waiting = ['', 'TANK DESTROYED', 'NO GAMEPAD, PRESS A BUTTON']
    await game.tap(0, 'A')
    expect(await notices(game)).toEqual(waiting)
    await game.pads.disconnect(0)
    await game.run(100)
    await game.pads.connect(0)
    await game.run(100)
    expect(await notices(game)).toEqual(waiting)
    await game.tap(0, 'A')
    expect(await notices(game)).toEqual(['', 'TANK DESTROYED', ''])
    await game.pads.sticks(0, { left: [0, -1] })
    await game.run(500)
    const { 0: first, 2: third } = await tanks(game)
    expect([first.speed, third.speed > 0]).toEqual([0, true])
})

test('three tanks start in every room and can drive away', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore', 'Hornet')
    const rooms = await game.page.evaluate(() => game.scene.scenes.map(s => s.scene.key).filter(key => /^Campaign_/.test(key)))
    expect(rooms.length).toBe(7)
    for(const name of rooms) {
        if(name !== firstRoom) await game.switchRoom(name)
        await pacify(game)
        const start = await tanks(game)
        const points = await game.page.evaluate(() => room().map.getObjectLayer('entities').objects.filter(o => o.type === 'spawn_player').map(({ x, y }) => ({ x, y, hull: 0 })))
        expect(Object.values(start), name).toMatchObject(points)
        // All start facing right. One after the other, because the first is in the way of the others.
        const drive = [
            [ms => game.hold('KeyW', ms), 0],
            ...[0, 1].map(pad => [async ms => {
                await game.pads.sticks(pad, { left: [0, -1] })
                await game.run(ms)
                await game.pads.sticks(pad, {})
            }, pad + 1])
        ].sort(([, a], [, b]) => start[b].x - start[a].x)
        for(const [forward, player] of drive) {
            await forward(1200)
            const { x, y } = (await tanks(game))[player]
            expect(x - start[player].x, `player number ${player} in ${name}`).toBeGreaterThan(20)
            expect(y).toBeCloseTo(start[player].y, 3)
        }
    }
    // On return each tank stands where it was.
    await game.page.evaluate(() => room().players.forEach((p, i) => place(p, 300 + 100 * i, 300)))
    await game.switchRoom(firstRoom)
    await game.switchRoom(rooms[6])
    expect(Object.values(await tanks(game)).map(({ x, y }) => [x, y])).toEqual([[300, 300], [400, 300], [500, 300]])
})

for(const first of [0, 1])
    test(`a destroyed tank stays gone, player ${first + 1} first`, rule, async ({ game }) => {
        const other = 1 - first
        await game.startTeam('Broadsword', 'Claymore')
        await enter(game, secondRoom)
        const { colliders } = await game.page.evaluate(first => {
            const colliders = room().physics.world.colliders.length
            room().players[first].kill()
            return { colliders }
        }, first)
        await game.run(100)
        expect(await game.page.evaluate(() => room().physics.world.colliders.length), 'its collider is gone').toBe(colliders - 1)
        const notice = first === 0 ? ['TANK DESTROYED', ''] : ['', 'TANK DESTROYED']
        const alphas = () => game.page.evaluate(() => game.scene.getScene('HudScene').plates.map(p => [...new Set(p.parts.map(part => part.alpha))]))
        for(const name of [undefined, thirdRoom, firstRoom]) {
            if(name) await enter(game, name)
            const left = await tanks(game)
            expect(Object.keys(left), name).toEqual([String(other)])
            expect(await notices(game)).toEqual(notice)
            const dimmed = await alphas()
            expect([dimmed[first].length, dimmed[first][0], dimmed[other]]).toEqual([1, expect.closeTo(0.3, 5), [1]])
            // The start point belongs to the player number, also if player 1 is missing.
            if(name === thirdRoom) expect(left[other].x).toBe(other === 0 ? 832 : 736)
            // Its controls do nothing, the other tank still drives.
            await game.pads.sticks(0, { left: [0, -1] })
            await game.hold('KeyW', 500)
            await game.pads.sticks(0, {})
            expect((await tanks(game))[other].speed).toBeGreaterThan(0)
        }
        await game.run(3000)
        expect(await game.page.evaluate(() => room().scene.key)).toBe(firstRoom)
        await game.page.evaluate(() => room().players[0].kill())
        await game.runUntilActive('DefeatScene')
    })

test('a tank destroyed while the room changes stays gone', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore', 'Hornet')
    // First into a new room, then back into a known one.
    for(const [name, left] of [[secondRoom, ['0', '2']], [firstRoom, ['0']]]) {
        await pacify(game)
        await game.page.evaluate(name => {
            const from = room()
            from.switchScene(name)
            from.players[1].kill()
        }, name)
        await game.runUntilActive(name)
        await pacify(game)
        await game.run(300)
        expect(Object.keys(await tanks(game)), name).toEqual(left)
    }
})

test('the bars of three players have their own place', async ({ game }) => {
    await game.startTeam('Broadsword', 'TEST TEST', 'Hornet')
    await pacify(game)
    await game.page.evaluate(() => room().registry.get('team').forEach(s => s.tank.allEquipment.forEach(e => e.destroy())))
    await game.pads.disconnect(1)
    await game.run(300)
    const areas = await game.page.evaluate(() => {
        const hud = game.scene.getScene('HudScene'), strips = hud.children.list.filter(c => c.type === 'Rectangle')
        return hud.plates.map((plate, i) => {
            // The numbers of the structure have an empty edge below their digits, see hud.spec.js.
            const bounds = [...plate.parts, plate.notice, strips[i]].filter(p => p.visible && p !== plate.structureBar.text).map(p => p.getBounds?.() ?? new p.scene.cameras.main.worldView.constructor(p.x, p.y, p.width, p.height))
            return { left: Math.min(...bounds.map(b => b.x)), right: Math.max(...bounds.map(b => b.x + b.width)), bottom: Math.max(...bounds.map(b => b.y + b.height)), bars: plate.x }
        })
    })
    expect(areas.map(a => a.bars)).toEqual([32, 662, 1292])
    areas.forEach(({ left, right, bottom }, i) => {
        expect(left, `player number ${i}`).toBeGreaterThanOrEqual(areas[i - 1]?.right ?? 0)
        expect(right, `player number ${i}`).toBeLessThan(1920)
        expect(bottom, `player number ${i}`).toBeLessThanOrEqual(1080)
    })
})

test('bullets of a second player take a third of the hull damage', rule, async ({ game }) => {
    await game.startTeam('Claymore', 'Broadsword')
    await pacify(game)
    const lost = async angle => {
        await game.page.evaluate(angle => {
            const [player, mate] = room().players
            toughen(player)
            place(player, 900, 500)
            place(mate, 700, 500)
            player.setAngle(angle)
            mate.setAngle(0)
            window.damage = []
            const { takeDamage } = Object.getPrototypeOf(player)
            player.takeDamage = function(...args) { const dealt = takeDamage.apply(this, args); damage.push([dealt.side, dealt.hullDamage]); return dealt }
        }, angle)
        await game.pads.button(0, 'LT', 1)
        await game.run(100)
        await game.pads.button(0, 'LT', 0)
        // Until the weapon is ready again.
        await game.run(4000)
        return game.page.evaluate(() => damage[0])
    }
    for(const [angle, expected] of [[180, 'front'], [0, 'rear']]) {
        const [side, points] = await lost(angle)
        expect(side).toBe(expected)
        // The weapon spreads a little, and a hit at an angle does less.
        expect(points).toBeCloseTo(15 * 0.33 * 1.25, 1)
    }
})

test('two players drive from the first room into the second', async ({ game }) => {
    await game.startTeam('Broadsword', 'Hornet')
    await game.page.evaluate(() => {
        room().enemies.slice(1).forEach(e => e.kill())
        room().players.forEach((p, i) => { toughen(p); p.setAngle(-90); place(p, 1710 + 100 * i, 250) })
    })
    await game.run(100)
    await game.page.keyboard.down('KeyW')
    await game.pads.sticks(0, { left: [0, -1], right: [1, 0] })
    await game.pads.button(0, 'RT', 1)
    await game.runUntilActive(secondRoom)
    await game.page.keyboard.up('KeyW')
    await game.pads.sticks(0, {})
    await game.run(1000)
    expect(Object.keys(await tanks(game))).toEqual(['0', '1'])
})

test('the team sees what each player would see alone, added together', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Claymore', 'Hornet')
    await enter(game, thirdRoom)
    const lit = () => game.page.evaluate(() => {
        const tiles = room().layers.find(l => l.layer.name === 'terrain').layer.data.flat().filter(t => t.index !== -1)
        const isLit = t => t.alpha === 1
        // What is shown is also what missiles go by.
        const differs = tiles.filter(t => isLit(t) !== room().visibility.isVisiblePoint({ x: t.pixelX + 16, y: t.pixelY + 16 })).length
        return { lit: tiles.map(isLit), differs }
    })
    // One stands on high ground, the others behind walls on both sides of the room.
    const places = await game.page.evaluate(() => {
        const { heights, walls, columns } = room().visibility, highest = heights.findIndex((h, i) => h === Math.max(...heights) && !walls[i])
        return [[highest % columns * 32 + 16, Math.floor(highest / columns) * 32 + 16], [832, 940], [200, 200]]
    })
    // Everybody else goes: a view of a destroyed tank is dropped at once.
    const alone = []
    for(const player of [0, 1, 2]) {
        await game.page.evaluate(([player, places]) => {
            window.everybody ??= room().players.slice()
            room().players.splice(0, 3, everybody[player])
            place(everybody[player], ...places[player])
        }, [player, places])
        await game.run(400)
        const { lit: tiles, differs } = await lit()
        expect(differs).toBe(0)
        alone.push(tiles)
    }
    expect(new Set(alone.map(a => a.join())).size, 'each has an own view').toBe(3)
    const lower = await game.page.evaluate(() => {
        const { heights, floor } = room().visibility
        return heights.filter((_, i) => floor[i]).map(h => h < Math.max(...heights))
    })
    expect(alone[0].filter((_, i) => lower[i]), 'from the high ground everything lower is visible').not.toContain(false)
    const sum = views => alone[0].map((_, i) => views.some(v => v[i]))

    // At most one view is calculated per frame, and each three times per second.
    await game.page.evaluate(() => {
        room().players.splice(0, 1, ...everybody)
        const { visibility } = room(), { computeView } = visibility
        window.runs = []
        room().events.on('postupdate', () => runs.push(0))
        visibility.computeView = player => { runs[runs.length - 1]++; return computeView.call(visibility, player) }
    })
    await game.run(1000)
    const runs = await game.page.evaluate(() => window.runs)
    expect(Math.max(...runs)).toBe(1)
    expect(runs.filter(r => r === 1).length).toBeGreaterThanOrEqual(8)
    expect(runs.filter(r => r === 1).length).toBeLessThanOrEqual(10)
    expect((await lit()).lit).toEqual(sum(alone))

    // Without waiting for the next calculation.
    await game.page.evaluate(() => everybody[0].kill())
    await game.run(20)
    expect((await lit()).lit).toEqual(sum(alone.slice(1)))
})
