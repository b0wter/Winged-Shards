import Phaser from 'phaser';
import InterfaceScene from './InterfaceScene';
import * as Prefits from '~/entities/templates/PrefitTanks'
import { UI_TEXT_DEPTH } from '~/utilities/Constants';
import { manufacturerToString } from '~/utilities/Manufacturers';
import { MenuInput, Slot, canJoin, readMenuPad, select, tap } from '~/rules/selection';
import KeyboardMouseInput from '~/input/KeyboardMouseInput';
import Gamepads, { GamepadsKey } from '~/input/Gamepads';
import TouchControls, { Tap, TouchControlsKey } from '~/input/TouchControls';
import { PlayerEntity, PlayerState, TeamKey } from '~/entities/Player';
import HudScene from './HudScene';
import Campaign_01_Room_001 from './campaign_01/Campaign_01_Room_001';

class SelectorBox
{
    public static readonly borderColor = new Phaser.Display.Color(32, 32, 32).color
    public static readonly backgroundColor = new Phaser.Display.Color(16, 16, 16).color
    public static readonly activeBorderColors = [
        PlayerEntity.Colors[0].lighter,
        PlayerEntity.Colors[1].lighter,
        PlayerEntity.Colors[2].lighter
    ]
    public static readonly activeBackgroundColors = [
        PlayerEntity.Colors[0].darkest,
        PlayerEntity.Colors[1].darkest,
        PlayerEntity.Colors[2].darkest
    ]

    public setActiveFor(index: number)
    {
        this._activeBy = index
        this.setColors(index)
    }

    public setFinishedFor(index: number)
    {
        this._finishedBy = index
        this.setColors(index)
    }

    private _finishedBy = -1
    
    public get isFinished() { return this._finishedBy !== -1 }

    public get isActive() { return this._activeBy !== -1}

    private setColors(playerIndex: number)
    {
        this.background.fillColor = SelectorBox.backgroundColor
        this.border.fillColor = SelectorBox.borderColor

        if(playerIndex < 0 || playerIndex > 2)
            return

        if(this.isActive)
            this.border.fillColor = SelectorBox.activeBorderColors[playerIndex]

        if(this.isFinished) {
            this.border.fillColor = SelectorBox.activeBorderColors[playerIndex]
            this.background.fillColor = SelectorBox.activeBackgroundColors[playerIndex]
        }
    }

    constructor(
        public template: Prefits.PrefitTank,
        public background: Phaser.GameObjects.Rectangle,
        public border: Phaser.GameObjects.Rectangle,
        public hullImage: Phaser.GameObjects.Image,
        public turretImage: Phaser.GameObjects.Image,
        public manufacturer: Phaser.GameObjects.Text,
        public modelName: Phaser.GameObjects.Text,
        public description: Phaser.GameObjects.Text,
        public readonly index: number,
        private _activeBy: number,
        )
    {
        this.setActiveFor(_activeBy)
    }

}

export default class TankSelectionScene extends InterfaceScene
{
    public static readonly SceneName = "TankSelectionScene"

    private static readonly TouchHelp = "Tap a tank to choose it, tap it again to confirm"

    private readonly tankSelectorYOffset = 150
    private readonly tankSelectorXOffset = 40
    private readonly tankSelectorWidth = 220
    private readonly tankSelectorHeight = 200
    private readonly tankSelectorXMargin = 50
    private readonly tankSelectorYMargin = 40
    private readonly borderWidth = 3
    private readonly tankSelectorColumnCount = 7

    private readonly selectors : SelectorBox[] = []
    private keyboardMouse!: KeyboardMouseInput
    private gamepads!: Gamepads
    private touch!: TouchControls
    /**
     * Player number 0 plays with whatever confirmed the tank.
     */
    private isConfirmedByTouch = false
    private previousInputs: readonly MenuInput[] = []
    /**
     * The index is the player number. Player number 0 uses keyboard and mouse.
     */
    private slots: readonly Slot[] = [{ tank: 0, confirmed: false }]
    private hasStarted = false
    /**
     * One line per player and one that invites others.
     */
    private readonly lines: Phaser.GameObjects.Text[] = []

    constructor()
    {
        super(TankSelectionScene.SceneName)
    }

    create()
    {
        this.initGraphics()
        this.keyboardMouse = new KeyboardMouseInput(this)
        this.gamepads = this.registry.get(GamepadsKey)
        this.touch = this.registry.get(TouchControlsKey)
    }    

    update()
    {
        if(this.hasStarted === false)
            this.handleInputs()
        this.updateGraphics()
    }

    private handleInputs()
    {
        const inputs = [this.readKeyboard(), ...this.gamepads.connected.map(pad => readMenuPad(pad, this.previousInputs.find(i => i.pad === pad.index)?.push))]
        this.slots = select(this.slots, this.previousInputs, inputs, this.selectors.length)
        this.previousInputs = inputs
        if(!this.slots[0].confirmed)
            this.isConfirmedByTouch = false
        this.touch.taps.forEach(t => this.handleTap(t))
        if(this.slots.every(s => s.confirmed))
            this.startRun()
    }

