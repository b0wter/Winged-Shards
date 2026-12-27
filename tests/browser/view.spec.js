const { test, expect } = require('./game')

/** Average brightness on the screen of the tiles that are in the line of sight, and of the others. */
async function brightness(game) {
    const screenshot = (await game.page.screenshot()).toString('base64')
    return game.page.evaluate(async screenshot => {
        const image = new Image()
        image.src = 'data:image/png;base64,' + screenshot
        await image.decode()
        const context = new OffscreenCanvas(image.width, image.height).getContext('2d')
        context.drawImage(image, 0, 0)
        const view = room().cameras.main.worldView, groups = { lit: [], dark: [] }
        for(const tile of room().layers.find(l => l.layer.name === 'terrain').layer.data.flat()) {
            const [x, y] = [tile.pixelX - view.x, tile.pixelY - view.y]
            // The interface covers the bottom of the screen.
            if(tile.index < 0 || x < 0 || y < 0 || x + tile.width > image.width || y + tile.height > image.height - 120) continue
            const { data } = context.getImageData(x, y, tile.width, tile.height)
            groups[tile.alpha === 1 ? 'lit' : 'dark'].push(data.reduce((sum, value, i) => i % 4 === 3 ? sum : sum + value, 0) / (data.length * 0.75))
        }
        const average = values => values.reduce((a, b) => a + b, 0) / values.length
        return { lit: average(groups.lit), dark: average(groups.dark) }
    }, screenshot)
}

for(const [renderer, query] of [['WebGL', ''], ['Canvas', '?renderer=canvas']])
    test(`the line of sight is visible and follows the tank with ${renderer}`, async ({ game, browserName, headless }) => {
        test.skip(renderer === 'WebGL' && browserName === 'firefox' && headless, 'Firefox has no WebGL without a window')
        await game.start('Broadsword', query)
        expect(await game.page.evaluate(() => window.game.renderer.gl ? 'WebGL' : 'Canvas')).toBe(renderer)
        await game.page.evaluate(() => {
            closeExits()
            room().enemies.slice().forEach(e => e.kill())
        })
        const views = new Set()
        for(const [x, y] of [[300, 300], [960, 540], [1500, 700]]) {
            await game.page.evaluate(([x, y]) => place(room().players[0], x, y), [x, y])
            await game.run(700)
            const { own, view } = await game.page.evaluate(([x, y]) => {
                const terrain = room().layers.find(l => l.layer.name === 'terrain')
                return { own: terrain.getTileAtWorldXY(x, y).alpha, view: terrain.layer.data.flat().map(tile => tile.alpha).join() }
            }, [x, y])
            expect(own, `tile under the tank at ${x}, ${y}`).toBe(1)
            views.add(view)
            const { lit, dark } = await brightness(game)
            expect(dark, `tank at ${x}, ${y}`).toBeLessThan(lit * 0.6)
        }
        expect(views.size, 'every position has its own view').toBe(3)
    })

for(const [width, height] of [[1920, 950], [1366, 640], [1000, 1000]])
    test.describe(`window of ${width} x ${height}`, () => {
        test.use({ viewport: { width, height } })

        test('the interface is visible and aiming is accurate', async ({ game }) => {
            await game.start('Broadsword')
            const bottom = await game.page.evaluate(() => {
                const canvas = window.game.canvas.getBoundingClientRect()
                const { structureBar, heatBar, tankPlate: { drawing } } = window.game.scene.getScene('HudScene').plates[0]
                const bars = [structureBar, heatBar, { y: drawing.y, height: 44 }]
                place(room().players[0], 900, 500)
                room().players[0].setAngle(0)
                return canvas.y + Math.max(...bars.map(b => b.y + b.height)) * canvas.height / window.game.scale.height
            })
            expect(bottom).toBeLessThanOrEqual(height)
            await game.aim(1200, 800)
            // The turret needs time for the way.
            await game.run(500)
            const angle = await game.page.evaluate(() => room().players[0].angle + room().players[0]._turretSprite.angle)
            expect(angle).toBeCloseTo(45, 0)
        })
    })
