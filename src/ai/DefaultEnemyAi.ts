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
import { chooseTarget } from '~/rules/targeting';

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

    private target?: PlayerEntity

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

        const inSight = players.filter(p => lineOfSight.seesPoint(enemy.point, p.point))
            .map(player => ({ player, distance: Phaser.Math.Distance.BetweenPoints(enemy, player) }))
        const seen = inSight.filter(({ player }) => enemy.seesPointFromAllEdges(player.point))
        const target = chooseTarget(seen, seen.find(({ player }) => player === this.target))
        this.target = target?.player

        // Whoever is seen only partly is no target, the enemy just drives there.
        const targetPoint = (target ?? chooseTarget(inSight, undefined))?.player.point ?? this.lastPlayerSeenAt
        if(targetPoint === undefined) return this.inactivityAiResult(enemy)

        const distance = Phaser.Math.Distance.BetweenPoints(enemy, targetPoint)
        const wantsToBackOff = target !== undefined && distance < this.minimalDistance
        const wantsToClose = target === undefined || distance > this.maximalDistance
        const route = navigateBetween(enemy.point, targetPoint); if(route === undefined) { return this.inactivityAiResult(enemy) };

        // The player is not where it was last seen: stop looking.
        if(inSight.length === 0 && (route.length === 0 || distance < enemy.width / 2)) {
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

        return new AiResult(angleToLook, desiredVelocity, triggers, route, inSight.length > 0)
    }

    /**
     * Enemies do not collide with walls, so they only back off where they could also walk in a straight line.
     */
    private retreatSpeed(enemy: Enemy, angle: number, navigateBetween: NavigateBetween)
    {
        const behind = enemy.point.add(new Vector2(1, 0).setAngle(angle * DEG_TO_RAD).scale(enemy.width / 2 + 8))
        return navigateBetween(enemy.point, behind).length === 2 ? this.retreatVelocity : 0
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