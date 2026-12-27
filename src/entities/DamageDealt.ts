import { HitSide } from '~/rules/damage'

export default class DamageDealt
{
    public get dealtShieldDamage() { return this.shieldDamage > 0 }
    public get dealtHullDamage() { return this.hullDamage > 0 }
    public get dealtStructureDamage() { return this.structureDamage > 0 }

    /**
     * Whether a hit in the rear got through the shield.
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