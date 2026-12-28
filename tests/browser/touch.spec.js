const { test, expect, firstRoom } = require('./game')

// Real touch events of a phone that is held sideways. Several fingers at once only work in Chromium.
test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium only')
test.use({ viewport: { width: 850, height: 390 }, hasTouch: true, isMobile: ({ browserName }, use) => use(browserName === 'chromium') })

/** Fingers on the glass, addressed by name. Positions are in pixels of the picture. */
class Fingers {
    constructor(game) { this.game = game; this.points = new Map() }

    /** `touchStart` and `touchMove` take all fingers, `touchEnd` only the lifted ones. */
    async send(type, points = [...this.points]) {
        this.client ??= await this.game.page.context().newCDPSession(this.game.page)
        const canvas = await this.game.page.evaluate(() => { const { x, y, width } = document.querySelector('canvas').getBoundingClientRect(); return { x, y, scale: width / 1920 } })
        const touchPoints = points.map(([id, [x, y]]) => ({ id, x: canvas.x + x * canvas.scale, y: canvas.y + y * canvas.scale }))
        await this.client.send('Input.dispatchTouchEvent', { type, touchPoints })
    }
    async down(id, x, y) { this.points.set(id, [x, y]); await this.send('touchStart') }
    async move(id, x, y) { this.points.set(id, [x, y]); await this.send('touchMove') }
    async up(id) { const at = this.points.get(id); this.points.delete(id); await this.send('touchEnd', [[id, at]]) }
    async cancel() { this.points.clear(); await this.send('touchCancel') }
    async tap(x, y) { await this.down(9, x, y); await this.up(9); await this.game.run(50) }
}

const switchAt = [1660, 480]

async function start(game, tank) {
    const fingers = new Fingers(game)
    await game.load()
    await game.openSelection()
    await game.page.evaluate(() => { window.fullscreens = 0; Element.prototype.requestFullscreen = async function() { fullscreens++ } })
    const box = () => game.page.evaluate(tank => {
        const { slots, selectors } = room(), i = selectors.findIndex(s => s.template.tank.modelName === tank), { x, y } = selectors[i].border
        return { x, y, isMarked: slots[0].tank === i }
    }, tank)
    const { x, y, isMarked } = await box()
    if(!isMarked) await fingers.tap(x, y)
    expect((await box()).isMarked).toBe(true)
    expect(await game.page.evaluate(() => room().slots[0].confirmed)).toBe(false)
    await fingers.tap(x, y)
    // Too early: the first room is not there yet.
    await fingers.tap(...switchAt)
    await game.enterFirstRoom()
    expect(await isOn(game)).toBe(false)
    return fingers
}

/** An empty room in which the tank cannot be destroyed. Counts its shots. */
const setUp = game => game.page.evaluate(() => {
    closeExits()
    const [player] = room().players
    toughen(player)
    room().enemies.slice().forEach(e => e.kill())
    place(player, 900, 500)
    window.counter = countShots(room().colliders.playerProjectiles)
})
const shots = game => game.page.evaluate(() => { const { shots } = counter; counter.shots = 0; return shots })
const isUp = game => game.page.evaluate(() => room().players[0].barrier.isUp)
const isOn = game => game.page.evaluate(() => room().registry.get('touch').touches.isSwitchOn)
const overlay = game => game.page.evaluate(() => {
    const plate = game.scene.getScene('HudScene').touchPlate, look = arc => arc && { x: Math.round(arc.x), y: Math.round(arc.y), isLit: arc.fillColor !== 0xffffff }
    return plate && { left: plate.left.map(look), right: plate.right.map(look), switch: look(plate.switch) }
})

for(const tank of ['Claymore', 'Broadsword', 'Lance', 'TEST TEST', 'Wasp', 'Bumblebee', 'Hornet'])
    test(`the ${tank} can be chosen by touch`, async ({ game }) => {
        await start(game, tank)
        const state = await game.page.evaluate(() => ({ tank: room().players[0].tank.modelName, zoom: room().cameras.main.zoom, fullscreens }))
        expect(state).toEqual({ tank, zoom: 1.5, fullscreens: 1 })
        const { switch: button } = await overlay(game)
        expect(button !== undefined, 'has a switch').toBe(!['Wasp', 'Hornet'].includes(tank))
    })

