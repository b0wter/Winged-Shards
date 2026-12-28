import Phaser from 'phaser'
import { AddProjectileFunc } from '~/scenes/ColliderCollection'
import { Equipment } from './Equipment'
import { CurrentStatusChange } from './StatusChanges'
import GameplayScene from '~/scenes/GameplayScene'
import PhysicalEntity from './PhysicalEntity'
import { LaunchFactors } from './Projectile'
import { IProviderCollection } from '~/providers/EntityProvider'
import { Trigger } from '~/rules/input'
import { Recoil } from '~/rules/recoil'

export type EquipmentCooldownChangedCallback = (equipment: TriggeredEquipment, remainingCooldown: number) => void
export type EquipmentCooldownFinishedCallback = (equipment: TriggeredEquipment) => void

/**
 * What equipment has to know about its place. It stays the same as long as its owner is in a room.
 */
export interface Mount
{
    readonly scene: GameplayScene
    readonly colliderFunc: AddProjectileFunc
    readonly providers: IProviderCollection
    readonly owner: PhysicalEntity
    /** Of the muzzle, now. */
    readonly position: () => Phaser.Math.Vector2
    /** Direction in the room in degrees, now. */
    readonly angle: () => number
    /** Has to be called once per shot, after everything in it has been launched. */
    readonly onShot: (recoil: Recoil) => void
}
export type EquipmentNumberOfUsageCallback = (equipment: TriggeredEquipment, usesLeft: number) => void

export abstract class TriggeredEquipment extends Equipment
{
    protected abstract readonly cooldown: number 
    public abstract readonly completeCooldown: number
    public abstract readonly heatPerTrigger: number

    abstract get range() : number

    private lastUsedAt = 0

    protected cooldownModifier = 1

    private readonly cooldownChangedCallbacks : EquipmentCooldownChangedCallback[] = []
    private readonly numberOfUsesCallbacks : EquipmentNumberOfUsageCallback[] = []
    private readonly cooldownFinishedCallbacks: EquipmentCooldownFinishedCallback[] = []

    public readonly statusChangePerSecond = CurrentStatusChange.zero

    public static readonly class: string = "triggered"
    public readonly class: string = TriggeredEquipment.class
    public readonly kind: string = "triggered"

    public abstract get numberOfUses() : number

    private cooldownFinishedOnPreviousUpdate = false

    constructor()
    {
        super()
    }

    /**
     * Attempts to trigger this equipment. If it works, the owner gets its heat.
     */
    public trigger(mount: Mount, time: number) : void
    {
        const { heatValue } = mount.owner
        if(this.heatPerTrigger > heatValue.remaining || !this.isReady(time)) return
        this.use(mount, time)
        heatValue.add(this.heatPerTrigger)
    }

    protected isReady(time: number) : boolean
    {
        return time - this.lastUsedAt > this.completeCooldown * this.cooldownModifier && this.canBeTriggered && this.isDestroyed === false
    }

    /**
     * Without any conditions, and without heat.
     */
    protected use(mount: Mount, time: number, factors?: LaunchFactors)
    {
        this.internalTrigger(mount, time, factors)
        this.lastUsedAt = time
        this.cooldownFinishedOnPreviousUpdate = false
    }

    /**
     * From 0 to 1 while it charges, otherwise undefined.
     */
    public get charge() : number | undefined { return undefined }

    /**
     * Has to be called in every frame of a player, with what the trigger says.
     * @param _seconds Length of the frame.
     */
    public follow(mount: Mount, trigger: Trigger, time: number, _seconds: number) : void
    {
        if(trigger === 'held') this.trigger(mount, time)
    }

    protected abstract get canBeTriggered()

    public update(t: number, dt: number, _)
    {
        this.internalUpdate(t, dt)
        if(this.cooldownFinishedOnPreviousUpdate === false)
        {
            const remainingCooldown = Math.max(0, this.lastUsedAt + this.completeCooldown - t)
            this.cooldownChangedCallbacks.forEach(x => x(this, remainingCooldown))
            if(remainingCooldown === 0)
            {
                this.cooldownFinishedOnPreviousUpdate = true
                this.cooldownFinishedCallbacks.forEach(c => c(this))
            }
        }
        return CurrentStatusChange.zero
    }

    protected abstract internalUpdate(t, dt)

    protected abstract internalTrigger(mount: Mount, time: number, factors?: LaunchFactors) : void

    protected mountOffset()
    {
        return new Phaser.Math.Vector2(0, 0)
    }

    public addCooldownChangedCallback(c: EquipmentCooldownChangedCallback)
    {
        this.cooldownChangedCallbacks.push(c)
    }

    public addCooldownFinishedCallback(c: EquipmentCooldownFinishedCallback)
    {
        this.cooldownFinishedCallbacks.push(c)
    }

    public addNumberOfUsesCallback(c: EquipmentNumberOfUsageCallback)
    {
        this.numberOfUsesCallbacks.push(c)
    }

    public removeCooldownChangedCallback(c: EquipmentCooldownChangedCallback)
    {
        this.cooldownChangedCallbacks.forEach( (item, index) => {
            if(item === c) this.cooldownChangedCallbacks.splice(index,1);
          });
    }

    public removeCooldownFinishedCallback(c: EquipmentCooldownFinishedCallback)
    {
        this.cooldownFinishedCallbacks.forEach( (item, index) => {
            if(item === c) this.cooldownFinishedCallbacks.splice(index,1);
          });
    }

    public removeNumberOfUsesCallback(c: EquipmentNumberOfUsageCallback)
    {
        this.numberOfUsesCallbacks.forEach( (item, index) => {
            if(item === c) this.numberOfUsesCallbacks.splice(index,1);
          });
    }

    protected triggerNumberOfUsesCallbacks(i: number)
    {
        this.numberOfUsesCallbacks.forEach(c => c(this, i))
    }
}

export type TriggeredEquipmentTemplate = () => TriggeredEquipment