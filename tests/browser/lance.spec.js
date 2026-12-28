const { test, expect, firstRoom, rule } = require('./game')

const secondRoom = 'Campaign_01_Room_002'

/**
 * A Lance at 550, 500 that faces right, in the free part of the room. Enemies are placed with `addEnemy`, none of them moves or fires.
 * `shots` has everything that players launch, with the times of launch and hit in milliseconds.
 */
async function setUp(game, playerNumber = 0) {
    await game.page.evaluate(async playerNumber => {
        const { EnemyTemplates } = await import('/entities/templates/Enemies.ts')
        window.enter = () => {
            const r = room()
            closeExits()
            r.enemies.slice().forEach(e => e.kill())
            window.lance = r.players.find(p => p.playerNumber === playerNumber)
            place(lance, 550, 500)
            lance.setAngle(0)
            window.shots = []
            const { playerProjectiles } = r.colliders, { add } = playerProjectiles
            // Entered for the second time.
            if(Object.hasOwn(playerProjectiles, 'add')) return
            playerProjectiles.add = function(shot, ...args) {
                const { hit } = shot
                shot.launched = { at: r.time.now, x: shot.x, y: shot.y, range: shot._template.range }
                shot.hit = function(tank, ...args) { shot.met = { tank, at: r.time.now }; return hit.call(shot, tank, ...args) }
                shots.push(shot)
                return add.call(this, shot, ...args)
            }
        }
        enter()
        ;[[[window.cannon]], window.launchers] = [0, 1].map(group => lance.tank.triggeredEquipmentGroup(group).map(e => group === 0 ? e : e[0]))
        window.addEnemy = (name, x, y, angle = 180) => {
            room().createEnemy(x, y, angle, EnemyTemplates[name])
            const enemy = room().enemies.at(-1)
            enemy._ai.compute = () => ({ desiredAngle: angle, desiredVelocity: { x: 0, y: 0 }, equipmentTriggers: [], route: [] })
            return enemy
        }
    }, playerNumber)
    await game.page.mouse.move(1500, 500)
    await game.run(50)
}

/** Presses a mouse button once with everything ready and cold, and waits. */
async function fire(game, button, ms = 2000) {
    await game.page.evaluate(() => { launchers.forEach(e => { e.lastUsedAt = -1e6 }); lance.heat = 0; shots.length = 0 })
    await game.page.mouse.down({ button })
    await game.run(50)
    await game.page.mouse.up({ button })
    await game.run(ms - 50)
}

/** Texts and yellow bars of the weapons, in the order of their bars. */
const bars = game => game.page.evaluate(() => game.scene.getScene('HudScene').children.list
    .filter(c => c._ammoCounter).map(c => ({ text: c._ammoCounter.text, isReloading: c._equipmentIsReloading, share: c.percentage })))

test('all seven tanks fit into the selection, and the Lance can be chosen', async ({ game }) => {
    await game.load()
    await game.openSelection()
    const boxes = await game.page.evaluate(() => room().selectors.map(s => {
        const { left, right, top, bottom } = s.border.getBounds()
        return { name: s.template.tank.modelName, left, right, top, bottom, texts: [s.manufacturer, s.modelName, s.description].every(t => t.x >= left && t.x + t.width <= right) }
    }))
    expect(boxes.map(box => box.name).sort()).toEqual(['Broadsword', 'Bumblebee', 'Claymore', 'Hornet', 'Lance', 'TEST TEST', 'Wasp'])
    boxes.forEach((box, i) => {
        expect(box.left).toBeGreaterThanOrEqual(i === 0 ? 0 : boxes[i - 1].right)
        expect(box).toMatchObject({ top: boxes[0].top, texts: true })
        expect(box.right).toBeLessThanOrEqual(1920)
    })
    // With the keyboard and with a gamepad.
    await game.chooseTanks('Broadsword', 'Lance')
    await game.press('KeyQ')
    await game.enterFirstRoom()
    await game.page.evaluate(() => closeExits())
    expect(await game.page.evaluate(() => { const { tank, shieldValue, _turretSprite } = room().players[1]; return [tank.modelName, shieldValue.max, tank.spriteKey, _turretSprite.texture.key] })).toEqual(['Lance', 0, 'yellow_tank', 'yellow_tank_turret'])
    expect((await bars(game)).map(bar => bar.text).slice(-3)).toEqual(['2 / 58', '20', '20'])
})

