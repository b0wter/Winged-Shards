import Phaser from 'phaser';
import InterfaceScene from './InterfaceScene';
import * as Prefits from '~/entities/templates/PrefitTanks'
import { UI_TEXT_DEPTH } from '~/utilities/Constants';
import { manufacturerToString } from '~/utilities/Manufacturers';
import { PlayerInput } from '~/rules/input';
import KeyboardMouseInput from '~/input/KeyboardMouseInput';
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
        PlayerEntity.Colors[1].darker,
        PlayerEntity.Colors[2].darker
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
    private previousInput: PlayerInput = { throttle: 0, steering: 0, triggers: [] }
    private selection = 0
    private isConfirmed = false

    constructor()
    {
        super(TankSelectionScene.SceneName)
    }

    create()
    {
        this.initGraphics()
        this.keyboardMouse = new KeyboardMouseInput(this)
    }    

    update()
    {
        if(this.isConfirmed === false)
            this.handleInput()
        this.updateGraphics()
    }

    private handleInput()
    {
        // Holding a key counts once.
        const input = this.keyboardMouse.request(), previous = this.previousInput
        this.previousInput = input

        if(previous.steering === 0)
            this.moveSelection(input.steering)
        if(previous.throttle === 0)
            this.moveSelection(-input.throttle * this.tankSelectorColumnCount)
        // Only the keys: the first two groups are the mouse buttons.
        if(input.triggers.some((isHeld, group) => group >= 2 && isHeld && !previous.triggers[group]))
            this.confirm()
    }

    private moveSelection(steps: number)
    {
        const target = this.selection + steps
        if(target >= 0 && target < this.selectors.length)
            this.selection = target
    }

    private updateGraphics()
    {
        this.selectors.forEach(s => s.setActiveFor(-1))
        this.selectors.forEach(s => s.setFinishedFor(-1))
        const box = this.selectors[this.selection]
        if(this.isConfirmed)
            box.setFinishedFor(0)
        else
            box.setActiveFor(0)
    }

    private confirm()
    {
        this.isConfirmed = true
        this.registry.set(TeamKey, [ new PlayerState(this.selectors[this.selection].template.instantiate()) ])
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
