// Starts the game in a browser and controls its clock, so results do not depend on the speed of the machine.
const { test: base, expect } = require('@playwright/test')

const firstRoom = 'Campaign_01_Room_001'

/** For tests of rules, which do not depend on the renderer. They only run in Firefox. */
const rule = { tag: '@rule' }

/** Buttons in the standard layout of the browsers. */
const buttonNames = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT']

/** Simulated gamepads with the standard layout. They replace the ones of the browser. */
class Pads {
    constructor(page) { this.page = page }

    /** Like in Firefox, a gamepad can appear with a button that is already held. */
    async connect(index, button) {
        await this.page.evaluate(([index, pressed]) => {
            window.pads ??= []
            navigator.getGamepads = () => window.pads
            for(let i = 0; i < index; i++) window.pads[i] ??= null
            const buttons = Array.from({ length: 17 }, (_, i) => ({ value: i === pressed ? 1 : 0 }))
            window.pads[index] = { index, id: `Test gamepad ${index}`, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons }
        }, [index, buttonNames.indexOf(button)])
    }

    async disconnect(index) { await this.page.evaluate(index => { window.pads[index] = null }, index) }

    /** Moves the sticks. Right and down are positive. */
    async sticks(index, { left = [0, 0], right = [0, 0] }) {
        await this.page.evaluate(([index, axes]) => { window.pads[index].axes = axes }, [index, [...left, ...right]])
    }

    async button(index, name, value) {
        await this.page.evaluate(([index, button, value]) => { window.pads[index].buttons[button].value = value }, [index, buttonNames.indexOf(name), value])
    }
}

class Game {
    /** Drawing takes most of the time, so only one of `framesPerDrawing` frames is drawn. */
    constructor(page, framesPerDrawing) {
        this.page = page
        this.framesPerDrawing = framesPerDrawing
        this.pads = new Pads(page)
    }

    /** Loads the game and picks a tank by its model name, like a player would. `query` is added to the address. */
    async start(tank, query = '') {
        await this.load(query)
        await this.selectTank(tank)
    }

    /** Like `start` for several players, who use the gamepads 0, 1, ... from player number 1 on. */
    async startTeam(...tanks) {
        await this.load()
        await this.openSelection()
        await this.chooseTanks(...tanks)
        await this.press('KeyQ')
        await this.enterFirstRoom()
    }

    async load(query = '') {
        await this.page.clock.install()
        await this.page.addInitScript(() => {
            // Fixed random numbers (mulberry32).
            let seed = 1
            Math.random = () => {
                let t = seed += 0x6D2B79F5
                t = Math.imul(t ^ t >>> 15, t | 1)
                t ^= t + Math.imul(t ^ t >>> 7, t | 61)
                return ((t ^ t >>> 14) >>> 0) / 4294967296
            }
        })
        await this.page.goto('/' + query)
        // The clock keeps running until this call arrives, so it needs a margin.
        await this.page.clock.pauseAt(await this.page.evaluate(() => Date.now() + 10_000))
    }

    /** Continues from a freshly loaded page to the first room. */
    async selectTank(tank) {
        await this.openSelection()
        await this.chooseTanks(tank)
        await this.press('KeyQ')
        await this.enterFirstRoom()
    }

    async enterFirstRoom() {
        await this.runUntilActive(firstRoom)
        await this.run(500)
    }

    /** Continues from a freshly loaded page to the tank selection. */
    async openSelection() {
        await this.page.waitForFunction(() => document.querySelector('canvas'))
        await this.page.evaluate(async framesPerDrawing => {
            window.game = (await import(document.querySelector('script[src*="main.ts"]').src)).default
            const { events, renderer, scene } = window.game
            let frame = 0
            events.on('prestep', () => frame++)
            for(const [object, name] of [[renderer, 'preRender'], [scene, 'render'], [renderer, 'postRender']]) {
                const draw = object[name]
                object[name] = function(...args) { if(frame % framesPerDrawing === 0) draw.apply(this, args) }
            }
            window.room = () => window.game.scene.getScenes(true)[0]
            window.place = (entity, x, y) => { entity.setPosition(x, y); entity.body.reset(x, y) }
            const eachSide = value => Object.fromEntries(['front', 'left', 'right', 'rear'].map(side => [side, value(side)]))
            const sum = sides => Object.values(sides).reduce((a, b) => a + b)
            window.sidesOf = entity => eachSide(side => entity.hull[side].current)
            window.sidesLost = entity => eachSide(side => entity.hull[side].remaining)
            // All sides together. They do not tell which one was hit.
            window.hullOf = entity => sum(sidesOf(entity))
            window.hullLost = entity => sum(sidesLost(entity))
            // `points` for all sides or by side, full without it.
            window.setHull = (entity, points) => { eachSide(side => entity.hull[side].current = points?.[side] ?? points ?? entity.hull[side].max) }
            window.toughen = entity => { eachSide(side => entity.hull[side].max = 1e6); setHull(entity) }
            window.closeExits = () => { room().exits.update = () => undefined }
            // Leaves a single enemy without a shield that survives everything. It neither moves nor fires unless `active`.
            window.keepOneEnemy = (active = false) => {
                const [enemy, ...others] = room().enemies
                others.forEach(e => e.kill())
                enemy.shields = 0
                toughen(enemy)
                if(!active)
                    enemy._ai.compute = () => ({ desiredAngle: enemy.angle, desiredVelocity: { x: 0, y: 0 }, equipmentTriggers: [], route: [] })
                return enemy
            }
            // Adds a second player with the given tank and no gamepad.
            window.addTeammate = (tank, x, y, angle) => {
                const { template } = game.scene.getScene('TankSelectionScene').selectors.find(s => s.template.tank.modelName === tank)
                const team = room().registry.get('team')
                team[1] = new (team[0].constructor)(template.instantiate())
                game.scene.getScene('HudScene').addPlate(team[1], 1)
                const mate = room().createPlayer(x, y, angle, 1)
                room().players.push(mate)
                return mate
            }
            // Pulls the trigger of a group once, whatever the input device says.
            window.fireGroup = (player, group) => player._mounted.filter(m => m.group === group).forEach(({ equipment, mount }) => equipment.trigger(mount, room().time.now))
            // Calls `onHeld(group, playerNumber)` in every frame for every trigger that does something, whether or not it has equipment.
            window.watchTriggers = onHeld => {
                const player = room().players[0].constructor.prototype, { handleTriggers } = player
                player.handleTriggers = function(triggers, ...args) {
                    triggers.forEach((trigger, group) => { if(trigger === 'held') onHeld(group, this.playerNumber) })
                    return handleTriggers.call(this, triggers, ...args)
                }
            }
            // Counts what is added to a projectile group from now on.
            window.countShots = group => {
                const counter = { shots: 0 }, add = group.add
                group.add = function(...args) { counter.shots++; return add.apply(this, args) }
                return counter
            }
        }, this.framesPerDrawing)
        await this.runUntilActive('TankSelectionScene')
    }