test('a pair of rockets glides, then flies along the hull with a flame', async ({ game }) => {
    await game.start('Lance')
    await setUp(game)
    // The turret looks elsewhere.
    await game.aim(550, 900)
    await game.run(2000)
    await game.page.evaluate(() => {
        window.fighter = addEnemy('light_fighter', 900, 500)
        window.emitters = () => room().children.list.filter(c => c.type === 'ParticleEmitter').length
        window.flashes = []
        room().events.on('postupdate', () => { if(room().children.list.some(c => c.type === 'Arc' && c.fillColor === 0xffffcc)) flashes.push(room().time.now - shots[0].launched.at) })
    })
    await fire(game, 'right', 380)
    expect(await game.page.evaluate(() => [shots.length, emitters()])).toEqual([2, 0])
    await game.run(150)
    expect(await game.page.evaluate(() => emitters())).toBe(2)
    await game.run(1200)
    const result = await game.page.evaluate(() => ({ shots: shots.map(({ launched, met, _flight }) => ({ ...launched, hit: met?.tank === fighter, time: met?.at - launched.at, direction: _flight.direction })), alive: fighter.active, flashes, emitters: emitters() }))
    expect(Math.abs(result.shots[0].y - result.shots[1].y)).toBeCloseTo(26, 5)
    // The first one destroys it, the second one needs a target that survives.
    expect([result.shots.map(s => s.direction), result.alive, result.shots.some(s => s.hit)]).toEqual([[0, 0], false, true])
    expect(result.flashes[0]).toBeGreaterThanOrEqual(380)
    expect(result.flashes.at(-1)).toBeLessThan(620)

    await game.page.evaluate(() => { fighter = addEnemy('light_fighter', 900, 500); toughen(fighter) })
    await fire(game, 'right')
    for(const time of await game.page.evaluate(() => shots.map(({ launched, met }) => met?.tank === fighter ? met.at - launched.at : NaN)))
        expect(Math.abs(time - 1050), `${time} ms to 350 px`).toBeLessThanOrEqual(100)
    await game.run(1000)
    expect(await game.page.evaluate(() => emitters())).toBe(0)
})

test('heat counts for each rocket launcher', rule, async ({ game }) => {
    await game.start('Lance')
    await setUp(game)
    await game.page.evaluate(() => {
        // Exactly this heat when the trigger is asked, after the cooling of the frame.
        const { handleTriggers } = lance
        lance.handleTriggers = function(triggers, ...args) {
            if(triggers[1] === 'held' && window.heatLeft !== undefined) this.heat = 100 - heatLeft
            window.heatLeft = undefined
            handleTriggers.call(this, triggers, ...args)
        }
    })
    for(const [left, rockets] of [[15, 0], [25, 1], [40, 2], [45, 2]]) {
        await game.page.evaluate(left => { launchers.forEach(e => { e.lastUsedAt = -1e6 }); shots.length = 0; window.heatLeft = left }, left)
        await game.page.mouse.down({ button: 'right' })
        await game.run(30)
        await game.page.mouse.up({ button: 'right' })
        await game.run(100)
        expect(await game.page.evaluate(() => shots.length), `${left} heat left`).toBe(rockets)
    }
})

