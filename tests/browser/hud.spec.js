const { test, expect, firstRoom, rule } = require('./game')

const [green, yellow, red] = ['#3fae2a', '#e0b020', '#d83a2e']

/** What the drawing of a tank and its numbers show. The filling is in px from the centre, a broken side has none. */
const tankOf = (game, player = 0) => game.page.evaluate(player => {
    const { drawing, box, shieldNumbers, fillings, frames, numbers } = game.scene.getScene('HudScene').plates[player].tankPlate
    const hex = color => '#' + color.toString(16).padStart(6, '0')
    const side = (name, length) => ({
        text: numbers[name].text, color: numbers[name].style.color,
        filling: fillings[name].visible ? { px: fillings[name].scale * length, color: hex(fillings[name].fillColor) } : undefined,
        isFramed: frames[name].visible, isRed: frames[name].visible && frames[name].isFilled
    })
    return {
        angle: drawing.angle, alpha: drawing.alpha,
        sides: { front: side('front', 20), left: side('left', 17), right: side('right', 17), rear: side('rear', 20) },
        // One text, because all four places show the same.
        shield: box && { text: [...new Set(Object.values(shieldNumbers).map(n => n.text))].join(' and '), px: box.visible ? box.lineWidth : 0, inner: [box.width - box.lineWidth, box.height - box.lineWidth] }
    }
}, player)

const setPoints = (game, points) => game.page.evaluate(points => setHull(room().players[0], points), points)
const pacify = game => game.page.evaluate(() => {
    closeExits()
    room().enemies.slice().forEach(e => e.kill())
})

test('one set of bars serves all rooms, redraws only what changes and ends with the run', rule, async ({ game }) => {
    await game.start('Broadsword')
    const listeners = () => game.page.evaluate(() => game.events.listenerCount('poststep'))
    const withBars = await listeners()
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
    expect(redrawn).toEqual(['', '', 'HudScene StructureBar', 'HudScene HeatBar'])

    await game.page.evaluate(() => room().players[0].kill())
    await game.runUntilActive('DefeatScene')
    await game.run(100)
    expect(await game.page.evaluate(() => game.scene.isActive('HudScene'))).toBe(false)
    expect(await listeners(), 'the drawing no longer turns').toBe(withBars - 1)
})

test('every side is filled by its own share, in the colour of its state', rule, async ({ game }) => {
    await game.start('Broadsword')
    await pacify(game)
    const max = { front: 100, left: 75, right: 75, rear: 20 }, reach = { front: 20, left: 17, right: 17, rear: 20 }
    for(const [share, color] of [[1, green], [0.51, green], [0.5, yellow], [0.26, yellow], [0.25, red], [0.2, red], [0.01, red]]) {
        await setPoints(game, Object.fromEntries(Object.entries(max).map(([side, points]) => [side, points * share])))
        const { sides } = await tankOf(game)
        for(const [side, shown] of Object.entries(sides))
            expect(shown, `${side} at ${share}`).toEqual({
                text: String(Math.ceil(max[side] * share)), color, isFramed: false, isRed: false,
                filling: { px: expect.closeTo(Math.max(3, reach[side] * share), 5), color }
            })
    }
    await setPoints(game, { front: 100, left: 0.4, right: 1e-14, rear: 0 })
    const { sides } = await tankOf(game)
    expect(sides.left).toMatchObject({ text: '1', isFramed: false, filling: { px: expect.closeTo(3, 5) } })
    for(const side of ['right', 'rear'])
        expect(sides[side], side).toMatchObject({ text: '0', color: red, isFramed: true, filling: undefined })
})