    /** Moves the choice of every player to a tank, given by its model name. All but the first join with a gamepad and confirm. */
    async chooseTanks(...tanks) {
        for(const [player, tank] of tanks.entries()) {
            const pad = player - 1
            if(player > 0) {
                await this.pads.connect(pad)
                await this.tap(pad, 'A')
            }
            const distance = () => this.page.evaluate(([player, tank]) =>
                room().selectors.findIndex(s => s.template.tank.modelName === tank) - room().slots[player].tank, [player, tank])
            for(let steps = 0, way; (way = await distance()) !== 0; steps++) {
                expect(steps, `tank "${tank}" can be selected`).toBeLessThan(10)
                if(player === 0) await this.press(way > 0 ? 'KeyD' : 'KeyA')
                else await this.push(pad, [Math.sign(way), 0])
            }
            if(player > 0) await this.tap(pad, 'A')
        }
    }

    /** Lets the given time pass in the game, in milliseconds. */
    async run(ms) { await this.page.clock.runFor(ms) }

    async runUntilActive(scene) {
        await expect(async () => {
            await this.run(100)
            expect(await this.page.evaluate(scene => game.scene.isActive(scene), scene), `${scene} is active`).toBe(true)
        }).toPass({ timeout: 30_000, intervals: [10] })
    }

    async hold(key, ms) {
        await this.page.keyboard.down(key)
        await this.run(ms)
        await this.page.keyboard.up(key)
    }

    async press(key) {
        await this.hold(key, 50)
        await this.run(50)
    }

    /** Presses a button of a gamepad and lets go. */
    async tap(pad, button) {
        await this.pads.button(pad, button, 1)
        await this.run(50)
        await this.pads.button(pad, button, 0)
        await this.run(50)
    }

    /** Pushes the left stick of a gamepad and lets go. */
    async push(pad, left) {
        await this.pads.sticks(pad, { left })
        await this.run(50)
        await this.pads.sticks(pad, {})
        await this.run(50)
    }

    /** Moves the mouse to a position in the room. */
    async aim(x, y) {
        const [pageX, pageY] = await this.page.evaluate(([x, y]) => {
            const canvas = game.canvas.getBoundingClientRect(), camera = room().cameras.main, scale = canvas.width / game.scale.width
            return [canvas.x + (x - camera.worldView.x) * camera.zoom * scale, canvas.y + (y - camera.worldView.y) * camera.zoom * scale]
        }, [x, y])
        await this.page.mouse.move(pageX, pageY)
    }

    /** Holds the left mouse button, then waits until the last shot has landed. */
    async fire(ms) {
        await this.page.mouse.down()
        await this.run(ms)
        await this.page.mouse.up()
        await this.run(1500)
    }

    async switchRoom(name) {
        await this.page.evaluate(name => room().switchScene(name), name)
        await this.runUntilActive(name)
        await this.run(500)
    }
}

const test = base.extend({
    game: async ({ page }, use, { tags }) => {
        const errors = []
        page.on('pageerror', e => errors.push(e.stack || String(e)))
        page.on('console', m => { if(m.type() === 'error') errors.push(m.text()) })
        page.on('requestfailed', r => errors.push(`failed: ${r.url()}`))
        page.on('response', r => { if(r.status() >= 400) errors.push(`${r.status()}: ${r.url()}`) })
        // The server keeps a reload for a saved file until the next page connects. It would cancel requests of the test.
        await page.routeWebSocket(/./, () => {})
        // The tests of rules look at pictures only when they fail.
        await use(new Game(page, tags.includes(rule.tag) ? 100 : 20))
        expect(errors, 'errors in the browser').toEqual([])
    }
})

module.exports = { test, expect, firstRoom, rule }
