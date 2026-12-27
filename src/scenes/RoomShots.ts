import Phaser from 'phaser'
import PhysicalEntity from '~/entities/PhysicalEntity'
import { Projectile } from '~/entities/Projectile'
import { Teams } from '~/entities/Teams'
import { IEnemyProvider, IPlayerProvider } from '~/providers/EntityProvider'
import { FriendlyFireFactor } from '~/rules/damage'
import { Path, contact } from '~/rules/shots'

interface Meeting
{
    /**
     * Share of the step.
     */
    readonly at: number
    readonly shot: Projectile
    readonly tank: PhysicalEntity
}

interface Moved
{
    readonly path: Path
    readonly halfWidth: number
    readonly halfHeight: number
}

/**
 * Decides what the shots in a room meet first. Phaser only sees where a shot ends up, and reports tanks in the order of its lists.
 */
export default class RoomShots
{
    constructor(private readonly shots: () => Projectile[], private readonly players: IPlayerProvider, private readonly enemies: IEnemyProvider)
    { }

    /**
     * Has to run in every step of the physics, after the bodies have moved and before the tanks plan their next step.
     */
    public step()
    {
        const shots = this.shots()
        if(shots.length === 0)
            return

        const withMovement = (tank: PhysicalEntity) => ({ tank, moved: movementOf(tank) })
        const players = this.players.all().map(withMovement)
        const everybody = [...this.enemies.all().map(withMovement), ...players]

        const meetings: Meeting[] = []
        for(const shot of shots)
        {
            const own = movementOf(shot)
            // Enemies do not check whether another enemy is in the way, so they shoot through each other.
            for(const { tank, moved } of shot.team === Teams.Players ? everybody : players)
            {
                const at = contact(own.path, moved.path, { x: own.halfWidth + moved.halfWidth, y: own.halfHeight + moved.halfHeight })
                if(at !== undefined)
                    meetings.push({ at, shot, tank })
            }
        }

        meetings.sort((a, b) => a.at - b.at)
        for(const { shot, tank } of meetings)
            // An earlier meeting can have destroyed both.
            if(shot.active && tank.active && shot.canHit(tank))
                shot.hit(tank, shot.team === tank.team ? FriendlyFireFactor : 1)
    }
}

function movementOf(e: Projectile | PhysicalEntity) : Moved
{
    const { prev, position, width, height } = e.body as Phaser.Physics.Arcade.Body
    // Not the center of the body, which is rounded.
    const [halfWidth, halfHeight] = [width / 2, height / 2]
    return {
        path: { from: { x: prev.x + halfWidth, y: prev.y + halfHeight }, to: { x: position.x + halfWidth, y: position.y + halfHeight } },
        halfWidth,
        halfHeight
    }
}
