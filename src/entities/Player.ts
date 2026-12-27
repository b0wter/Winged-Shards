import Phaser from 'phaser'
import PhysicalEntity from './PhysicalEntity'
import { Teams } from  './Teams'
import PlayerInput from './../input/PlayerInput'
import { TriggeredEquipment, EquipmentAngleCallback } from './TriggeredEquipment'
import { Damage } from '~/rules/damage'
import ClampedNumber from '~/utilities/ClampedNumber'
import { AddEntityFunc, AddProjectileFunc } from '~/scenes/ColliderCollection'
import { Tank } from './Tank'
import { HardPoint, HardPointPosition } from './Hardpoint'
import GameplayScene from '~/scenes/GameplayScene'
import PlayerColor from '~/utilities/PlayerColor'
import DamageDealt from './DamageDealt'
import InitialPosition from '~/utilities/InitialPosition'
import { IInputProvider } from '~/providers/InputProvider'
import { IPlayerProvider, IEnemyProvider, IProviderCollection } from '~/providers/EntityProvider'
import { ILineOfSightProvider } from '~/providers/LineOfSightProdiver'
import { ParticleHelpers } from '~/helpers/Particles'
import AxisInput from '~/input/AxisInput'
import { drive, shortestTurn, speedAfterObstacles } from '~/rules/movement'

export class PlayerEntity extends PhysicalEntity
{
    public static readonly Colors = [ 
        new PlayerColor(Phaser.Display.Color.HexStringToColor("#FF0700")), 
        new PlayerColor(Phaser.Display.Color.HexStringToColor("#02F4FF")), 
        new PlayerColor(Phaser.Display.Color.HexStringToColor("#A7FF00"))
    ]

    public get indexedEquipment() : [number, TriggeredEquipment[]][] { return [0, 1, 2, 3, 4, 5].map(i => [i, this.tank.triggeredEquipmentGroup(i).map(([e, _]) => e)]) }

    public get tank() { return this._state.tank }

    private _turretSprite: Phaser.GameObjects.Image
    private _turretDirection: Phaser.GameObjects.Line
    /**
     * Shows where the turret points. Not a child of the tank, because enemies would cover it.
     */
    private _turretRing: Phaser.GameObjects.Container
    private _turretRingCircle: Phaser.GameObjects.Arc

    /**
     * Along the hull, negative in reverse.
     */
    private _speed = 0

    /**
     * Relative to the hull, like the image of the turret.
     */
    private get turretAngle() { return this._turretSprite.angle }
    private set turretAngle(angle: number)
    {
        this._turretSprite.setAngle(angle)
        this._turretDirection.setAngle(angle)
    }

    constructor(scene: GameplayScene, 
                position: InitialPosition, 
                private _state: PlayerState, 
                colliderGroupFunc: AddEntityFunc, 
                private _projectileCollider: AddProjectileFunc, 
                index: number, 
                private _input: IInputProvider, 
                private _providerCollection: IProviderCollection
                )
    {
        super(scene, position, _state.tank.spriteKey, Teams.Players, _state.shield, _state.hull, _state.structure, _state.heat, colliderGroupFunc)
        const _tank = _state.tank
        this._turretSprite = scene.add.image(_tank.turretOffset.x, _tank.turretOffset.y, _tank.turretSpriteKey) 
        this.add(this._turretSprite)
        
        const directionArrow = scene.add.line(35, 0, 0, 0, 35, 0, PlayerEntity.Colors[index].lighter)
        directionArrow.setOrigin(0, 0)
        directionArrow.setLineWidth(2)
        this.add(directionArrow)

        this._turretDirection = scene.add.line(_tank.turretOffset.x, _tank.turretOffset.y, 35 , 0, 70, 0, PlayerEntity.Colors[index].darker)
        this._turretDirection.setOrigin(0, 0)
        this._turretDirection.setLineWidth(2)
        this.add(this._turretDirection)

        const color = PlayerEntity.Colors[index].normal
        const outline = scene.add.circle(0, 0, 8).setStrokeStyle(4, 0x000000)
        this._turretRingCircle = scene.add.circle(0, 0, 8, color).setStrokeStyle(2, color)
        this._turretRing = scene.add.container(position.x, position.y, [outline, this._turretRingCircle]).setDepth(1)
    }

    private triggerEquipmentGroup(group: [TriggeredEquipment, HardPoint][], t: number)
    {
        function turretAngleCallbackFunc(p: PlayerEntity, hardPointAngle: number) : EquipmentAngleCallback { return () => p.angle + p.turretAngle + hardPointAngle }
        function hullAngleCallbackFunc (p: PlayerEntity, hardPointAngle: number) : EquipmentAngleCallback  { return () => p.angle + hardPointAngle }

        group.forEach(([e, h]) => { 
            const isHullMounted = h.position === HardPointPosition.Hull
            if(e.heatPerTrigger <= this.remainingHeatBudget)
            {
                const positionCallback = (angleCallback: EquipmentAngleCallback) => { 
                    const offsetPoint = isHullMounted ? new Phaser.Math.Vector2(h.offsetX, h.offsetY) : new Phaser.Math.Vector2(h.offsetX + this._turretSprite.x, h.offsetY + this._turretSprite.y)
                    const offset = Phaser.Math.Rotate(offsetPoint, angleCallback() * Phaser.Math.DEG_TO_RAD)
                    return new Phaser.Math.Vector2(this.x + offset.x, this.y + offset.y)
                }
                const angle = isHullMounted ? hullAngleCallbackFunc(this, h.angle) : turretAngleCallbackFunc(this, h.angle)
                const heatGenerated = e.trigger(this.scene as GameplayScene, this._projectileCollider, positionCallback, angle, this._providerCollection, t, this)
                this.heatValue.add(heatGenerated)
            }
        })
    }

