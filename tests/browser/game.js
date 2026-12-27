// Starts the game in a browser and controls its clock, so results do not depend on the speed of the machine.
const { test: base, expect } = require('@playwright/test')

const firstRoom = 'Campaign_01_Room_001'

/** For tests of rules, which do not depend on the renderer. They only run in Firefox. */
const rule = { tag: '@rule' }

class Game {
    constructor(page) { this.page = page }

    /** Loads the game and picks a tank by its model name, like a player would. `query` is added to the address. */
    async start(tank, query = '') {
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
        await this.selectTank(tank)
    }

    /** Continues from a freshly loaded page to the first room. */
    async selectTank(tank) {
        await this.page.waitForFunction(() => document.querySelector('canvas'))
        await this.page.evaluate(async () => {
            window.game = (await import(document.querySelector('script[src*="main.ts"]').src)).default
            // Drawing takes most of the time, so only every tenth frame is drawn.
            const { events, renderer, scene } = window.game
            let frame = 0
            events.on('prestep', () => frame++)
            for(const [object, name] of [[renderer, 'preRender'], [scene, 'render'], [renderer, 'postRender']]) {
                const draw = object[name]
                object[name] = function(...args) { if(frame % 10 === 0) draw.apply(this, args) }
            }
            window.room = () => window.game.scene.getScenes(true)[0]
            window.place = (entity, x, y) => { entity.setPosition(x, y); entity.body.reset(x, y) }
            window.toughen = entity => { entity.hullValue.max = 1e6; entity.hull = 1e6 }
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
            // Adds a second player with the given tank and no input.
            window.addTeammate = (tank, x, y, angle) => {
                const { template } = game.scene.getScene('TankSelectionScene').selectors.find(s => s.template.tank.modelName === tank)
                const team = room().registry.get('team')
                team[1] = new (team[0].constructor)(template.instantiate())
                game.scene.getScene('HudScene').addPlate(team[1], 1)
                const mate = room().createPlayer(x, y, angle, 1)
                room().players.push(mate)
                return mate
            }
            // Counts what is added to a projectile group from now on.
            window.countShots = group => {
                const counter = { shots: 0 }, add = group.add
                group.add = function(...args) { counter.shots++; return add.apply(this, args) }
                return counter
            }
        })
        await this.runUntilActive('TankSelectionScene')
        const steps = await this.page.evaluate(tank => room().selectors.findIndex(s => s.template.tank.modelName === tank), tank)
        expect(steps, `tank "${tank}" can be selected`).toBeGreaterThanOrEqual(0)
        for(let i = 0; i < steps; i++)
            await this.press('KeyD')
        await this.press('KeyQ')
        await this.runUntilActive(firstRoom)
        await this.run(500)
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
    game: async ({ page }, use) => {
        const errors = []
        page.on('pageerror', e => errors.push(e.stack || String(e)))
        page.on('console', m => { if(m.type() === 'error') errors.push(m.text()) })
        page.on('requestfailed', r => errors.push(`failed: ${r.url()}`))
        page.on('response', r => { if(r.status() >= 400) errors.push(`${r.status()}: ${r.url()}`) })
        // The server keeps a reload for a saved file until the next page connects. It would cancel requests of the test.
        await page.routeWebSocket(/./, () => {})
        await use(new Game(page))
        expect(errors, 'errors in the browser').toEqual([])
    }
})

module.exports = { test, expect, firstRoom, rule }