test('a hit only changes its side, and a side that breaks blinks once for a second', rule, async ({ game }) => {
    await game.start('Hornet')
    await pacify(game)
    const hit = (side, damage) => game.page.evaluate(async ([side, damage]) => {
        const { Damage } = await import('/rules/damage.ts')
        room().players[0].takeDamage(new Damage(damage, 0, 0, 0), side)
    }, [side, damage])
    const full = await tankOf(game)
    await hit('left', 50)
    const shielded = await tankOf(game)
    expect(shielded.sides, 'the shield takes the hit').toEqual(full.sides)
    expect(shielded.shield.text).not.toBe(full.shield.text)

    await game.page.evaluate(() => { room().players[0].shields = 0 })
    for(const side of ['front', 'left', 'right', 'rear']) {
        const before = await tankOf(game)
        await hit(side, 10)
        const { sides, shield } = await tankOf(game)
        expect(sides[side].text, side).not.toBe(before.sides[side].text)
        expect(sides[side].filling.px, side).toBeLessThan(before.sides[side].filling.px)
        expect({ ...sides, [side]: before.sides[side] }, side).toEqual(before.sides)
        expect(shield.px).toBe(before.shield.px)
    }

    await setPoints(game, { front: 100, left: 80, right: 80, rear: 0 })
    const blinks = []
    for(let i = 0; i < 12; i++) {
        blinks.push((await tankOf(game)).sides.rear.isRed)
        await game.run(100)
        // More hits on the hole do not start it again.
        if(i === 5) await hit('rear', 1)
    }
    expect(blinks[0]).toBe(true)
    expect(blinks.filter((isRed, i) => isRed && !blinks[i - 1]).length, `times that it is red: ${blinks}`).toBe(3)
    expect(blinks[11], 'after a second').toBe(false)
    expect((await tankOf(game)).sides.front.isRed).toBe(false)

    // The drawing follows the points upwards too.
    await setPoints(game, { front: 100, left: 80, right: 80, rear: 35 })
    expect((await tankOf(game)).sides).toEqual(full.sides)
})

test('the box around the tank shows the shield, and only tanks with a shield have one', rule, async ({ game }) => {
    await game.start('Hornet')
    await pacify(game)
    const at = share => game.page.evaluate(share => { const { shieldValue } = room().players[0]; shieldValue.current = shieldValue.max * share }, share)
    const max = await game.page.evaluate(() => room().players[0].shieldValue.max)
    for(const [share, px] of [[1, 10], [0.5, 5], [0.25, 2.5], [0.01, 1], [0.4 / max, 1], [0, 0]]) {
        await at(share)
        const { shield } = await tankOf(game)
        expect(shield, `${share} of the shield`).toEqual({ text: String(Math.ceil(max * share)), px: expect.closeTo(px, 5), inner: [expect.closeTo(44, 5), expect.closeTo(38, 5)] })
    }
    await game.run(3000)
    const { shield } = await tankOf(game)
    expect(Number(shield.text), 'it recharges').toBeGreaterThan(0)
    expect(shield.px).toBeGreaterThanOrEqual(1)
})

