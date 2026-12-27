const { test, expect, rule } = require('./game')

test('one set of bars serves all rooms, redraws only what changes and ends with the run', rule, async ({ game }) => {
    await game.start('Broadsword')
    await game.switchRoom('Campaign_01_Room_002')
    const redrawn = await game.page.evaluate(() => {
        const [player] = room().players, drawn = []
        for(const { scene } of game.scene.scenes)
            for(const bar of game.scene.getScene(scene.key).children.list.filter(c => c.type === 'Graphics' && c.draw)) {
                const draw = bar.draw
                bar.draw = function() { drawn.push(`${scene.key} ${this.constructor.name}`); draw.call(this) }
            }
        return [player.shieldValue, player.hull.front, player.structureValue, player.heatValue].map(value => {
            value.current = 10
            return drawn.splice(0).join()
        })
    })
    expect(redrawn).toEqual(['HudScene ShieldBar', 'HudScene HullBar', 'HudScene StructureBar', 'HudScene HeatBar'])

    // Until the bars show every side, the hull bar shows the one with the lowest share. The rear of a Broadsword has 20 points.
    const hullBar = points => game.page.evaluate(points => {
        setHull(room().players[0], points)
        return game.scene.getScene('HudScene').plates[0].hullBar.text.text.trim()
    }, points)
    expect(await hullBar()).toBe('100 / 100')
    expect(await hullBar({ front: 60, left: 75, right: 75, rear: 15 })).toBe('60 / 100')
    expect(await hullBar({ front: 60, left: 75, right: 75, rear: 5 })).toBe('5 / 20')
    expect(await hullBar({ front: 60, left: 0, right: 75, rear: 5 })).toBe('0 / 75')

    await game.page.evaluate(() => room().players[0].kill())
    await game.runUntilActive('DefeatScene')
    await game.run(100)
    expect(await game.page.evaluate(() => game.scene.isActive('HudScene'))).toBe(false)
})