    private handleTap({ from, to }: Tap)
    {
        const tank = this.selectors.findIndex(({ border }) => [from, to].every(p => border.getBounds().contains(p.x, p.y)))
        if(tank === -1)
            return
        this.slots = tap(this.slots, tank)
        this.isConfirmedByTouch = this.slots[0].confirmed
        // Browsers only allow this right after a touch. Without it the game is just smaller.
        if(this.isConfirmedByTouch)
            document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {})
    }

    private readKeyboard() : MenuInput
    {
        const { steering, triggers } = this.keyboardMouse.request()
        // The first two trigger groups are the mouse buttons.
        return { push: Math.sign(steering) as MenuInput['push'], confirm: triggers?.slice(2).includes(true) ?? false, leave: false }
    }

    private updateGraphics()
    {
        this.selectors.forEach(s => s.setActiveFor(-1))
        this.selectors.forEach(s => s.setFinishedFor(-1))
        this.slots.forEach(({ tank, confirmed }, player) => {
            if(confirmed)
                this.selectors[tank].setFinishedFor(player)
            else
                this.selectors[tank].setActiveFor(player)
        })

        const texts = this.slots.length > 1 ? this.slots.map((slot, player) => this.describe(slot, player)) : this.touch.wasUsed ? [TankSelectionScene.TouchHelp] : []
        const invitation = canJoin(this.slots) && !this.hasStarted ? ["Gamepad: press the bottom button (A or cross) to join before the run starts"] : []
        this.lines.forEach((line, i) => {
            line.setText([...texts, ...invitation][i] ?? "")
            line.setColor(i < texts.length ? Phaser.Display.Color.IntegerToColor(PlayerEntity.Colors[i].lighter).rgba : "#ffffff")
        })
    }

    private describe({ pad, confirmed }: Slot, player: number) : string
    {
        const help = pad === undefined
            ? this.touch.wasUsed ? TankSelectionScene.TouchHelp : "A and D to choose, Q, E, F or G to confirm"
            : "left stick to choose, A (cross) to confirm, B (circle) to leave"
        return `Player ${player + 1}: ${confirmed ? "ready" : help}`
    }

    private startRun()
    {
        this.hasStarted = true
        const team = this.slots.map(({ tank }) => new PlayerState(this.selectors[tank].template.instantiate()))
        this.registry.set(TeamKey, team)
        this.gamepads.startRun(this.slots.map(s => s.pad), team)
        if(this.isConfirmedByTouch)
            this.touch.startRun(team[0].tank)
        setTimeout(() => {
            this.cameras.main.fadeOut(500, 0, 0, 0, (_, progress) => {
                if(progress >= 0.9999) {
                    this.scene.stop()
                    this.scene.start(Campaign_01_Room_001.SceneName)
                    this.scene.launch(HudScene.SceneName)
                }
            })
        }, 500)
    }

    private initGraphics()
    {
        const tanks = Prefits.AllPrefits
        this.initHeader()
        this.initTanks(tanks)
        this.initLines()
    }

    private initLines()
    {
        const y = this.computeTankPosition(this.selectors.length - 1).y + this.tankSelectorHeight / 2 + this.tankSelectorYMargin
        for(let i = 0; i < 3; i++)
            this.lines.push(this.add.text(this.tankSelectorXOffset, y + i * 40, "", { fontSize: 24 }))
    }

    private initHeader()
    {
        const text = this.add.text(0, 50, "Select your tank")
        text.x = 1920 / 2 - text.width / 2
        text.depth = UI_TEXT_DEPTH
    }

    private initTanks(tanks: Prefits.PrefitTank[])
    {
        for(let i = 0; i < tanks.length; i++)
            this.selectors.push(this.initTank(tanks[i], i))
    }

    private initTank(prefit: Prefits.PrefitTank, index: number) : SelectorBox
    {
        const position = this.computeTankPosition(index)
        const borderRectangle = this.add.rectangle(position.x, position.y, this.tankSelectorWidth, this.tankSelectorHeight, 0)
        const backgroundRectangle = this.add.rectangle(position.x, position.y, this.tankSelectorWidth - 2 * this.borderWidth, this.tankSelectorHeight - 2 * this.borderWidth, 0)
        const hullImage = this.add.image(position.x, position.y, prefit.tank.spriteKey)
        const hullTurret = this.add.image(position.x + prefit.tank.turretOffset.x, position.y, prefit.tank.turretSpriteKey)
        const manufacturer = this.add.text(position.x, position.y - this.tankSelectorHeight / 2 + 20, manufacturerToString(prefit.tank.manufacturer))
        manufacturer.x = position.x - manufacturer.width / 2
        const modelName = this.add.text(position.x, manufacturer.y + manufacturer.height + 2, prefit.tank.modelName)
        modelName.x = position.x - modelName.width / 2
        const description = this.add.text(position.x, position.y + this.tankSelectorHeight / 2 - 20, prefit.tank.description)
        description.x = position.x - description.width / 2
        description.y = description.y - description.height

        return new SelectorBox(prefit, backgroundRectangle, borderRectangle, hullImage, hullTurret, manufacturer, modelName, description, index, -1)
    }

    private computeTankPosition(index: number) : Phaser.Math.Vector2
    {
        const position = new Phaser.Math.Vector2(index % this.tankSelectorColumnCount, Math.floor(index / 7))
        const worldPosition = new Phaser.Math.Vector2(this.tankSelectorXOffset + position.x * (this.tankSelectorWidth + this.tankSelectorXMargin) + this.tankSelectorWidth / 2, this.tankSelectorYOffset + position.y * (this.tankSelectorHeight + this.tankSelectorYMargin) + this.tankSelectorHeight / 2)
        return worldPosition
    }
}
