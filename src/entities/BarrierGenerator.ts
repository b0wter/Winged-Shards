import { Equipment, EquipmentTypes } from './Equipment'
import { HardPointSize, HardPointType } from './Hardpoint'
import { CurrentStatusChange, MaxStatusChange } from './StatusChanges'
import { Barrier, HeatLevel, afterHeat, canBeRaised, hold } from '~/rules/barrier'
import ClampedNumber from '~/utilities/ClampedNumber'
import { Manufacturers } from '~/utilities/Manufacturers'

/**
 * Keeps up a barrier for as long as its trigger is held. Not a `TriggeredEquipment`: it has neither uses nor a cooldown.
 */
export class BarrierGenerator extends Equipment
{
    public static readonly class = "barrier"
    public readonly class = BarrierGenerator.class
    public readonly type = EquipmentTypes.Ability
    public readonly manufacturer = Manufacturers.RobotOrbit
    public readonly modelName = "Barrier Generator"
    public readonly hardPointSize = HardPointSize.Small
    public readonly hardPointType = HardPointType.WithoutExtras
    public readonly price = 100
    public readonly maxStatusChange = MaxStatusChange.zero

    private barrier: Barrier = { isUp: false, isCollapsed: false, wasHeld: false }

    public get isUp() { return this.barrier.isUp && !this.isDestroyed }
    public get isCollapsed() { return this.barrier.isCollapsed && !this.isDestroyed }

    public canBeRaised(heat: HeatLevel) { return canBeRaised(this.barrier, heat) && !this.isDestroyed }

    /**
     * Has to be called once per frame.
     */
    public hold(isHeld: boolean, heat: ClampedNumber, seconds: number)
    {
        const next = hold(this.barrier, isHeld && !this.isDestroyed, heat, seconds)
        this.barrier = next.barrier
        heat.add(next.heat)
    }

    /**
     * Has to be called after every change of the heat.
     */
    public followHeat(heat: HeatLevel)
    {
        this.barrier = afterHeat(this.barrier, heat)
    }

    public lower()
    {
        this.barrier = { ...this.barrier, isUp: false }
    }

    public statusChangePerDeltaTime(_: number) { return CurrentStatusChange.zero }

    public update(_t: number, _dt: number, _isMoving: boolean) { return CurrentStatusChange.zero }
}