test('confirmed with a key everything is as without a touchscreen', async ({ game }) => {
    await game.load()
    await game.openSelection()
    const text = () => game.page.evaluate(() => room().lines[0].text)
    expect(await text()).toContain('Gamepad')
    const fingers = new Fingers(game), { x, y } = await game.page.evaluate(() => { const { x, y } = room().selectors[1].border; return { x, y } })
    await fingers.tap(x, y)
    expect(await text()).toBe('Tap a tank to choose it, tap it again to confirm')
    await game.press('KeyQ')
    await game.enterFirstRoom()
    await setUp(game)
    expect(await overlay(game)).toBeUndefined()
    expect(await game.page.evaluate(() => room().cameras.main.zoom)).toBe(1)
    // A finger is no mouse.
    await fingers.down(1, 1500, 500)
    await game.run(500)
    await fingers.up(1)
    await game.run(500)
    expect(await shots(game)).toBe(0)
    expect(await game.page.evaluate(() => { const { x, y, primaryDown } = room().input.activePointer; return [x, y, primaryDown] })).toEqual([0, 0, false])
})

test('confirmed by touch, taken back and confirmed with a key counts as a key', async ({ game }) => {
    await game.load()
    await game.openSelection()
    // Somebody who has not confirmed yet keeps the run from starting.
    await game.pads.connect(0)
    await game.tap(0, 'A')
    const { x, y } = await game.page.evaluate(() => {
        Element.prototype.requestFullscreen = async () => {}
        const { slots, selectors } = room(), { x, y } = selectors[slots[0].tank].border
        return { x, y }
    })
    const isConfirmed = () => game.page.evaluate(() => room().slots[0].confirmed)
    await new Fingers(game).tap(x, y)
    expect(await isConfirmed()).toBe(true)
    await game.press('KeyQ')
    expect(await isConfirmed()).toBe(false)
    await game.press('KeyQ')
    expect(await isConfirmed()).toBe(true)
    await game.tap(0, 'A')
    await game.enterFirstRoom()
    expect(await overlay(game)).toBeUndefined()
    expect(await game.page.evaluate(() => room().cameras.main.zoom)).toBe(1)
})

/** Position, hull and speed of the tank. */
const motion = game => game.page.evaluate(() => { const { x, y, angle, _speed: speed, tank } = room().players[0]; return { x, y, angle, share: speed / tank.maxSpeed } })

test('the tank drives to where the left stick points on the screen', async ({ game }) => {
    const fingers = await start(game, 'Broadsword')
    await setUp(game)
    await game.page.evaluate(() => room().players[0].setAngle(-90))
    await fingers.down(1, 300, 700)
    await fingers.move(1, 450, 700)
    await game.run(1500)
    const right = await motion(game)
    expect(right.angle).toBeCloseTo(0, 0)
    expect(right.share).toBeCloseTo(1, 2)
    await game.run(1000)
    expect((await motion(game)).x - right.x).toBeGreaterThan(60)
    expect((await motion(game)).y).toBeCloseTo(right.y, 0)

    // From the side to the back: it turns round instead of backing off.
    await fingers.move(1, 300, 850)
    await game.run(1500)
    await fingers.move(1, 150, 700)
    await game.run(1500)
    const left = await motion(game)
    expect(Math.abs(left.angle)).toBeCloseTo(180, 0)
    expect(left.share).toBeCloseTo(1, 2)
})

test('a thumb that is a little off to the side does not drive in circles', async ({ game }) => {
    const fingers = await start(game, 'Broadsword')
    await setUp(game)
    await game.page.evaluate(() => room().players[0].setAngle(-90))
    await fingers.down(1, 300, 700)
    await fingers.move(1, 340, 550)
    await game.run(1000)
    const before = await motion(game)
    await game.run(2000)
    const after = await motion(game), direction = Math.atan2(-150, 40) * 180 / Math.PI
    expect(before.angle).toBeCloseTo(direction, 0)
    expect(after.angle).toBeCloseTo(direction, 0)
    expect(Math.atan2(after.y - before.y, after.x - before.x) * 180 / Math.PI).toBeCloseTo(direction, 0)
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(120)
})

test('pulling the stick back backs off and keeps the front to the enemy', async ({ game }) => {
    const fingers = await start(game, 'Broadsword')
    await game.page.evaluate(() => {
        closeExits()
        const [player] = room().players
        place(keepOneEnemy(), 900, 250)
        place(player, 900, 450)
        player.setAngle(-90)
    })
    await fingers.down(1, 300, 700)
    await fingers.move(1, 320, 850)
    await game.run(2000)
    const { y, angle, share } = await motion(game)
    expect(y - 450).toBeGreaterThan(50)
    expect(share).toBeCloseTo(-0.6, 2)
    const toEnemy = await game.page.evaluate(() => { const { players: [p], enemies: [e] } = room(); return Math.atan2(e.y - p.y, e.x - p.x) * 180 / Math.PI })
    expect(Math.abs(angle - toEnemy)).toBeLessThan(15)
    await fingers.up(1)
    await game.run(1000)
    expect((await motion(game)).share).toBe(0)
})