test('the box flashes once when the shield is gone, and again only after a recharge above 10 %', rule, async ({ game }) => {
    await game.start('Wasp')
    await pacify(game)
    await game.page.evaluate(() => {
        toughen(room().players[0])
        window.flashes = []
        let isFlashing = false
        game.events.on('prerender', () => {
            const { time } = game.loop, { box, emptyBox } = game.scene.getScene('HudScene').plates[0].tankPlate, white = [box, emptyBox].filter(b => b.strokeColor === 0xffffff).length
            if(white === 1) throw new Error('only one of the two boxes is white')
            if(white === 2 && !isFlashing) flashes.push({ start: time })
            if(white === 0 && isFlashing) flashes.at(-1).ms = time - flashes.at(-1).start
            isFlashing = white === 2
        })
    })
    const flashes = async () => {
        await game.run(670)
        return game.page.evaluate(() => flashes.splice(0).map(f => f.ms))
    }
    // The tank recharges its shield in the same frame.
    const hit = damage => game.page.evaluate(async damage => {
        const { Damage } = await import('/rules/damage.ts')
        room().players[0].takeDamage(new Damage(damage, 0, 0, 0), 'front')
    }, damage)
    const recharge = share => game.page.evaluate(share => { const { shieldValue } = room().players[0]; shieldValue.current = shieldValue.max * share }, share)
    const colors = () => game.page.evaluate(() => { const { box, emptyBox } = game.scene.getScene('HudScene').plates[0].tankPlate; return [box.strokeColor, emptyBox.strokeColor] })
    const before = await colors()

    expect(await flashes(), 'start of the run').toEqual([])
    await hit(50)
    expect(await flashes(), 'shield left').toEqual([])
    await hit(1000)
    const [ms, ...more] = await flashes()
    expect(Math.abs(ms - 300), `${ms} ms`).toBeLessThanOrEqual(50)
    expect(more).toEqual([])
    expect(await colors()).toEqual(before)
    for(let i = 0; i < 4; i++) {
        await hit(1000)
        expect(await flashes(), 'under fire').toEqual([])
    }
    await recharge(0.09)
    await hit(1000)
    expect(await flashes(), 'after 9 %').toEqual([])
    for(const name of ['Campaign_01_Room_002', firstRoom]) {
        await game.switchRoom(name)
        expect(await flashes(), `${name} without a shield`).toEqual([])
    }
    await recharge(0.11)
    await game.switchRoom('Campaign_01_Room_002')
    expect(await flashes(), 'room change with a shield').toEqual([])
    await hit(1000)
    expect(await flashes(), 'after 11 %').toHaveLength(1)
})

for(const tank of ['Broadsword', 'Claymore'])
    test(`${tank} has neither box nor shield number`, rule, async ({ game }) => {
        await game.start(tank)
        expect((await tankOf(game)).shield).toBeUndefined()
        expect(await game.page.evaluate(() => game.scene.getScene('HudScene').children.list.filter(c => c.style?.color === '#7dc4fb').length)).toBe(0)
    })

test('the texts of the points are only drawn again when they change', rule, async ({ game }) => {
    await game.start('Hornet')
    await pacify(game)
    const drawn = await game.page.evaluate(() => {
        const { shieldNumbers, numbers } = game.scene.getScene('HudScene').plates[0].tankPlate
        window.drawn = 0
        for(const text of [...Object.values(shieldNumbers), ...Object.values(numbers)]) {
            const update = text.updateText
            text.updateText = function() { window.drawn++; return update.call(this) }
        }
        const { front } = room().players[0].hull
        front.current = front.max
        return window.drawn
    })
    expect(drawn, 'a write without a change').toBe(0)
    await game.run(500)
    expect(await game.page.evaluate(() => window.drawn), 'a full shield').toBe(0)
    // While it recharges, the four texts are drawn once for every number that they show.
    const left = () => game.page.evaluate(() => Math.ceil(room().players[0].shields))
    await game.page.evaluate(() => { room().players[0].shields = 9.5; window.drawn = 0 })
    await game.run(3000)
    const numbers = await left() - 10
    expect(numbers).toBeGreaterThan(2)
    expect(await game.page.evaluate(() => window.drawn), `${numbers} new numbers`).toBe(4 * numbers)
})

