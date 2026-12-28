import Phaser from 'phaser';
import { Homing, ProjectileTemplate } from '../Projectile';
import { Damage } from '~/rules/damage';
import { Stage } from '~/rules/flight';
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
    public stages: readonly Stage[] = [ { from: 0.35, turnRate: 80 } ]
    public homing?: Homing = { acquisitionRange: 1000 }
    public explosion: ProjectileTemplate['explosion'] = 'explosionRegular'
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

export class SwarmMissileTemplate extends SmallMissileTemplate
{
    modelName = "Swarm 12"
    size = new Vector2(14, 7)
    // The picture is 24 x 12.
    pictureScale = 14 / 24
    velocity = 200
    stages = [ { from: 0.25, engine: { acceleration: 800, topSpeed: 450 }, turnRate: 140 } ]
    // Less than its range, so that it reaches what it chooses.
    homing = { acquisitionRange: 750, spread: true }
    explosion = 'explosionSmall' as const
    damage = new Damage(0, 0, 10, 0)
    range = 800
}
export const SwarmMissile = new SwarmMissileTemplate()

export class RocketTemplate extends SmallMissileTemplate
{
    modelName = "Rocket"
    velocity = 150
    stages = [ { from: 0.4, engine: { acceleration: 900, topSpeed: 700 } } ]
    homing = undefined
    flashes = true
    damage = new Damage(0, 0, 125, 0)
}
export const Rocket = new RocketTemplate()