test('the sticks drive and aim at the same time, and only the edge fires', async ({ game }) => {
    const fingers = await start(game, 'Wasp')
    await setUp(game)
    await game.page.evaluate(() => room().players[0].setAngle(-90))
    expect(await overlay(game)).toMatchObject({ left: [{ x: 260, y: 780 }, { x: 260, y: 780 }], right: [{ x: 1660, y: 780 }, { x: 1660, y: 780 }] })

    // On the black strips beside the picture. A second finger on the same side changes nothing.
    await fingers.down(1, -100, 700)
    await fingers.down(2, 2000, 600)
    await fingers.down(3, 400, 400)
    await fingers.move(1, -100, 520)
    await fingers.move(3, 400, 900)
    const angle = 160 * Math.PI / 180, aimAt = share => fingers.move(2, 2000 + Math.cos(angle) * 150 * share, 600 + Math.sin(angle) * 150 * share)
    await aimAt(0.7)
    await game.run(1500)
    const state = () => game.page.evaluate(() => { const [p] = room().players; return { speed: p._speed, top: p.tank.maxSpeed, turret: p.angle + p.turretAngle, aim: p._aim.direction } })
    const { speed, top, turret } = await state()
    expect(Math.abs(speed - top)).toBeLessThan(top * 0.02)
    const off = angle => Math.abs(((angle - 160) % 360 + 540) % 360 - 180)
    expect(off(turret)).toBeLessThan(2)
    const cross = await game.page.evaluate(() => { const [{ _aimCross: c, body: { center } }] = room().players; return c && { distance: Math.hypot(c.x - center.x, c.y - center.y), direction: Math.atan2(c.y - center.y, c.x - center.x) * 180 / Math.PI } })
    expect(cross, 'aim cross').toBeDefined()
    expect(Math.abs(cross.distance - 300)).toBeLessThan(5)
    expect(off(cross.direction)).toBeLessThan(2)
    expect((await overlay(game)).left).toMatchObject([{ x: -100, y: 700 }, { x: -100, y: 550 }])
    await fingers.up(1)
    await fingers.up(3)

    await aimAt(0.8)
    await game.run(3000)
    expect(await shots(game), 'at 0.8').toBe(0)
    expect((await overlay(game)).right[0].isLit).toBe(false)
    await aimAt(0.95)
    await game.run(2000)
    expect(await shots(game), 'at 0.95').toBeGreaterThan(2)
    expect((await overlay(game)).right[0].isLit).toBe(true)
    await aimAt(0.8)
    await game.run(300)
    await shots(game)
    await game.run(2000)
    expect(await shots(game), 'moved back').toBe(0)
    await aimAt(1.5)
    await game.run(1000)
    expect(await shots(game), 'beyond the edge').toBeGreaterThan(0)
    await fingers.up(2)
    await game.run(300)
    await shots(game)
    await game.run(2000)
    expect(await shots(game), 'lifted').toBe(0)
    expect(off((await state()).aim), 'the aim stays').toBeLessThan(2)
    expect((await state()).speed).toBe(0)
})

test('a small push of the right stick turns the turret without firing', async ({ game }) => {
    const fingers = await start(game, 'Hornet')
    await setUp(game)
    const turret = () => game.page.evaluate(() => { const [p] = room().players; return p.angle + p.turretAngle })
    await fingers.down(2, 1500, 700)
    await fingers.move(2, 1500, 705)
    await game.run(1000)
    expect(await turret(), 'resting thumb').toBe(0)
    await fingers.move(2, 1500, 712)
    await game.run(1000)
    expect(await turret()).toBeCloseTo(90, 0)
    // The aim stays at the centre and after lifting the thumb.
    await fingers.move(2, 1495, 700)
    await game.run(500)
    expect(await turret(), 'back at the centre').toBeCloseTo(90, 0)
    await fingers.up(2)
    await game.run(500)
    expect(await turret(), 'lifted').toBeCloseTo(90, 0)
    expect(await shots(game)).toBe(0)
})

