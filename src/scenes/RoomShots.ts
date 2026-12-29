import Phaser from 'phaser'
import BarrierLine from '~/entities/BarrierLine'
import PhysicalEntity from '~/entities/PhysicalEntity'
import { Projectile } from '~/entities/Projectile'
import { Teams } from '~/entities/Teams'
import { IEnemyProvider, IPlayerProvider } from '~/providers/EntityProvider'
import { FriendlyFireFactor } from '~/rules/damage'
import { Vector } from '~/rules/movement'
import { Contact, Path, contact, crossing, wallContact } from '~/rules/shots'

export interface Walls
{
    readonly tileSize: number
    isWall(column: number, row: number): boolean
}

type Meeting =
    | {
        /** Share of the step. */
        readonly at: number
        readonly shot: Projectile
        /** The tank that the shot touches, or the carrier of the barrier that it crosses. */
        readonly tank: PhysicalEntity
        readonly met: Contact | BarrierLine
    }
    | {
        readonly at: number
        readonly shot: Projectile
        readonly met: 'wall'
    }

/**
 * Decides what the shots in a room meet first, and lets them fly on. Phaser only sees where a shot ends up, and reports tanks in the order of its lists.
 */
export default class RoomShots
{
    constructor(
        private readonly shots: () => Projectile[],
        private readonly players: IPlayerProvider,
        private readonly enemies: IEnemyProvider,
        private readonly walls: Walls
    )
    { }

    /**
     * Has to run in every step of the physics, after the bodies have moved and before the tanks plan their next step.
     */
    public step(seconds: number)
    {
        // Also without shots, because the barriers have to follow every step.
        const barriers = this.players.all().flatMap(tank => tank.barrier?.isUp ? [{ tank, barrier: tank.barrier, ...tank.barrier.nextStep() }] : [])
        const shots = this.shots()
        if(shots.length === 0)
            return

        const withMovement = (tank: PhysicalEntity) => ({ tank, path: pathOf(tank) })
        const players = this.players.all().map(withMovement)
        const everybody = [...this.enemies.all().map(withMovement), ...players]

        const meetings: Meeting[] = []
        for(const shot of shots)
        {
            const path = pathOf(shot)
            const { width, height } = shot.body as Phaser.Physics.Arcade.Body
            // The body of a shot does not turn, so only the thickness is right for every direction.
            const thickness = Math.min(width, height)
            const wall = wallContact(path, thickness, this.walls.tileSize, this.walls.isWall)
            if(wall !== undefined)
                meetings.push({ at: wall, shot, met: 'wall' })
            // Enemies do not check whether another enemy is in the way, so they shoot through each other.
            for(const { tank, path: tankPath } of shot.team === Teams.Players ? everybody : players)
            {
                const hit = contact(path, tankPath, tank.angle, tank.hitArea, thickness)
                if(hit !== undefined)
                    meetings.push({ at: hit.at, shot, tank, met: hit })
            }
            for(const { tank, barrier, before, after } of barriers)
            {
                const at = crossing(path, before, after)
                if(at !== undefined)
                    meetings.push({ at, shot, tank, met: barrier })
            }
        }

        meetings.sort((a, b) => a.at - b.at)
        for(const meeting of meetings)
        {
            const { at, shot, met } = meeting
            if(!shot.active)
                continue
            if(met === 'wall')
            {
                const hit = pointAt(pathOf(shot), at)
                shot.setPosition(hit.x, hit.y)
                shot.kill()
                continue
            }
            const { tank } = meeting
            // An earlier meeting can have destroyed the tank, or made the barrier collapse.
            if(!tank.active)
                continue
            const damageFactor = shot.team === tank.team ? FriendlyFireFactor : 1
            if(met instanceof BarrierLine)
            {
                if(met.isUp)
                    met.stop(shot, damageFactor, pointAt(pathOf(shot), at))
            }
            else if(shot.canHit(tank))
                shot.hit(tank, met, damageFactor)
        }

        shots.filter(shot => shot.active).forEach(shot => shot.step(seconds))
    }
}

function pointAt({ from, to }: Path, share: number) : Vector
{
    return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share }
}

function pathOf(e: Projectile | PhysicalEntity) : Path
{
    const { prev, position, width, height } = e.body as Phaser.Physics.Arcade.Body
    // Not the center of the body, which is rounded.
    const [halfWidth, halfHeight] = [width / 2, height / 2]
    return { from: { x: prev.x + halfWidth, y: prev.y + halfHeight }, to: { x: position.x + halfWidth, y: position.y + halfHeight } }
}
