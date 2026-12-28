import Phaser from 'phaser'
import { Teams } from './Teams'
import PhysicalEntity from './PhysicalEntity'
import { PlayerEntity } from './Player'
import ClampedNumber from './../utilities/ClampedNumber'
import DefaultEnemyAi, { AimAhead } from '~/ai/DefaultEnemyAi'
import { Mount, TriggeredEquipment } from './TriggeredEquipment'
import { Weapon } from './Weapon'
import { AddEntityFunc, AddProjectileFunc } from '~/scenes/ColliderCollection'
import GameplayScene from '~/scenes/GameplayScene'
import Point = Phaser.Math.Vector2
import InitialPosition from '~/utilities/InitialPosition'
import { ScenePlayerProvider, IPlayerProvider, IProviderCollection } from '~/providers/EntityProvider'
import { ILineOfSightProvider } from '~/providers/LineOfSightProdiver'
import { ParticleHelpers } from '~/helpers/Particles'
import { Vector } from '~/rules/movement'
import { HitArea } from '~/rules/shots'
import { Sides } from '~/rules/damage'

export type VisibilityChangedCallback = (_: Enemy, isVisible: boolean) => void

export class Enemy extends PhysicalEntity
{
    /**
     * For what it sees and how it moves. Walls do not stop enemies.
     */
    private static readonly Size = 64

    public get angularSpeed() { return this._angularSpeed }

    public get velocity() { const b = this.body as Phaser.Physics.Arcade.Body; return b.velocity ?? new Phaser.Math.Vector2(0,0)}

    public get maxVelocity() { return this._maxVelocity }

    private _ai = new DefaultEnemyAi(this._minimalDistance, ((this.equipment.map(e => e.range)).sort()[0] ?? 500) - 100 , 1000, true, this.aimAhead())

    public get equipment() { return this._equipment }

    private _desiredVelocity: Vector = { x: 0, y: 0 }

    /**
     * The same for all weapons.
     */
    private readonly _mount: Mount

    private _debugRouteElements : Phaser.GameObjects.Line[] = []
    private _debugColor = Math.floor(Math.random() * Number.MAX_SAFE_INTEGER)

    private _visibilityChangedCallbacks: VisibilityChangedCallback[] = []

    constructor(scene: GameplayScene, 
                position: InitialPosition,
                spriteKey: string, 
                shields: ClampedNumber, 
                hull: Sides<ClampedNumber>, 
                structure: ClampedNumber, 
                heat: ClampedNumber,
                hitArea: HitArea,
                private _heatDissipation: number,
                private _maxVelocity: number,
                private _angularSpeed: number,
                private _minimalDistance: number,
                private _memoryTime: number | undefined,
                collider: AddEntityFunc, 
                private _projectileCollider: AddProjectileFunc,
                private _equipment: TriggeredEquipment[],
                private _providerCollection: IProviderCollection
               )
    {
        super(scene, 
              position,
              spriteKey, 
              Teams.Enemies, 
              shields,
              hull,
              structure,
              heat,
              Enemy.Size,
              hitArea,
              collider,
             )
        this.visible = false
        this._mount = {
            scene,
            colliderFunc: _projectileCollider,
            providers: _providerCollection,
            owner: this,
            position: () => this.point,
            angle: () => this.angle,
            onShot: () => {}
        }
    }

    /**
     * Undefined for enemies that aim at where their target is (F-06 R6).
     */
    private aimAhead() : AimAhead | undefined
    {
        const weapon = this.equipment.find(e => e instanceof Weapon) as Weapon | undefined
        return this._memoryTime && weapon ? { memoryTime: this._memoryTime, projectileSpeed: weapon.projectile.velocity } : undefined
    }

    protected killInternal()
    {
        this._debugRouteElements.forEach(x => x.destroy())
    }

    protected killEffect()
    {
        if(this.visible === false)
            return
        ParticleHelpers.explosionRegular(this.scene, this.x, this.y, 2.0)
    }   