test('the right stick charges at its edge and fires when it comes back or is lifted', async ({ game }) => {
    const fingers = await start(game, 'Hornet')
    await setUp(game)
    for(const what of ['back', 'lifted']) {
        await fingers.down(2, 1500, 700)
        await fingers.move(2, 1650, 700)
        await game.run(1600)
        expect(await game.page.evaluate(() => room().players[0]._mounted[0].equipment.charge)).toBe(1)
        expect(await shots(game), 'while it is held').toBe(0)
        await (what === 'back' ? fingers.move(2, 1600, 700) : fingers.up(2))
        await game.run(50)
        expect(await shots(game), what).toBe(1)
        expect(await game.page.evaluate(() => room().players[0]._aim.direction), 'the aim stays').toBeCloseTo(0, 0)
        if(what === 'back') await fingers.up(2)
        await game.run(1000)
        expect(await shots(game)).toBe(0)
    }
})

test('a charge is lost without a shot when the touch ends for another reason than lifting the finger', async ({ game }) => {
    const fingers = await start(game, 'Hornet')
    await setUp(game)
    const level = () => game.page.evaluate(() => room().players[0]._mounted[0].equipment.charge)
    const push = async () => { await fingers.down(2, 1500, 700); await fingers.move(2, 1650, 700) }
    for(const [what, interrupt] of [
        ['cancelled', () => fingers.cancel()],
        ['hidden', () => game.page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: true, configurable: true })
            document.dispatchEvent(new Event('visibilitychange'))
            delete document.hidden
        })],
        ['resized', () => game.page.setViewportSize({ width: 850, height: 370 })],
        ['turned', () => game.page.setViewportSize({ width: 390, height: 850 })]
    ]) {
        await push()
        await game.run(900)
        expect(await level(), what).toBeGreaterThan(0.5)
        await interrupt()
        await game.run(1000)
        expect([await shots(game), await level()], what).toEqual([0, undefined])
        if(fingers.points.size > 0) await fingers.up(2)
        await game.run(100)
        expect(await shots(game), `${what}, then lifted`).toBe(0)
        await push()
        await game.run(300)
        await fingers.up(2)
        await game.run(100)
        expect(await shots(game), `${what}, pressed again`).toBe(1)
        await game.run(1000)
    }
})

test('the switch fires the hull cannons while both sticks are in use', async ({ game }) => {
    const fingers = await start(game, 'Broadsword')
    await setUp(game)
    await fingers.down(1, 300, 700)
    await fingers.move(1, 300, 600)
    await fingers.down(2, 1500, 800)
    await fingers.move(2, 1600, 800)
    await fingers.down(3, ...switchAt)
    await fingers.up(3)
    await game.run(1500)
    expect(await shots(game)).toBeGreaterThan(1)
    expect(await overlay(game)).toMatchObject({ switch: { isLit: true }, right: [{ x: 1500 }, { x: 1600 }] })
    expect(await game.page.evaluate(() => room().players[0]._speed)).toBeGreaterThan(50)
    await fingers.down(3, ...switchAt)
    await fingers.up(3)
    await game.run(500)
    await shots(game)
    await game.run(1500)
    expect(await shots(game)).toBe(0)
    expect((await overlay(game)).switch.isLit).toBe(false)
})

test('one tap is always enough to raise the barrier', async ({ game }) => {
    const fingers = await start(game, 'Bumblebee')
    await setUp(game)
    const heat = share => game.page.evaluate(share => { const { heatValue } = room().players[0]; heatValue.current = heatValue.max * share }, share)
    await fingers.tap(...switchAt)
    await game.run(300)
    expect([await isUp(game), await isOn(game)]).toEqual([true, true])
    // Collapsed.
    await heat(1)
    await game.run(50)
    expect([await isUp(game), await isOn(game)]).toEqual([false, false])
    await heat(0.7)
    await fingers.tap(...switchAt)
    expect([await isUp(game), await isOn(game)], 'above half heat').toEqual([false, false])
    await heat(0.4)
    await fingers.tap(...switchAt)
    expect([await isUp(game), await isOn(game)], 'below half heat').toEqual([true, true])
    await fingers.tap(...switchAt)
    expect([await isUp(game), await isOn(game)], 'let go').toEqual([false, false])
})

