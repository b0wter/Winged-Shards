import Phaser from 'phaser'
import { ProjectileTemplate } from '../Projectile'
import { Damage } from '~/rules/damage'
import Vector2 = Phaser.Math.Vector2

export class LightLaserTemplate extends ProjectileTemplate
{
    spriteKey = 'projectile_01'
    velocity = 400
    damage = new Damage(0, 20, 0, 0)
    friendlyFire = true
    ignoresShields = false
    ignoresHull = false
    range = 500
    pierces = false
    pierceHitsContinuously = false
    innerRotationSpeed = 0
    size = new Vector2(23, 9)
}
export const LightLaser = new LightLaserTemplate()

export class LightLaserShotgunTemplate extends LightLaserTemplate
{
    range = 300
}
export const LightLaserShotgun = new LightLaserShotgunTemplate()

/**
 * The bolt of a tap. A charge makes it stronger and larger.
 */
export class ChargeBoltTemplate extends LightLaserTemplate
{
    spriteKey = 'projectile_02'
    velocity = 600
}
export const ChargeBolt = new ChargeBoltTemplate()

export class FusionGunTemplate extends ProjectileTemplate
{
    spriteKey = 'fusion_01'
    velocity = 200
    damage = new Damage(0, 200, 0, 50)
    friendlyFire = true
    ignoresHull = false
    ignoresShields = false
    range = 1000
    pierces = true
    pierceHitsContinuously = false
    innerRotationSpeed = 45
    size = new Vector2(44, 44)
}
export const FusionGun = new FusionGunTemplate()

export class BulletTemplate extends ProjectileTemplate
{
    spriteKey = "bullet"
    velocity = 500
    damage = new Damage(15, 0, 0, 0)
    friendlyFire = true
    ignoresShields = false
    ignoresHull = false
    range = 400
    pierces = false
    pierceHitsContinuously = false
    innerRotationSpeed = 0
    size = new Vector2(6,6)
}
export const Bullet = new BulletTemplate()

export class MediumBulletTemplate extends BulletTemplate
{
    spriteKey = "bullet_medium"
    velocity = 600
    damage = new Damage(45, 0, 0, 0)
    range = 450
    size = new Vector2(16,8)
}
export const MediumBullet = new MediumBulletTemplate()

export class HeavyShellTemplate extends MediumBulletTemplate
{
    velocity = 700
    damage = new Damage(120, 0, 0, 0)
    range = 700
}
export const HeavyShell = new HeavyShellTemplate()