test('what rockets and shells destroy', rule, async ({ game }) => {
    await game.start('Lance')
    await setUp(game)
    const [left, right] = ['left', 'right']
    const survives = () => game.page.evaluate(() => target.active)
    // Straight into the front of a light fighter, from as far as a shell promises.
    for(const [name, x, angle, button] of [['light_fighter', 1150, 180, left], ['bulwark', 900, 0, right]]) {
        await game.page.evaluate(([name, x, angle]) => { window.target = addEnemy(name, x, 500, angle) }, [name, x, angle])
        await fire(game, button, 2500)
        expect(await survives(), name).toBe(false)
    }
    expect(await game.page.evaluate(() => shots.length), 'rockets for a Bulwark from behind').toBe(2)
    await game.page.evaluate(() => { window.target = addEnemy('bulwark', 1150, 500, 0) })
    // One shell is left in the magazine.
    await fire(game, left, 1500)
    expect(await survives(), 'one shell').toBe(true)
    await game.run(5500)
    await fire(game, left, 1500)
    expect(await survives(), 'two shells').toBe(false)

    await game.page.evaluate(() => { window.target = addTeammate('Broadsword', 900, 500, 0) })
    await fire(game, right, 2000)
    expect(await survives(), 'teammate').toBe(false)
})

test('the cannon has a magazine of two shells', async ({ game }) => {
    await game.startTeam('Broadsword', 'Lance')
    await setUp(game, 1)
    const fired = () => game.page.evaluate(() => shots.map(shot => shot.launched.at))
    const cannonBar = async () => (await bars(game)).find(bar => bar.text.includes('/'))
    const held = value => game.pads.button(0, 'RT', value)
    await game.page.evaluate(() => {
        const bar = game.scene.getScene('HudScene').children.list.find(c => c._ammoCounter?.text.includes('/'))
        window.shares = []
        room().events.on('postupdate', () => { if(bar._equipmentIsReloading) shares.push(bar.percentage) })
    })
    await held(1)
    await game.run(5000)
    const shares = await game.page.evaluate(() => shares)
    expect(shares.length).toBeGreaterThan(100)
    expect(shares, 'only grows').toEqual(shares.slice().sort((a, b) => a - b))
    await game.run(1500)
    const [first, ...others] = (await fired())
    expect(others.map(at => Math.round((at - first) / 100) / 10)).toEqual([0.3, 5.8, 6.1])
    // The bar fills while it reloads and shows what is left.
    const reloading = await cannonBar()
    expect(reloading).toMatchObject({ text: '0 / 56', isReloading: true })
    expect(reloading.share).toBeLessThan(0.15)
    await held(0)
    await game.run(2750)
    expect((await cannonBar()).share).toBeGreaterThan(0.45)

    // It goes on in another room and without a gamepad, and always takes as long.
    await game.page.evaluate(() => { window.reloadedAt = undefined; cannon.addReloadFinishedCallback(() => { reloadedAt = room().time.now }) })
    await game.page.evaluate(name => room().switchScene(name), secondRoom)
    await game.runUntilActive(secondRoom)
    await game.page.evaluate(() => enter())
    await game.pads.disconnect(0)
    await game.run(3500)
    expect(Math.abs(await game.page.evaluate(() => reloadedAt) - first - 6100 - 5500)).toBeLessThanOrEqual(100)
    expect(await cannonBar()).toEqual({ text: '2 / 54', isReloading: false, share: 0 })

    // The second shell waits, also in another room.
    await game.pads.connect(0)
    // The first press only takes the tank over.
    await game.tap(0, 'A')
    await held(1)
    await game.run(50)
    await held(0)
    await game.run(3000)
    expect([(await fired()).length, (await cannonBar()).text]).toEqual([1, '1 / 54'])
    await game.page.evaluate(name => room().switchScene(name), firstRoom)
    await game.runUntilActive(firstRoom)
    await game.page.evaluate(() => enter())
    await game.run(100)
    await held(1)
    await game.run(50)
    await held(0)
    expect([(await fired()).length, (await cannonBar()).text]).toEqual([1, '0 / 54'])

    // Destroyed while it reloads.
    await game.page.evaluate(() => cannon.destroy())
    await game.run(6000)
    expect((await bars(game)).map(bar => bar.text)).toContain('DESTROYED')
    await held(1)
    await game.run(500)
    expect((await fired()).length).toBe(1)
})