test('nothing is held after a room change, a cancelled touch, a hidden page or a turned phone', async ({ game }) => {
    const fingers = await start(game, 'Bumblebee')
    await setUp(game)
    const push = async () => {
        await fingers.down(1, 300, 700)
        await fingers.move(1, 300, 500)
        await fingers.down(2, 1500, 800)
        await fingers.move(2, 1700, 800)
        await fingers.tap(...switchAt)
        await game.run(300)
    }
    await push()
    expect([await shots(game) > 0, await isUp(game)]).toEqual([true, true])
    for(const name of ['Campaign_01_Room_002', firstRoom]) {
        await game.page.evaluate(name => room().switchScene(name), name)
        await game.runUntilActive(name)
        await setUp(game)
        await game.run(3000)
        expect([await shots(game), await isUp(game), await isOn(game)], name).toEqual([0, false, false])
        expect((await overlay(game)).right[0].isLit, 'does not look as if it fired').toBe(false)
        await fingers.move(2, 1510, 800)
        await game.run(50)
        // The swarm takes 6 s until it is ready again.
        await game.page.evaluate(() => { const [p] = room().players; p.heat = 0; p.tank.triggeredEquipmentGroup(0)[0][0].lastUsedAt = -1e6 })
        await fingers.move(2, 1700, 800)
        await game.run(500)
        expect(await shots(game), 'fires again').toBeGreaterThan(0)
        await fingers.tap(...switchAt)
        expect(await isUp(game)).toBe(true)
    }

    const input = () => game.page.evaluate(() => { const { throttle, triggers } = room().players[0]._input.request(); return [Math.round(throttle * 100) / 100, triggers?.includes(true) ?? false] })
    expect(await input()).toEqual([1, true])
    await fingers.cancel()
    await game.run(17)
    expect(await input()).toEqual([0, false])
    expect(await isOn(game)).toBe(false)

    await push()
    expect(await input()).toEqual([1, true])
    await game.page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true, configurable: true })
        document.dispatchEvent(new Event('visibilitychange'))
        delete document.hidden
    })
    expect(await input()).toEqual([0, false])

    await fingers.up(1)
    await fingers.up(2)
    await push()
    expect(await input()).toEqual([1, true])
    await game.page.setViewportSize({ width: 390, height: 850 })
    await game.run(600)
    expect(await input()).toEqual([0, false])
    await fingers.move(1, 300, 501)
    await fingers.move(2, 1700, 801)
    await game.run(50)
    expect(await input(), 'until the fingers land anew').toEqual([0, false])
})

test('the camera keeps the tank in the centre of every room', async ({ game }) => {
    // The camera moves when it is drawn.
    game.framesPerDrawing = 1
    await start(game, 'Wasp')
    for(let i = 1; i <= 7; i++) {
        if(i > 1) await game.switchRoom(`Campaign_01_Room_00${i}`)
        await game.page.evaluate(() => { closeExits(); toughen(room().players[0]) })
        for(const [x, y] of [[54, 54], [1000, 500], [1860, 960]]) {
            await game.page.evaluate(([x, y]) => { const [p] = room().players; place(p, x, y); p._speed = p.tank.maxSpeed }, [x, y])
            await game.run(100)
            const { offset, view } = await game.page.evaluate(() => {
                const { worldView: v } = room().cameras.main, [p] = room().players
                return { offset: Math.hypot(v.centerX - p.x, v.centerY - p.y), view: [v.width, v.height] }
            })
            expect(offset, `room ${i} at ${x}, ${y}`).toBeLessThan(5)
            expect(view).toEqual([1280, 720])
        }
    }
})

test('touching does not move the page, and only a phone held upright shows the hint', async ({ game }) => {
    const fingers = await start(game, 'Wasp')
    const page = () => game.page.evaluate(() => [scrollX, scrollY, visualViewport.scale, visualViewport.offsetTop])
    for(const [x, y] of [[300, 300], [-100, 500], [1000, 900]]) {
        await fingers.down(1, x, y)
        for(let i = 1; i <= 5; i++) await fingers.move(1, x + i * 20, y - i * 60)
        await fingers.up(1)
        await fingers.tap(x, y)
        await fingers.tap(x, y)
        // Two fingers apart.
        await fingers.down(1, x, y)
        await fingers.down(2, x + 100, y)
        for(let i = 1; i <= 5; i++) await fingers.move(2, x + 100 + i * 60, y)
        await fingers.up(1)
        await fingers.up(2)
        expect(await page()).toEqual([0, 0, 1, 0])
    }
    const hint = game.page.getByText('Please turn your phone')
    await expect(hint).toBeHidden()
    await game.page.setViewportSize({ width: 390, height: 850 })
    await expect(hint).toBeVisible()
    const before = await game.page.evaluate(() => room().time.now)
    await game.run(500)
    expect(await game.page.evaluate(() => room().time.now), 'the game goes on').toBeGreaterThan(before)
    await game.page.setViewportSize({ width: 850, height: 390 })
    await expect(hint).toBeHidden()
})
