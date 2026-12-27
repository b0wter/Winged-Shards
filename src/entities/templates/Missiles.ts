import Phaser from 'phaser';
import { Homing, ProjectileTemplate } from '../Projectile';
import { Damage } from '~/rules/damage';
import { Manufacturers } from '~/utilities/Manufacturers';
import Vector2 = Phaser.Math.Vector2

export class SmallMissileTemplate extends ProjectileTemplate
{
    public friendlyFire = true
    public pierceHitsContinuously = false
    public pierces = false
    public manufacturer = Manufacturers.BattlePrep
    public modelName = "SML-1"
    public ignoresHull = false
    public ignoresShields = false
    public innerRotationSpeed = 0
    public size = new Vector2(24, 12)
    public velocity = 450
    public stages = [ { from: 0.35, turnRate: 80 } ]
    public homing?: Homing = { acquisitionRange: 1000 }
    public explodes = true
    public spriteKey = "small-missile"
    public damage = new Damage(5, 0, 20, 5)
    public range = 1200
}
export const SmallMissile = new SmallMissileTemplate()

export class SmallDummyMissileTemplate extends SmallMissileTemplate
{
    homing = undefined
}
export const SmallDummyMissile = new SmallDummyMissileTemplate()