test('the drawing points where the tank points, in every frame and room', rule, async ({ game }) => {
    await game.startTeam('Wasp', 'Broadsword')
    // What is about to be drawn, compared with the tank in the room.
    await game.page.evaluate(() => {
        window.off = []
        game.events.on('prerender', () => {
            const r = room(), team = r.registry.get('team')
            for(const player of r.players ?? [])
                if(player.active) {
                    const { drawing } = game.scene.getScene('HudScene').plates[team.indexOf(player._state)].tankPlate
                    off.push(Math.abs((player.angle - drawing.angle + 540) % 360 - 180))
                }
        })
    })
    const largest = () => game.page.evaluate(() => ({ frames: off.length, largest: Math.max(...off.splice(0)) }))
    for(const name of ['Campaign_01_Room_002', firstRoom]) {
        await pacify(game)
        const before = await tankOf(game)
        await game.pads.sticks(0, { left: [1, 0] })
        await game.hold('KeyD', 700)
        await game.pads.sticks(0, {})
        const turned = await tankOf(game)
        expect(Math.abs(turned.angle - before.angle), 'it turns').toBeGreaterThan(45)
        expect((await tankOf(game, 1)).angle).not.toBeCloseTo(turned.angle, 0)
        const { frames, largest: angle } = await largest()
        expect(frames).toBeGreaterThan(20)
        expect(angle, `before ${name}`).toBeLessThan(2)
        await game.switchRoom(name)
        expect((await largest()).largest, name).toBeLessThan(2)
    }
})

test('the drawing of a destroyed tank stays as it was', rule, async ({ game }) => {
    await game.startTeam('Wasp', 'Hornet')
    await pacify(game)
    const angle = await game.page.evaluate(() => {
        const [, mate] = room().players
        mate.setAngle(130)
        setHull(mate, { front: 60, left: 0, right: 20, rear: 35 })
        mate.shieldValue.current = mate.shieldValue.max / 2
        return mate.angle
    })
    await game.run(1200)
    await game.page.evaluate(() => room().players[1].kill())
    await game.run(100)
    const destroyed = await tankOf(game, 1)
    expect(destroyed).toMatchObject({ angle: expect.closeTo(angle, 1), alpha: expect.closeTo(0.3, 5), sides: { left: { isFramed: true }, front: { text: '60' } } })
    expect(destroyed.shield.px).toBeGreaterThan(2)
    for(const name of ['Campaign_01_Room_002', firstRoom]) {
        await game.switchRoom(name)
        expect(await tankOf(game, 1), name).toEqual(destroyed)
    }
})

test('the notices stand over the bar of the structure', rule, async ({ game }) => {
    await game.startTeam('Broadsword', 'Wasp', 'Hornet')
    await pacify(game)
    await game.page.evaluate(() => room().players[1].kill())
    await game.pads.disconnect(1)
    await game.run(300)
    const notices = await game.page.evaluate(() => game.scene.getScene('HudScene').plates.slice(1).map(({ notice, structureBar: bar }) => ({
        text: notice.text, isVisible: notice.visible, place: [notice.x - bar.x, notice.y - bar.y, notice.height - bar.height], right: notice.width
    })))
    expect(notices).toMatchObject([{ text: 'TANK DESTROYED' }, { text: 'NO GAMEPAD, PRESS A BUTTON' }])
    for(const { isVisible, place } of notices)
        expect([isVisible, place]).toEqual([true, [0, 0, 0]])
    expect(notices[0].right, 'covers only the bar').toBeLessThanOrEqual(200)
})

