import Phaser from 'phaser'
import { Teams } from './Teams'
import { Mount, TriggeredEquipment, TriggeredEquipmentTemplate } from './TriggeredEquipment'
import { MaxStatusChange, CurrentStatusChange } from './StatusChanges'
import { HardPointType, HardPointSize } from './Hardpoint'
import { Manufacturers, manufacturerToString } from '~/utilities/Manufacturers'
import { EquipmentTypes } from './Equipment'
import ClampedNumber from '~/utilities/ClampedNumber'
import { LaunchFactors, Projectile, ProjectileTemplate } from './Projectile'
import { NoCharge, ChargeValues, charged, levelOf } from '~/rules/charge'
import { Trigger } from '~/rules/input'
import { Vector } from '~/rules/movement'
import { NoRecoil, Recoil } from '~/rules/recoil'

export interface None { kind: string }
export interface Angular { degreesDistance: number, kind: string }
export interface Parallel { distanceToNext: number, kind: string }
export interface Random { maxDegrees: number, kind: string}
export type WeaponSpread = None | Angular | Parallel | Random

export const NoSpread : WeaponSpread = { kind: "None" }
export function AngularSpread(angle: number) : WeaponSpread { return { degreesDistance: angle, kind: "Angular" } }
export function ParallelSpread(distanceToNext: number) : WeaponSpread { return { distanceToNext: distanceToNext, kind: "Parallel" } }
export function RandomSpread(maxAngle: number) : WeaponSpread { return { maxDegrees: maxAngle, kind: "Random" } }

export type EquipmentReloadChangedCallback = (equipment: MagazineProjectileWeapon, remainingCooldown: number) => void
export type EquipmentReloadFinishedCallback = (equipment: MagazineProjectileWeapon) => void
/** `level` from 0 to 1, undefined once at the end of a charge. */
export type ChargeChangedCallback = (level: number | undefined) => void

export abstract class Weapon extends TriggeredEquipment
{
    public statusChangePerDeltaTime(dt: number) { return CurrentStatusChange.zero }
    public type = EquipmentTypes.Weapon

    public get range() { return this.projectile.range }

    public get numberOfUses() { return Number.POSITIVE_INFINITY }

    public static readonly class = "weapon"
    public readonly kind = Weapon.class

    /**
     * Time it takes for the weapon to shoot (initial delay, delay between shots, ...) and cool down.
     */
    get completeCooldown() { return this.cooldown + this.initialDelay + (this.shotsPerTrigger - 1) * this.delayBetweenShots} 

    protected get canBeTriggered() { return true }

    public readonly maxStatusChange = MaxStatusChange.zero

    public abstract readonly projectile: ProjectileTemplate
    /**
     * A single weapon trigger can trigger multiple shots of multiple projectiles.
     * `shotsPerTrigger` is the number of shots fired. The number of shots
     * per projectile is defined by `projectilesPerShot`.
     */
    public abstract readonly shotsPerTrigger: number
    /**
     * A single weapon trigger can trigger multiple shots. These shots may contain multiple projectiles.
     */
    public abstract readonly projectilesPerShot: number
    public abstract readonly spread: WeaponSpread
    /**
     * Of every shot, however many projectiles it has.
     */
    public readonly recoil: Recoil = NoRecoil
    public abstract readonly initialDelay: number
    public abstract readonly delayBetweenShots: number
    public abstract readonly hardPointSize: HardPointSize
    public abstract readonly hardPointType: HardPointType
    public abstract readonly manufacturer: Manufacturers
    public abstract readonly modelName: string

    constructor()
    {
        super()
    }

