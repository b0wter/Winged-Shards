import Phaser from 'phaser'
import PhysicalEntity from './PhysicalEntity'
import { Teams } from  './Teams'
import { AimDistance, PlayerInput, Trigger, distanceInRoom, stillSilent, triggersOf } from '~/rules/input'
import { Mount, TriggeredEquipment } from './TriggeredEquipment'
import { Damage, HitSide, Sides, eachSide } from '~/rules/damage'
import ClampedNumber from '~/utilities/ClampedNumber'
import { AddEntityFunc, AddProjectileFunc } from '~/scenes/ColliderCollection'
import { Tank } from './Tank'
import { BarrierGenerator } from './BarrierGenerator'
import BarrierLine from './BarrierLine'
import ChargeBall from './ChargeBall'
import { HardPoint, HardPointPosition } from './Hardpoint'
import GameplayScene from '~/scenes/GameplayScene'
import PlayerColor from '~/utilities/PlayerColor'
import DamageDealt from './DamageDealt'
import InitialPosition from '~/utilities/InitialPosition'
import { IInputProvider } from '~/providers/InputProvider'
import { IPlayerProvider, IEnemyProvider, IProviderCollection } from '~/providers/EntityProvider'
import { ILineOfSightProvider } from '~/providers/LineOfSightProdiver'
import { ParticleHelpers } from '~/helpers/Particles'
import { slowedDown } from '~/rules/barrier'
import { isCloseToFiring } from '~/rules/charge'
import { drive, shortestTurn, speedAfterObstacles } from '~/rules/movement'
import { NoKick, NoRocking, both, kickOf, kicked, rockedBy, shiftOf } from '~/rules/recoil'

export class PlayerEntity extends PhysicalEntity
{
    public static readonly Colors = [ 
        new PlayerColor(Phaser.Display.Color.HexStringToColor("#FF0700")), 
        new PlayerColor(Phaser.Display.Color.HexStringToColor("#02F4FF")), 
        new PlayerColor(Phaser.Display.Color.HexStringToColor("#A7FF00"))
    ]

    public get tank() { return this._state.tank }

    public get hasInput() { return this._input.request() !== undefined }

    private _turretSprite: Phaser.GameObjects.Image
    private _turretDirection: Phaser.GameObjects.Line
    /**
     * Shows where the turret points. Not a child of the tank, because enemies would cover it.
     */
    private _turretRing: Phaser.GameObjects.Container
    private _turretRingCircle: Phaser.GameObjects.Arc
    /**
     * Shows where a player without a mouse pointer aims.
     */
    private _aimCross?: Phaser.GameObjects.Container
    /**
     * Undefined for a tank without a barrier generator.
     */
    public readonly barrier?: BarrierLine

    /**
     * Along the hull, negative in reverse.
     */
    private _speed = 0

    /**
     * What the shots since the last step of the physics do to the tank. The next step applies it.
     */
    private _kick = NoKick
    private _rocking = NoRocking

    /**
     * The last aim of the input device. Without one the turret points straight ahead.
     */
    private _aim: PlayerInput['aim']

    /**
     * For walls, the same for all tanks. It fits the maps: smaller tanks would get where enemies find no route to them.
     */
    public static readonly BodySize = 44

