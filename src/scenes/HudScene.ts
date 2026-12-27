import { Scene } from 'phaser'
import { PlayerState, TeamKey } from '~/entities/Player'
import PlayerPlate from '~/interface/PlayerPlate'

/**
 * Shows the bars of the team on top of all rooms, from the start of a run until the defeat screen.
 */
export default class HudScene extends Scene
{
    public static readonly SceneName = "HudScene"

    private static readonly PlateX = 32
    private static readonly PlateY = 998
    private static readonly PlateDistance = 630

    constructor()
    {
        super(HudScene.SceneName)
    }

    create()
    {
        const team = this.registry.get(TeamKey) as PlayerState[]
        team.forEach((state, number) => this.addPlate(state, number))
    }

    private addPlate(state: PlayerState, playerNumber: number)
    {
        new PlayerPlate(this, HudScene.PlateX + playerNumber * HudScene.PlateDistance, HudScene.PlateY, state)
    }
}