// Both browsers use another font.
test('the points stand in two diamonds, armour inside and shield outside, and their digits do not touch', async ({ game }) => {
    // The Claymore has 140 points in front, the test tank has 1000.
    await game.startTeam('Claymore', 'TEST TEST', 'Hornet')
    const look = () => game.page.evaluate(() => game.scene.getScene('HudScene').plates.map(({ x, structureBar, heatBar, tankPlate: { drawing, shieldNumbers, numbers } }) => {
        // Only what is visible: a text is higher than its digits.
        const digits = (name, text) => {
            const { width, height } = text.canvas, { data } = text.context.getImageData(0, 0, width, height)
            const filled = Array.from({ length: width * height }, (_, i) => [i % width, Math.floor(i / width)]).filter(([px, py]) => data[(py * width + px) * 4 + 3] > 60)
            const [columns, rows] = [filled.map(([px]) => px), filled.map(([, py]) => py)], left = text.x - text.displayOriginX - x, top = text.y - text.displayOriginY
            return { name, text: text.text, left: left + Math.min(...columns), right: left + Math.max(...columns) + 1, top: top + Math.min(...rows), bottom: top + Math.max(...rows) + 1 }
        }
        const texts = [['armour', numbers], ['shield', shieldNumbers ?? {}]].flatMap(([kind, sides]) => Object.entries(sides).map(([side, text]) => digits(`${kind} ${side}`, text)))
        const { x: arrowX, y: arrowY, width, height } = game.scene.getScene('HudScene').children.list.find(c => c.type === 'Triangle' && c.x === x + 198)
        const area = (name, left, top, width, height) => ({ name, left: left - x, right: left - x + width, top, bottom: top + height })
        const fixed = [
            area('drawing', drawing.x - 44, drawing.y - 44, 88, 88), area('arrow', arrowX - width / 2, arrowY - height / 2, width, height),
            ...[structureBar, heatBar].map(b => area(b.constructor.name, b.x, b.y, b.width, b.height))
        ]
        const all = [...fixed, ...texts], distance = (a, b) => Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom)
        return { fixed, texts, structure: digits('structure', structureBar.text), close: texts.flatMap(a => all.filter(b => b !== a && distance(a, b) < 2).map(b => `${a.name} and ${b.name}`)) }
    }))
    const middles = {
        'armour front': [198, 1013], 'armour left': [158, 1027], 'armour right': [238, 1027], 'armour rear': [198, 1041],
        'shield front': [198, 999], 'shield left': [124, 1027], 'shield right': [272, 1027], 'shield rear': [198, 1055]
    }
    const expectPlaces = (tanks, points) => tanks.forEach(({ fixed, texts, structure, close }, i) => {
        expect(close, `player number ${i}`).toEqual([])
        // On its bar, at most 1 px over the lower border (Chromium).
        expect(structure.top).toBeGreaterThanOrEqual(1065)
        expect(structure.bottom).toBeLessThanOrEqual(1078)
        expect(fixed.map(({ name, left, right, top, bottom }) => [name, left, top, right - left, bottom - top])).toEqual([
            ['drawing', 0, 992, 88, 88], ['arrow', 193, 1023.5, 10, 7], ['StructureBar', 98, 1063, 200, 16], ['HeatBar', 303, 998, 64, 78]
        ])
        const { shield, ...armour } = points[i]
        expect(Object.fromEntries(texts.map(t => [t.name, t.text]))).toEqual(Object.fromEntries(Object.keys(armour).flatMap(side => [[`armour ${side}`, armour[side]], ...shield ? [[`shield ${side}`, shield]] : []])))
        for(const { name, left, right, top, bottom } of texts) {
            const [x, y] = middles[name]
            // A "1" is not in the middle of its own width.
            expect(Math.abs((left + right) / 2 - x), `${name}, across`).toBeLessThanOrEqual(1.5)
            expect(Math.abs((top + bottom) / 2 - y), `${name}, down`).toBeLessThanOrEqual(1.5)
            expect(top).toBeGreaterThanOrEqual(992)
        }
    })
    expectPlaces(await look(), [{ front: '140', left: '85', right: '85', rear: '30' }, { front: '1000', left: '1000', right: '1000', rear: '500', shield: '200' }, { front: '100', left: '80', right: '80', rear: '35', shield: '100' }])
    // Shorter numbers stay in the middle, and turning moves nothing.
    await game.page.evaluate(() => {
        room().players.forEach(p => { setHull(p, { front: 99, left: 9, right: 6, rear: 0 }); p.setAngle(130) })
        room().players.slice(1).forEach(p => { p.updateEquipment = () => undefined; p.shields = 8 })
    })
    await game.run(100)
    const short = { front: '99', left: '9', right: '6', rear: '0' }
    expectPlaces(await look(), [short, { ...short, shield: '8' }, { ...short, shield: '8' }])
})