    private static readonly AllSilent : readonly boolean[] = Array(6).fill(true)
    /**
     * Triggers that do nothing although they are held, the index is the trigger group.
     */
    private _silent = PlayerEntity.AllSilent
    /**
     * What the tank is told to do in this frame. The index is the trigger group.
     */
    public get triggers() { return this._triggers }
    private _triggers: readonly Trigger[] = []
    /**
     * Built once, because the equipment does not change during a run.
     */
    private readonly _mounted: readonly { readonly group: number, readonly equipment: TriggeredEquipment, readonly mount: Mount }[]
    private readonly _chargeBalls = new Map<TriggeredEquipment, ChargeBall>()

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
                public readonly playerNumber: number, 
                private _input: IInputProvider, 
                private _providerCollection: IProviderCollection
                )
    {
        super(scene, position, _state.tank.spriteKey, Teams.Players, _state.shield, _state.hull, _state.structure, _state.heat, PlayerEntity.BodySize, _state.tank.hitArea, colliderGroupFunc)
        const _tank = _state.tank
        this._turretSprite = scene.add.image(_tank.turretOffset.x, _tank.turretOffset.y, _tank.turretSpriteKey) 
        this.add(this._turretSprite)
        
        const directionArrow = scene.add.line(35, 0, 0, 0, 35, 0, PlayerEntity.Colors[playerNumber].lighter)
        directionArrow.setOrigin(0, 0)
        directionArrow.setLineWidth(2)
        this.add(directionArrow)

        this._turretDirection = scene.add.line(_tank.turretOffset.x, _tank.turretOffset.y, 35 , 0, 70, 0, PlayerEntity.Colors[playerNumber].darker)
        this._turretDirection.setOrigin(0, 0)
        this._turretDirection.setLineWidth(2)
        this.add(this._turretDirection)

        const color = PlayerEntity.Colors[playerNumber].normal
        const outline = scene.add.circle(0, 0, 8).setStrokeStyle(4, 0x000000)
        this._turretRingCircle = scene.add.circle(0, 0, 8, color).setStrokeStyle(2, color)
        this._turretRing = scene.add.container(position.x, position.y, [outline, this._turretRingCircle]).setDepth(1)

        if(!_input.hasPointer) {
            const cross = [[12, 4, 0x000000], [4, 12, 0x000000], [8, 2, color], [2, 8, color]]
            this._aimCross = scene.add.container(position.x, position.y, cross.map(([width, height, fill]) => scene.add.rectangle(0, 0, width, height, fill))).setDepth(1)
        }

        this._mounted = PlayerEntity.AllSilent.flatMap((_, group) => _tank.triggeredEquipmentGroup(group).map(([equipment, hardpoint]) => ({ group, equipment, mount: this.mountAt(scene, hardpoint) })))

        if(_state.barrier)
            this.barrier = new BarrierLine(scene, this, _state.barrier.generator, color)
    }

    private mountAt(scene: GameplayScene, hardpoint: HardPoint) : Mount
    {
        const isHullMounted = hardpoint.position === HardPointPosition.Hull
        const angle = () => this.angle + (isHullMounted ? 0 : this.turretAngle) + hardpoint.angle
        return {
            scene,
            colliderFunc: this._projectileCollider,
            providers: this._providerCollection,
            owner: this,
            angle,
            position: () => {
                const { x, y } = isHullMounted ? { x: 0, y: 0 } : this.tank.turretOffset
                const offset = Phaser.Math.Rotate(new Phaser.Math.Vector2(hardpoint.offsetX + x, hardpoint.offsetY + y), angle() * Phaser.Math.DEG_TO_RAD)
                return new Phaser.Math.Vector2(this.x + offset.x, this.y + offset.y)
            },
            onShot: recoil => {
                const gun = angle() - this.angle
                this._kick = both(this._kick, kickOf(recoil, gun, !isHullMounted, Math.random()))
                this._rocking = rockedBy(this._rocking, recoil, gun)
            }
        }
    }

    public update(t: number, dt: number)
    {
        if(this.active === false) return
        this._state.angle = this.angle
        this.updateEquipment(t, dt, this.x, this.y, this.angle)
        const held = this.requestInput()?.triggers
        this._triggers = triggersOf(this._silent, held)
        this._silent = stillSilent(this._silent, held)
        this.barrier?.update(this._triggers[this._state.barrier!.group] === 'held', dt / 1000)
        this.handleTriggers(this._triggers, t, dt / 1000)
        this.showCharges(dt)
        this.showAim()
        this.rock(dt / 1000)
    }

    private requestInput() : PlayerInput | undefined
    {
        const input = this._input.request()
        this._aim = input?.aim ?? this._aim
        return input
    }

    /**
     * Drives and turns for one step of the physics, which can run several times per frame or not at all.
     * Everything else a tank does happens once per frame in `update`.
     */
    public step(seconds: number)
    {
        const others = [...this._providerCollection.players.all(), ...this._providerCollection.enemies.all()]
        this.undoMoveIntoContact(others)

        const input = this.requestInput()
        // Without an input device the tank rolls to a stop and keeps its aim.
        const driveInput = { throttle: input?.throttle ?? 0, steering: input?.steering ?? 0, aim: this._aim?.direction }
        const values = this.barrier?.isUp ? slowedDown(this.tank) : this.tank
        // Walls and contact with other tanks have reduced the velocity since the last step, not the speed.
        const speedLeft = speedAfterObstacles(this._speed, (this.body as Phaser.Physics.Arcade.Body).velocity, values, driveInput.throttle)

        // Not earlier, otherwise the push would look like a speed that an obstacle has taken.
        const motion = kicked({ speed: speedLeft, hull: this.angle, turret: this.turretAngle }, this._kick, values)
        this._kick = NoKick
        const { speed, hull, turret } = drive(motion, values, driveInput, seconds)
        this._speed = speed
        this.setAngle(hull)
        this.turretAngle = turret

        this.moveAround(others, { x: Math.cos(this.rotation) * speed, y: Math.sin(this.rotation) * speed })
    }

    /**
     * Neither motion nor recoil nor held triggers nor a tank that has been destroyed in another room survive a room change.
     */
    public enterRoom()
    {
        if(this._state.isDestroyed) {
            this.removeFromRoom()
            return
        }
        this._speed = 0
        this._kick = NoKick
        this._rocking = NoRocking
        this.setVelocity(0, 0)
        this.turretAngle = 0
        this._aim = undefined
        this._silent = PlayerEntity.AllSilent
        this.barrier?.lower()
    }

    private updateEquipment(t, dt, x, y, angle)
    {
        const update = this.tank.update(t, dt, [], false)
        this.shields += update.shield
        this.structure += update.structure
        this.heat += update.heat
        //TODO: speed bonus is not included!
    }

    private handleTriggers(triggers: readonly Trigger[], t: number, seconds: number)
    {
        this._mounted.forEach(({ group, equipment, mount }) => equipment.follow(mount, triggers[group], t, seconds))
    }

    private showCharges(ms: number)
    {
        for(const { equipment, mount } of this._mounted)
        {
            const { charge } = equipment, ball = this._chargeBalls.get(equipment)
            if(charge === undefined) {
                ball?.hide()
                continue
            }
            const shown = ball ?? new ChargeBall(this.scene, this)
            this._chargeBalls.set(equipment, shown)
            const muzzle = mount.position().subtract(this.point).rotate(-this.rotation)
            shown.show(charge, muzzle, isCloseToFiring(this.heatValue), ms)
        }
    }

    /**
     * Only the pictures move, along the side axis of the hull. What shows a rule stays in place.
     */
    private rock(seconds: number)
    {
        this._rocking = { ...this._rocking, age: this._rocking.age + seconds }
        const shift = shiftOf(this._rocking)
        this.mainSprite.y = shift
        this._shieldGlow.y = shift
        this._turretSprite.y = this.tank.turretOffset.y + 2 * shift
    }

    private showAim()
    {
        const aim = this._aim ?? { direction: this.angle, distance: AimDistance }
        const turret = this.angle + this.turretAngle
        // The position of the tank itself follows the body only after this update.
        const { center } = this.body as Phaser.Physics.Arcade.Body
        const { width, height } = this.gameplayScene.roomSize
        const place = (sign: Phaser.GameObjects.Container | undefined, direction: number, distance: number) => {
            // Unlike a mouse pointer, the aim of a gamepad can be outside of the room.
            const shown = this._aimCross ? Math.min(distance, distanceInRoom(center, direction, width, height, 32)) : distance
            sign?.setPosition(center.x + Math.cos(direction * Phaser.Math.DEG_TO_RAD) * shown, center.y + Math.sin(direction * Phaser.Math.DEG_TO_RAD) * shown)
        }
        place(this._turretRing, turret, Phaser.Math.Clamp(aim.distance, 70, 450))
        place(this._aimCross, aim.direction, aim.distance)
        this._turretRingCircle.isFilled = Math.abs(shortestTurn(turret, aim.direction)) <= 2
    }

    public takeDamage(damage: Damage, side: HitSide) : DamageDealt
    {
        const damageTaken = super.takeDamage(damage, side)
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

    protected killInternal()
    {
        this._state.isDestroyed = true
        // Their bars would keep showing a charge.
        this._mounted.forEach(({ equipment, mount }) => equipment.follow(mount, 'silent', 0, 0))
        this._turretRing.destroy()
        this._aimCross?.destroy()
        this.barrier?.destroy()
    }

    protected killEffect()
    {
        ParticleHelpers.explosionBigWith(this.scene, this.x, this.y, 1.5, 'particle_blue', 750, 150);
    }
}