    /**
     * Triggers this weapon without checking conditions (cooldown, heat, ...).
     */
    protected internalTrigger(mount: Mount, _time: number, factors?: LaunchFactors)
    {
        const { scene, colliderFunc, providers, owner } = mount
        const salvo: Projectile[] = []
        const fire = () => { 
            // The remaining shots of a burst are lost with the tank.
            if(owner.active === false) return
            const pos = mount.position()
            const angle = mount.angle()
            const launch = (position: Vector, direction: number) => this.projectile.instantiate(scene, { position, direction, owner, providers, colliderFunc, salvo, factors })
            switch(this.spread.kind)
            {
                case "None":
                    if(this.projectilesPerShot > 1)
                        console.warn("Triggered a weapon with multiple shots but no spread! Is this what you want? The projectiles will overlay.")
                    for(let i = 0; i < this.projectilesPerShot; i++)
                        launch(pos, angle)
                    break
                case "Angular":
                    if(this.projectilesPerShot === 1)
                        console.warn("Triggered a weapon with angular spread but only a single projectile per shot. Is this what you want?")
                    const angularSpread = this.spread as Angular
                    const angularStart = -(this.projectilesPerShot - 1) * angularSpread.degreesDistance / 2
                    for(let i = 0; i < this.projectilesPerShot; i++)
                        launch(pos, angle + angularStart + i * angularSpread.degreesDistance)
                    break
                case "Random":
                    const randomSpread = this.spread as Random
                    for(let i = 0; i < this.projectilesPerShot; i++) {
                        const s = Math.random() * randomSpread.maxDegrees
                        launch(pos, angle + s - randomSpread.maxDegrees / 2)
                    }
                    break
                case "Parallel":
                    if(this.projectilesPerShot === 1)
                        console.warn("Triggered a weapon with parallel spread but only a single projectile per shot. Is this what you want?")
                    const parallelSpread = this.spread as Parallel
                    const parallelStart = -(this.projectilesPerShot - 1) * parallelSpread.distanceToNext / 2
                    for(let i = 0; i < this.projectilesPerShot; i++){
                        const rot = Phaser.Math.Rotate(new Phaser.Math.Vector2(0, parallelStart + i * parallelSpread.distanceToNext), angle * Phaser.Math.DEG_TO_RAD)
                        launch({ x: pos.x + rot.x, y: pos.y + rot.y }, angle)
                    }
                    break
            }
            mount.onShot(this.recoil)
        }

        if(owner.team !== Teams.Players) this.cooldownModifier = 2

        let configuredFire : () => void
        if(this.shotsPerTrigger > 1)
            configuredFire = () => { const timer = new Phaser.Time.TimerEvent({ repeat: this.shotsPerTrigger - 1, callback: fire, callbackScope: this, delay: this.delayBetweenShots}); scene.time.addEvent(timer) }
        else
            configuredFire = fire

        if(this.initialDelay === 0)
            configuredFire()
        else
            scene.time.addEvent(new Phaser.Time.TimerEvent({delay: this.initialDelay, callback: configuredFire }))
    }

    protected internalUpdate(t: number, dt: number)
    {
        //
    }
}

/**
 * Fires when its trigger is let go, the stronger the longer it was held (F-09).
 */
export abstract class ChargeWeapon extends Weapon
{
    public abstract readonly charging: ChargeValues
    /**
     * Of a full charge, the projectile itself is the one of a tap.
     */
    public abstract readonly fullFactors: LaunchFactors

    public get heatPerTrigger() { return this.charging.firstHeat }

    private _charge = NoCharge
    public get charge() { return levelOf(this._charge, this.charging) }

    private readonly chargeChangedCallbacks: ChargeChangedCallback[] = []

    public follow(mount: Mount, trigger: Trigger, time: number, seconds: number)
    {
        const before = this.charge, { heatValue } = mount.owner
        const { charge, heat, shot } = charged(this._charge, this.isDestroyed ? 'silent' : trigger, this.isReady(time), heatValue, this.charging, seconds)
        this._charge = charge
        heatValue.add(heat)
        if(shot !== undefined)
            this.use(mount, time, { damage: this.factorAt(shot, this.fullFactors.damage), picture: this.factorAt(shot, this.fullFactors.picture) })
        if(this.charge !== before)
            this.chargeChangedCallbacks.forEach(c => c(this.charge))
    }

    private factorAt(level: number, full: number)
    {
        return 1 + level * (full - 1)
    }

