import Phaser, { Scene } from 'phaser'
import { PlayerEntity, PlayerState, TeamKey } from '~/entities/Player'
import Gamepads, { GamepadsKey } from '~/input/Gamepads'
import TouchControls, { TouchControlsKey } from '~/input/TouchControls'
import PlayerPlate from '~/interface/PlayerPlate'
import TouchPlate from '~/interface/TouchPlate'

/**
 * Shows the bars of the team on top of all rooms, from the start of a run until the defeat screen.
 */
export default class HudScene extends Scene
{
    public static readonly SceneName = "HudScene"

    private static readonly PlateX = 32
    private static readonly PlateY = 998
    private static readonly PlateDistance = 630

    /**
     * The index is the player number.
     */
    private readonly plates: PlayerPlate[] = []
    private touchPlate?: TouchPlate

    private get team() { return this.registry.get(TeamKey) as PlayerState[] }

    constructor()
    {
        super(HudScene.SceneName)
    }

    create()
    {
        this.team.forEach((state, number) => this.addPlate(state, number))
        const touch = this.registry.get(TouchControlsKey) as TouchControls
        if(touch.isActive)
            this.touchPlate = new TouchPlate(this, touch)

        // This scene is updated before the rooms, so the tanks would be shown in the direction of the frame before.
        const turnTanks = () => this.plates.forEach(plate => plate.turnTank())
        this.game.events.on(Phaser.Core.Events.POST_STEP, turnTanks)
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.POST_STEP, turnTanks))
    }

    update()
    {
        this.plates.forEach(plate => plate.update())
        this.touchPlate?.update()
        // A single player needs no help to tell which tank is meant.
        if(this.team.length < 2)
            return
        const gamepads = this.registry.get(GamepadsKey) as Gamepads
        this.plates.forEach((plate, number) => plate.showCondition(this.team[number].isDestroyed, number === 0 || gamepads.inputOf(number) !== undefined))
    }

    private addPlate(state: PlayerState, playerNumber: number)
    {
        const color = PlayerEntity.Colors[playerNumber].normal
        const plate = new PlayerPlate(this, HudScene.PlateX + playerNumber * HudScene.PlateDistance, HudScene.PlateY, state, color)
        if(this.team.length > 1)
            plate.addStrip(this, color)
        this.plates.push(plate)
    }
}
