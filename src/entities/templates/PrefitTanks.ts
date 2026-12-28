import { Equipment } from '../Equipment'
import { TriggeredEquipmentTemplate } from '../TriggeredEquipment'
import { Tank, TankTemplate } from '../Tank'
import { asHardPointEquipment } from '../Hardpoint'
import * as Tanks from './Tanks'
import * as Weapons from './Weapons'
import * as ShieldGenerators from './ShieldGenerators'
import * as HeatExchangers from './HeatExchangers'
import { DummyAbilityTemplate } from './Abilities'
import { BarrierGenerator } from '../BarrierGenerator'

export abstract class PrefitTank
{
    public abstract readonly tank: TankTemplate
    public abstract readonly equipment: (() => Equipment)[]
    /**
     * Everything that belongs to a trigger group.
     */
    public abstract readonly triggeredEquipment: [() => Equipment, number][]

    /**
     * Creates a tank with its own hardpoints and equipment.
     */
    public instantiate() : Tank
    {
        const tank = this.tank.instantiate()
        this.triggeredEquipment.forEach(([template, group], i) => {
            tank.hardpoints[i].equipment = asHardPointEquipment(template())
            tank.hardpoints[i].equipmentGroup = group
        })
        this.equipment.forEach((template, i) => {
            const hardpoint = tank.hardpoints[i + this.triggeredEquipment.length]
            if(hardpoint === undefined)
                console.warn("Tried to create a tank with more equipment than hardpoints. Skipping creating of", template())
            else
                hardpoint.equipment = asHardPointEquipment(template())
        })
        return tank
    }
}

export class MediumTank extends PrefitTank
{
    tank = Tanks.MediumTank
    equipment = [
    ]
    triggeredEquipment : [TriggeredEquipmentTemplate, number][] = [
        [Weapons.HeavyAutoCannonTemplate, 0],
        [Weapons.LightAutoCannonTemplate, 1],
        [Weapons.LightAutoCannonTemplate, 1]
    ]
}

export class HeavyTank extends PrefitTank
{
    tank = Tanks.HeavyTank
    equipment = []
    triggeredEquipment : [TriggeredEquipmentTemplate, number][] = [
        [Weapons.HeavyAutoCannonTemplate, 0],
        [Weapons.MediumAutoCannonTemplate, 1],
        [Weapons.MediumAutoCannonTemplate, 1]
    ]
}

export class LongRangeTank extends PrefitTank
{
    tank = Tanks.LongRangeTank
    equipment = []
    triggeredEquipment : [TriggeredEquipmentTemplate, number][] = [
        [Weapons.HeavyCannonTemplate, 0],
        [Weapons.RocketLauncherTemplate, 1],
        [Weapons.RocketLauncherTemplate, 1]
    ]
}

export class TestingTank extends PrefitTank
{
    tank = Tanks.TestingTank
    equipment = [
        () => new ShieldGenerators.SmallShieldGenerator(),
        () => new ShieldGenerators.SmallShieldGenerator()
    ]
    triggeredEquipment : [TriggeredEquipmentTemplate, number][] = [
        [Weapons.TestLaserTemplate, 0],
        [DummyAbilityTemplate, 1]
    ]
}

export class HoverScout extends PrefitTank
{
    tank = Tanks.HoverScout
    equipment = [
        () => new ShieldGenerators.SmallShieldGenerator(),
        () => new ShieldGenerators.SmallShieldGenerator()
    ]
    triggeredEquipment : [TriggeredEquipmentTemplate, number][] = [
        [Weapons.LightMultiLaserTemplate, 0]
    ]
}

export class SupportHoverTank extends PrefitTank
{
    tank = Tanks.SupportHoverTank
    equipment = [
        () => new ShieldGenerators.SmallShieldGenerator(),
        () => new HeatExchangers.SmallHeatExchanger(),
        () => new HeatExchangers.SmallHeatExchanger()
    ]
    triggeredEquipment : [() => Equipment, number][] = [
        [Weapons.SwarmLauncherTemplate, 0],
        [() => new BarrierGenerator(), 1]
    ]
}

export class LightHoverTank extends PrefitTank
{
    tank = Tanks.LightHoverTank
    equipment = [
        () => new ShieldGenerators.SmallShieldGenerator(),
        () => new HeatExchangers.SmallHeatExchanger(),
    ]
    triggeredEquipment : [TriggeredEquipmentTemplate, number][] = [
        [Weapons.SpreadLaserTemplate, 0]
    ]
}

export const AllPrefits = [ new TestingTank(), new MediumTank(), new HeavyTank(), new LongRangeTank(), new HoverScout(), new SupportHoverTank(), new LightHoverTank() ]