    public addChargeChangedCallback(c: ChargeChangedCallback)
    {
        this.chargeChangedCallbacks.push(c)
    }
}

export abstract class ProjectileWeapon extends Weapon
{
    public abstract readonly maxAmmo: number

    public ammo = new ClampedNumber(1)

    public get numberOfUses()
    {
        return this.ammo.current
    }

    constructor()
    {
        super()
        setTimeout(() => {
            this.ammo.setMax(this.maxAmmo, true)
            this.triggerNumberOfUsesCallbacks(this.ammo.current)
        })
    }

    protected get canBeTriggered() 
    {
        return this.ammo.current > 0
    }

    protected internalTrigger(mount: Mount, time: number, factors?: LaunchFactors)
    {
        super.internalTrigger(mount, time, factors)
        this.ammo.current -= 1
        this.triggerNumberOfUsesCallbacks(this.ammo.current)
    }
}

export abstract class MagazineProjectileWeapon extends ProjectileWeapon
{
    public abstract shotsPerMagazine: number
    public abstract magazineReload: number
    public get shotsLeftInMagazine() { return this._shotsLeftInMagazine }

    private _shotsLeftInMagazine: number = 0
    private _isReloadingMagazine = false
    private _startedReloadAt = 0

    private readonly reloadChangedCallbacks : EquipmentReloadChangedCallback[] = []
    private readonly reloadFinishedCallbacks: EquipmentReloadFinishedCallback[] = []

    constructor()
    {
        super()
        setTimeout(() => {
            this._shotsLeftInMagazine = this.shotsPerMagazine
            this.triggerReloadFinishedCallback()
        })
    }

    public internalUpdate(t: number, dt: number)
    {
        super.internalUpdate(t, dt)
        if(this._isReloadingMagazine)
        {
            const passedSinceReload = t - this._startedReloadAt
            if(passedSinceReload >= this.magazineReload)
                this.finishReload()
            else
                this.triggerReloadChangedCallback(passedSinceReload)
        }
    }

    protected get canBeTriggered()
    {
        return super.canBeTriggered && this._isReloadingMagazine === false && this._shotsLeftInMagazine !== 0
    }

    protected internalTrigger(mount: Mount, time: number, factors?: LaunchFactors)
    {
        // First, because the bars ask for it as soon as the ammunition changes.
        this._shotsLeftInMagazine--
        super.internalTrigger(mount, time, factors)
        if(this._shotsLeftInMagazine === 0 && this.ammo.current !== 0)
            this.reload(time)
    }

    private reload(time: number)
    {
        this._isReloadingMagazine = true
        this._startedReloadAt = time
    }

    private finishReload()
    {
        this._shotsLeftInMagazine = Math.min(this.ammo.current, this.shotsPerMagazine)
        this._isReloadingMagazine = false
        this.triggerReloadFinishedCallback()
    }

    public addReloadChangedCallback(c: EquipmentReloadChangedCallback)
    {
        this.reloadChangedCallbacks.push(c)
    }

    public addReloadFinishedCallback(c: EquipmentReloadFinishedCallback)
    {
        this.reloadFinishedCallbacks.push(c)
    }

    public removeReloadChangedCallback(c: EquipmentReloadChangedCallback)
    {
        this.reloadChangedCallbacks.forEach( (item, index) => {
            if(item === c) this.reloadChangedCallbacks.splice(index,1);
          });
    }

    public removeReloadFinishedCallback(c: EquipmentReloadFinishedCallback)
    {
        this.reloadFinishedCallbacks.forEach( (item, index) => {
            if(item === c) this.reloadFinishedCallbacks.splice(index,1);
          });
    }

    private triggerReloadFinishedCallback()
    {
        this.reloadFinishedCallbacks.forEach(c => c(this))
    }

    private triggerReloadChangedCallback(remaining: number)
    {
        this.reloadChangedCallbacks.forEach(c => c(this, remaining))
    }
}

export type WeaponTemplate = () => Weapon
