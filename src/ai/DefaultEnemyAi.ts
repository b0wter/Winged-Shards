import { EnemyAi, NavigateBetween } from './EnemyAi';
import { PlayerEntity } from '~/entities/Player';
import AiResult from './AiResult';
import { Enemy } from '~/entities/Enemy';
import { TriggeredEquipment } from '~/entities/TriggeredEquipment';
import Phaser from 'phaser'
import Point = Phaser.Math.Vector2
import RAD_TO_DEG = Phaser.Math.RAD_TO_DEG
import DEG_TO_RAD = Phaser.Math.DEG_TO_RAD
import Vector2 = Phaser.Math.Vector2
import { ILineOfSightProvider } from '~/providers/LineOfSightProdiver';

export default class DefaultEnemyAi extends EnemyAi
{
    /**
     * Minimal distance to keep from the player. If the player moves close the enemy will try to back away.
     */
    get minimalDistance() { return this._minimalDistance }
    /**
     * Maximum distance to keep from the player. If the player is farther away the enemy will try to close the distance.
     */
    get maximalDistance() { return this._maximalDistance }
    /**
     * Determines wether the enemy will spam shots even if it has no LOS to the player or is out of reach.
     */
    get shootAlways() { return this._shootAlways }

    get activityDistance() { return this._activityDistance }

    private lastPlayerSeenAt?: Point = undefined

    /**
     * Slower than every tank, otherwise short range weapons could never close in.
     */
    private readonly retreatVelocity = 45

    constructor(private _minimalDistance: number,
                private _maximalDistance: number,
                private _activityDistance: number,
                private _shootAlways: boolean = false
                )
    {
        super()
    }
            
    public compute(t: number, dt: number, enemy: Enemy, players: PlayerEntity[], lineOfSight: ILineOfSightProvider, groupActive: boolean, navigateBetween: NavigateBetween) : AiResult
    {
        // Make some basic checks to see if we can compute anything useful.
        //
        if(enemy === undefined) return this.inactivityAiResult(enemy)
        if(players === undefined || players === null || players.length === 0) return this.inactivityAiResult(enemy)

        const visiblePlayers = players.filter(p => lineOfSight.seesPoint(enemy.point, p.point))
        if(visiblePlayers.length === 0 && this.lastPlayerSeenAt === undefined) return this.inactivityAiResult(enemy)

        const target = this.findPriorityTarget(enemy, players, visiblePlayers[0]?.point ?? this.lastPlayerSeenAt)
        if(target.target === undefined) {
            this.active = false
            return this.inactivityAiResult(enemy)
        }
        else
        {
            const targetPoint = (target.target as PlayerEntity).point ?? (target.target as Point)
            const hasLineOfSight = target.hasLineOfSight
            const distance = Phaser.Math.Distance.Between(enemy.x, enemy.y, targetPoint.x, targetPoint.y)
            const wantsToBackOff = hasLineOfSight ? distance < this.minimalDistance : false
            const wantsToClose = hasLineOfSight ? distance > this.maximalDistance : true
            const route = navigateBetween(enemy.point, targetPoint); if(route === undefined) { return this.inactivityAiResult(enemy) };

            // The player is not where it was last seen: stop looking.
            if(visiblePlayers.length === 0 && (route.length === 0 || distance < enemy.width / 2)) {
                this.lastPlayerSeenAt = undefined
                this.active = false
                return this.inactivityAiResult(enemy)
            }

            const nextRoutePoint = route.length === 0 ? enemy.point : route[1]
            const angleToLook = this.turnTo(dt, enemy.x, enemy.y, enemy.angle, enemy.angularSpeed, targetPoint)
            const angleToMove = wantsToBackOff ? angleToLook + 180 : this.turnTo(dt, enemy.x, enemy.y, enemy.angle, enemy.angularSpeed, nextRoutePoint)

            this.lastPlayerSeenAt = targetPoint
            this.active = true

            const speed = wantsToBackOff ? this.retreatSpeed(enemy, angleToMove, navigateBetween) : wantsToClose ? enemy.maxVelocity : 0
            const desiredVelocity = route.length === 0 ? Vector2.ZERO : new Vector2(Math.cos(angleToMove * DEG_TO_RAD) * RAD_TO_DEG, Math.sin(angleToMove * DEG_TO_RAD) * RAD_TO_DEG).normalize().scale(speed)

            const triggers = enemy.equipment.map(this.shouldTrigger.bind(this))

            return new AiResult(angleToLook, desiredVelocity, triggers, route, visiblePlayers.length > 0)
        }
    }

    /**
     * Enemies do not collide with walls, so they only back off where they could also walk in a straight line.
     */
    private retreatSpeed(enemy: Enemy, angle: number, navigateBetween: NavigateBetween)
    {
        const behind = enemy.point.add(new Vector2(1, 0).setAngle(angle * DEG_TO_RAD).scale(enemy.width / 2 + 8))
        return navigateBetween(enemy.point, behind).length === 2 ? this.retreatVelocity : 0
    }

    private findPriorityTarget(enemy: Enemy, players: PlayerEntity[], lastPlaterSeenAt?: Point) : {target: PlayerEntity | Point | undefined, hasLineOfSight: boolean }
    {
        /*
        function fourPointSeesPlayer(p: PlayerEntity) {
            const w = enemy.width / 2
            const h = enemy.height / 2
            const points = [ new Point(enemy.x + w, enemy.y), new Point(enemy.x - w, enemy.y), new Point(enemy.x, enemy.y + h), new Point(enemy.x, enemy.y - h) ]
            const visible = points.map(p => enemy.seesPoint(p))
            const reduced = visible.reduce((a, b) => a && b)
            return reduced
        }
        */

        let mapDistance = function(p: PlayerEntity) : [PlayerEntity, number] { return [p, Phaser.Math.Distance.Between(p.x, p.x, enemy.x, enemy.y)] }
        const playersInRange = players.filter(p => enemy.seesPointFromAllEdges(p.point)).map(mapDistance).sort(([_, distance]) => distance)
        if(playersInRange.length !== 0)
            return { target: playersInRange[0][0], hasLineOfSight: true }
        else
            return { target: lastPlaterSeenAt, hasLineOfSight: false }
    }

    /**
     * 
     * @param x X coordinate of this entity
     * @param y Y coordinate of this entity
     * @param angle Angle of the this entity
     * @param player Player this entity wants to target
     */
    private turnTo(dt, x, y, angle, angularSpeed, point: Point)
    {
        const targetLookAt = Phaser.Math.Angle.Between(x, y, point.x, point.y) * Phaser.Math.RAD_TO_DEG
        return targetLookAt
    }

    private shouldTrigger(e: TriggeredEquipment) : [TriggeredEquipment, boolean]
    {
        return [e, this.active && this.shootAlways];
    }
}