test.describe('on the screen', () => {
    test.use({ viewport: { width: 1920, height: 1080 } })

    test('the drawing has the sizes it should have and stays in its circle', async ({ game }) => {
        game.framesPerDrawing = 1
        await game.start('Hornet')
        await pacify(game)
        await game.page.evaluate(() => {
            const [player] = room().players, { shieldValue } = player
            player.setAngle(0)
            setHull(player, { front: 50, left: 40, right: 80, rear: 0 })
            // Without the recharge.
            shieldValue.current = shieldValue.max / 2
            player.updateEquipment = () => undefined
        })
        // Until the blinking and the fade are over.
        await game.run(2000)
        const pixels = async () => {
            const screenshot = (await game.page.screenshot()).toString('base64')
            return game.page.evaluate(async screenshot => {
                const image = new Image()
                image.src = 'data:image/png;base64,' + screenshot
                await image.decode()
                const context = new OffscreenCanvas(88, 88).getContext('2d')
                context.drawImage(image, -32, -992)
                const { data } = context.getImageData(0, 0, 88, 88)
                const isLike = (i, ...color) => color.every((c, j) => Math.abs(data[i + j] - c) < 40)
                const at = (x, y) => (y * 88 + x) * 4
                const count = (points, ...color) => points.filter(([x, y]) => isLike(at(x, y), ...color)).length
                const reach = (points, ...color) => points.findLastIndex(([x, y]) => isLike(at(x, y), ...color)) + 1
                const right = Array.from({ length: 44 }, (_, i) => [44 + i, 40]), up = Array.from({ length: 44 }, (_, i) => [44, 43 - i]), down = Array.from({ length: 44 }, (_, i) => [44, 44 + i])
                const all = Array.from({ length: 88 * 88 }, (_, i) => [i % 88, Math.floor(i / 88)])
                const far = all.filter(([x, y]) => isLike(at(x, y), 125, 196, 251) || isLike(at(x, y), 255, 255, 255)).map(([x, y]) => Math.hypot(x - 43.5, y - 43.5))
                // Where the arrows are white: beside the box of the drawing, and in the middle of the diamond by row.
                const isWhite = (x, y) => isLike(at(x, y), 255, 255, 255)
                const arrow = all.filter(([x, y]) => isWhite(x, y)).map(([x]) => x - 44)
                context.drawImage(image, -(32 + 198 - 44), -992)
                const diamond = context.getImageData(0, 0, 88, 88).data
                const rows = Array.from({ length: 9 }, (_, i) => 31 + i).map(y => Array.from({ length: 14 }, (_, i) => 37 + i).filter(x => diamond[at(x, y)] > 128).length).filter(width => width > 0)
                return {
                    arrow, rows, front: reach(right, 224, 176, 32), left: reach(up, 224, 176, 32), right: reach(down, 63, 174, 42),
                    box: [count(right, 125, 196, 251), count(up, 125, 196, 251), count(down, 125, 196, 251)], farthest: Math.max(...far)
                }
            }, screenshot)
        }
        const { front, left, right, box, farthest, arrow, rows } = await pixels()
        expect(arrow.length, 'arrow').toBeGreaterThan(10)
        expect(Math.min(...arrow), 'the arrow is at the front').toBeGreaterThan(29)
        expect(rows.length, 'arrow of the diamond').toBeGreaterThan(4)
        expect(rows, 'it points up').toEqual([...rows].sort((a, b) => a - b))
        expect(rows.at(-1)).toBeGreaterThan(rows[0] + 4)
        expect(Math.abs(front - 10), `front ${front}`).toBeLessThanOrEqual(1)
        expect(Math.abs(left - 8.5), `left ${left}`).toBeLessThanOrEqual(1)
        expect(Math.abs(right - 17), `right ${right}`).toBeLessThanOrEqual(1)
        box.forEach(px => expect(Math.abs(px - 5), `box ${box}`).toBeLessThanOrEqual(1))
        expect(farthest).toBeLessThanOrEqual(44)
    })
})