    public update(t: number, dt: number)
    {
        this.updatePlayerInteraction(t, dt, this._providerCollection.players.all())
        this.heatValue.substract(this._heatDissipation * dt / 1000)
    }

    /**
     * Moves for one step of the physics, which can run several times per frame or not at all.
     * Thinking and turning happen once per frame in `update`.
     */
    public step(seconds: number)
    {
        this.moveAround(this._providerCollection.players.all(), this._desiredVelocity)

        // Walls do not stop enemies. Sliding along a tank could lead them to where they find no way back (F-02 R19).
        const { center, velocity } = this.body as Phaser.Physics.Arcade.Body
        if(!this.gameplayScene.navigation.allowsStep(center, { x: center.x + velocity.x * seconds, y: center.y + velocity.y * seconds }))
            this.setVelocity(0, 0)

        this._ai.step(seconds)
    }

    /**
     * After a room change its target stands still.
     */
    public forgetMovement()
    {
        this._ai.forgetMovement()
    }

    private updatePlayerInteraction(t: number, dt: number, players: PlayerEntity[])
    {
        if(players === undefined || players === null || players.length === 0)
            return

        const ai = this._ai.compute(t, dt, this, players, this._providerCollection.los, false, this.gameplayScene.navigation.betweenFunc())

        // Difference in degrees of the actual direction the enemy is facing and the target.
        // This is the amount of turning the enemy needs to do.
        const difference = Phaser.Math.Angle.ShortestBetween(this.angle, ai.desiredAngle)

        const sign = Math.sign(difference)
        // The maximum amount of turning possible in dt. This needs to be clamped.
        let turning = this.angularSpeed * sign * dt / 1000
        turning = sign === 1 ? Math.min(turning, difference) : Math.max(turning, difference)

        this.angle += turning
        this._desiredVelocity = ai.desiredVelocity

        ai.equipmentTriggers.forEach(x => { if(x[1]) { this.fireWeapon(t, x[0]) }} )

        //this.debugRouteElements(this.point, ai.route)
    }

    /**
     * Edges at a wall do not count, otherwise an enemy next to a wall would take everybody for hidden (F-02 R15).
     */
    public seesPointFromAllEdges(point: Phaser.Math.Vector2) : boolean
    {
        const w = this.width / 2
        const h = this.height / 2
        const points = [ new Point(this.x + w, this.y), new Point(this.x - w, this.y), new Point(this.x, this.y + h), new Point(this.x, this.y - h) ]
        const { los } = this._providerCollection
        return points.every(p => los.touchesWall(p) || los.seesPoint(p, point))
    }

    private fireWeapon(t: number, e: TriggeredEquipment)
    {
        e.trigger(this._mount, t)
    }

    private debugRouteElements(start: Phaser.Math.Vector2, route: Phaser.Math.Vector2[])
    {
        this._debugRouteElements.forEach(x => x.destroy())
        if(route.length <= 1) {
            return
        }
        else {
            if(start.x !== route[0].x || start.y !== route[0].y)
                route.unshift(start)
            for(let i = 1; i < route.length; i++) {
                const line = this.scene.add.line(0, 0, route[i-1].x, route[i-1].y, route[i].x, route[i].y, this._debugColor)
                line.setOrigin(0,0)
                line.setLineWidth(2)
                this._debugRouteElements.push(line)
            }
        }
    }

    public addVisibilityChangedCallback(c: VisibilityChangedCallback)
    {
        this._visibilityChangedCallbacks.push(c)
    }

    public removeVisibilityChangedCallback(c: VisibilityChangedCallback)
    {
        this._visibilityChangedCallbacks.forEach( (item, index) => {
            if(item === c) this._visibilityChangedCallbacks.splice(index,1);
          });
    }

    public setVisible(value: boolean)
    {
        if(value != this.visible) {
            super.setVisible(value)
            this._visibilityChangedCallbacks.forEach(c => c(this, value))
        }
        return this
    }
}