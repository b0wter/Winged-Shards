import { HitSide } from '~/rules/damage'

export default class DamageDealt
{
    public get dealtShieldDamage() { return this.shieldDamage > 0 }
    public get dealtHullDamage() { return this.hullDamage > 0 }
    public get dealtStructureDamage() { return this.structureDamage > 0 }

    /**
     * Whether the weak rear armour made a difference.
     */
    public get hurtRear() { return this.side === 'rear' && (this.dealtHullDamage || this.dealtStructureDamage) }

    constructor(public readonly shieldDamage,
                public readonly hullDamage,
                public readonly structureDamage,
                public readonly side: HitSide)
    {
        //
    }
}