/**
 * Key in the registry for the team of the run: a `PlayerState[]`, the index is the player number.
 */
export const TeamKey = "team"

/**
 * Everything about a player that survives a room change: the tank with its equipment, and its condition.
 * It is created once per run. The player entities of all rooms use the same instance.
 */
export class PlayerState
{
    public readonly shield: ClampedNumber
    public readonly hull: Sides<ClampedNumber>
    public readonly structure: ClampedNumber
    public readonly heat: ClampedNumber

    /**
     * Direction of the hull in degrees, a copy for the bars. In a room the angle of the entity counts.
     */
    public angle = 0

    /**
     * A destroyed tank stays destroyed for the rest of the run.
     */
    public isDestroyed = false

    /**
     * The barrier generator of the tank and its trigger group.
     */
    public readonly barrier?: { readonly generator: BarrierGenerator, readonly group: number }

    public get indexedEquipment() : [number, TriggeredEquipment[]][] { return [0, 1, 2, 3, 4, 5].map(i => [i, this.tank.triggeredEquipmentGroup(i).map(([e, _]) => e)]) }

    constructor(public readonly tank: Tank)
    {
        this.shield = new ClampedNumber(tank.shield)
        this.hull = eachSide(side => new ClampedNumber(tank.hull[side]))
        this.structure = new ClampedNumber(tank.structure)
        this.heat = new ClampedNumber(tank.maxHeat, 0, 0)
        tank.addEquipmentChangedListener(t => { this.shield.max = t.shield; eachSide(side => this.hull[side].max = t.hull[side]); this.structure.max = t.structure; this.heat.max = t.maxHeat })

        const barrier = tank.barrierGenerator
        if(barrier) {
            this.barrier = barrier
            this.heat.addChangeListener(heat => barrier.generator.followHeat(heat))
        }
    }
}