    public update(t: number, dt: number)
    {
        if(this.active === false) return
        this.updateEquipment(t, dt, this.x, this.y, this.angle)
        this.handleInput(this._input.request(), t)
    }

    /**
     * Drives and turns for one step of the physics, which can run several times per frame or not at all.
     * Everything else a tank does happens once per frame in `update`.
     */
    public step(seconds: number)
    {
        const others = [...this._providerCollection.players.all(), ...this._providerCollection.enemies.all()]
        this.undoMoveIntoContact(others)

        const input = this._input.request()
        const leftAxis = input?.leftAxis()
        // Without an input device the tank rolls to a stop, and the turret stays where it is.
        const driveInput = {
            throttle: -(leftAxis?.vertical ?? 0),
            steering: leftAxis?.horizontal ?? 0,
            aim: input?.rightAxis().direction ?? this.angle + this.turretAngle
        }
        // Walls and contact with other tanks have reduced the velocity since the last step, not the speed.
        const speedLeft = speedAfterObstacles(this._speed, (this.body as Phaser.Physics.Arcade.Body).velocity, this.tank, driveInput.throttle)

        const { speed, hull, turret } = drive({ speed: speedLeft, hull: this.angle, turret: this.turretAngle }, this.tank, driveInput, seconds)
        this._speed = speed
        this.setAngle(hull)
        this.turretAngle = turret

        this.moveAround(others, { x: Math.cos(this.rotation) * speed, y: Math.sin(this.rotation) * speed })
    }

    /**
     * Motion does not survive a room change.
     */
    public enterRoom()
    {
        this._speed = 0
        this.setVelocity(0, 0)
        this.turretAngle = 0
    }

    private updateEquipment(t, dt, x, y, angle)
    {
        const update = this.tank.update(t, dt, [], false)
        this.shields += update.shield
        this.hull += update.hull
        this.structure += update.structure
        this.heat += update.heat
        //TODO: speed bonus is not included!
    }

    private handleInput(input: PlayerInput | undefined, t: number)
    {
        if(input === undefined)
            return;
        this.handleTriggers(input, t)
        this.updateTurretRing(input.rightAxis())
    }

    private handleTriggers(input: PlayerInput, t)
    {
        let groups: [TriggeredEquipment, HardPoint][][] = []
        if(input.bumperLeft.isDown)
            groups.push(this.tank.triggeredEquipmentGroup(0))
        if(input.bumperRight.isDown)
            groups.push(this.tank.triggeredEquipmentGroup(1))
        if(input.action1.isDown)
            groups.push(this.tank.triggeredEquipmentGroup(2))
        if(input.action2.isDown)
            groups.push(this.tank.triggeredEquipmentGroup(3))
        if(input.action3.isDown)
            groups.push(this.tank.triggeredEquipmentGroup(4))
        if(input.action4.isDown)
            groups.push(this.tank.triggeredEquipmentGroup(5))

        this.triggerEquipmentGroup(groups.flat(), t)
    }

    private updateTurretRing(aim: AxisInput)
    {
        const direction = this.angle + this.turretAngle
        const distance = Phaser.Math.Clamp(aim.displacement, 70, 450)
        // The position of the tank itself follows the body only after this update.
        const { center } = this.body as Phaser.Physics.Arcade.Body
        this._turretRing.setPosition(center.x + Math.cos(direction * Phaser.Math.DEG_TO_RAD) * distance, center.y + Math.sin(direction * Phaser.Math.DEG_TO_RAD) * distance)
        this._turretRingCircle.isFilled = Math.abs(shortestTurn(direction, aim.direction)) <= 2
    }

    public takeDamage(damage: Damage, flightDirection: number) : DamageDealt
    {
        const damageTaken = super.takeDamage(damage, flightDirection)
        if(damageTaken.dealtStructureDamage)
        {
            const equipmentDestroyedChance = damageTaken.structureDamage / this.structureValue.max
            console.log(equipmentDestroyedChance)
            if(Math.random() < equipmentDestroyedChance)
            {
                const nonDestroyedEquipment = this.tank.allEquipment.filter(e => e.isDestroyed === false)
                if(nonDestroyedEquipment.length > 0)
                {
                    const equipment = nonDestroyedEquipment[Math.floor(Math.random() * nonDestroyedEquipment.length)]
                    equipment.destroy()
                    console.log("Equipment has been destroyed!", equipment.manufacturer, equipment.modelName)
                }
            }
        }
        return damageTaken
    }

    protected killInternal() { this._turretRing.destroy() }

    protected killEffect()
    {
        ParticleHelpers.explosionBigWith(this.scene, this.x, this.y, 1.5, 'particle_blue', 750, 150);
    }
}

/**
 * Everything about a player that survives a room change: the tank with its equipment, and its condition.
 * It is created once per run. The player entities of all rooms use the same instance.
 */
export class PlayerState
{
    public readonly shield: ClampedNumber
    public readonly hull: ClampedNumber
    public readonly structure: ClampedNumber
    public readonly heat: ClampedNumber

    constructor(public readonly tank: Tank)
    {
        this.shield = new ClampedNumber(tank.shield)
        this.hull = new ClampedNumber(tank.hull)
        this.structure = new ClampedNumber(tank.structure)
        this.heat = new ClampedNumber(tank.maxHeat, 0, 0)
        tank.addEquipmentChangedListener(t => { this.shield.max = t.shield; this.hull.max = t.hull; this.structure.max = t.structure; this.heat.max = t.maxHeat })
    }
}
