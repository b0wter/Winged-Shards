const { test, expect, firstRoom, rule } = require('./game')

/** The tank of player 0 at 700, 500 and nobody else. `held` has the trigger groups that did something, frame by frame. */
async function setUp(game) {
    await game.page.evaluate(() => {
        closeExits()
        room().enemies.slice().forEach(e => e.kill())
        window.player = room().players[0]
        player.setAngle(0)
        place(player, 700, 500)
        window.counter = countShots(room().colliders.playerProjectiles)
        window.held = []
        watchTriggers((group, number) => { if(number === 0) held.push(group) })
    })
    await game.aim(1400, 500)
    await game.run(1000)
}
const heldGroups = game => game.page.evaluate(() => held.splice(0))
const shots = game => game.page.evaluate(() => { const { shots } = counter; counter.shots = 0; return shots })
const loseFocus = game => game.page.evaluate(() => { window.dispatchEvent(new Event('blur')) })
const hide = game => game.page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    delete document.hidden
})
/** Lets go of all buttons where the page does not hear of it. */
const loseRelease = async game => {
    await game.page.evaluate(() => { window.deaf = e => e.stopImmediatePropagation(); window.addEventListener('mouseup', deaf, true) })
    for(const button of ['left', 'right']) await game.page.mouse.up({ button })
    await game.page.evaluate(() => { window.removeEventListener('mouseup', deaf, true) })
}

test('a click between two frames counts for one of them, for every trigger', rule, async ({ game }) => {
    await game.start('Hornet')
    await setUp(game)
    for(const [group, button] of ['left', 'right'].entries()) {
        await game.page.mouse.down({ button })
        await game.page.mouse.up({ button })
        await game.run(100)
        expect(await heldGroups(game), button).toEqual([group])
    }
    for(const [i, key] of ['KeyQ', 'KeyE', 'KeyF', 'KeyG'].entries()) {
        await game.page.keyboard.press(key)
        await game.run(100)
        expect(await heldGroups(game), key).toEqual([2 + i])
    }
    // A tap: one bolt, and not a second one.
    expect(await shots(game)).toBe(1)
    await game.run(1000)
    expect(await shots(game)).toBe(0)
})

test('letting go and pressing again between two frames fires the charge and starts the next one', rule, async ({ game }) => {
    await game.start('Hornet')
    await setUp(game)
    await game.page.mouse.down()
    await game.run(500)
    expect(await shots(game)).toBe(0)
    await game.page.mouse.up()
    await game.page.mouse.down()
    await game.run(1000)
    expect([await shots(game), await game.page.evaluate(() => player._mounted[0].equipment.charge > 0.2)]).toEqual([1, true])
    // And a click right after it.
    await game.page.mouse.up()
    await game.page.mouse.down()
    await game.page.mouse.up()
    await game.run(100)
    expect(await shots(game)).toBe(1)
    await game.run(1000)
    expect(await shots(game)).toBe(0)
})

test('a click between two frames fires an ordinary weapon once', rule, async ({ game }) => {
    await game.start('Wasp')
    await setUp(game)
    await game.page.mouse.down()
    await game.page.mouse.up()
    await game.run(2000)
    // The three bolts of one trigger.
    expect(await shots(game)).toBe(3)
})

for(const [what, interrupt] of [['loses its focus', loseFocus], ['is hidden', hide]])
    test(`when the page ${what}, everything held needs a new press`, rule, async ({ game }) => {
        await game.start('Hornet')
        await setUp(game)
        const charge = () => game.page.evaluate(() => player._mounted[0].equipment.charge)
        for(const isLost of [true, false]) {
            await game.page.mouse.down()
            await game.page.mouse.down({ button: 'right' })
            await game.page.keyboard.down('KeyQ')
            await game.run(900)
            expect(await charge()).toBeGreaterThan(0.5)
            expect(new Set(await heldGroups(game))).toEqual(new Set([0, 1, 2]))
            await interrupt(game)
            if(isLost) await loseRelease(game)
            // Movements tell the browser's state of the buttons, held keys are repeated.
            await game.run(100)
            await game.aim(1400, 510)
            await game.page.keyboard.down('KeyQ')
            await game.run(8000)
            expect([await shots(game), await charge(), await heldGroups(game)], 'afterwards').toEqual([0, undefined, []])
            if(!isLost) for(const button of ['left', 'right']) await game.page.mouse.up({ button })
            await game.page.keyboard.up('KeyQ')
            await game.run(100)
            expect(await shots(game), 'let go').toBe(0)
            // The very next press counts.
            await game.page.mouse.down()
            await game.page.keyboard.down('KeyQ')
            await game.run(300)
            expect(new Set(await heldGroups(game))).toEqual(new Set([0, 2]))
            await game.page.mouse.up()
            await game.page.keyboard.up('KeyQ')
            await game.run(100)
            expect(await shots(game), 'pressed again').toBe(1)
            await game.run(1000)
            await heldGroups(game)
        }
    })

test('letting go outside of the window fires while the page keeps its focus', rule, async ({ game }) => {
    await game.start('Hornet')
    await setUp(game)
    await game.page.mouse.down()
    await game.run(500)
    // Browsers send this to the window for a button that was pressed in the page. Headless ones do not.
    await loseRelease(game)
    await game.page.evaluate(() => { document.documentElement.dispatchEvent(new MouseEvent('mouseup', { button: 0, clientX: -50, clientY: 300, bubbles: true })) })
    await game.run(50)
    expect(await shots(game)).toBe(1)
})

test('losing the focus lowers the barrier until the next press', rule, async ({ game }) => {
    await game.start('Bumblebee')
    await setUp(game)
    const isUp = () => game.page.evaluate(() => player.barrier.isUp)
    await game.page.mouse.down({ button: 'right' })
    await game.run(100)
    expect(await isUp()).toBe(true)
    await loseFocus(game)
    await game.aim(1400, 510)
    await game.run(500)
    expect(await isUp()).toBe(false)
    await game.page.mouse.up({ button: 'right' })
    await game.run(50)
    await game.page.mouse.down({ button: 'right' })
    await game.run(100)
    expect(await isUp()).toBe(true)
})

test('a player who loses the focus still counts at the exits', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Hornet')
    await setUp(game)
    await game.page.evaluate(() => { delete room().exits.update; place(room().players[1], 1710, 60) })
    await game.run(500)
    for(const interrupt of [loseFocus, hide]) {
        await interrupt(game)
        await game.run(500)
        expect(await game.page.evaluate(() => room().scene.key)).toBe(firstRoom)
    }
})
