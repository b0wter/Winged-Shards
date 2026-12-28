import Phaser from 'phaser'
import { Manufacturers } from '~/utilities/Manufacturers'
import { HardPoint, HardPointSize, HardPointType, HardPointPosition } from '../Hardpoint'
import { TankTemplate } from '../Tank'
import Point = Phaser.Math.Vector2
import { TripleLaser } from './Weapons'

export class HeavyTankTemplate extends TankTemplate
{
    modelName = "Claymore"
    manufacturer = Manufacturers.Roskosmos
    spriteKey = "green_tank"
    turretSpriteKey = "green_tank_turret"
    hull = { front: 140, left: 85, right: 85, rear: 30 }
    structure = 70
    hitArea = { length: 38, width: 34 }
    heatDissipation = 7
    maxHeat = 135
    maxSpeed = 60
    acceleration = 40
    braking = 100
    angularSpeed = 60
    turretAngularSpeed = 90
    hardpoints = [
        HardPoint.empty(HardPointSize.Large, HardPointType.WithoutExtras, HardPointPosition.Turret, 10, 0, 0),
        HardPoint.empty(HardPointSize.Medium, HardPointType.WithoutExtras, HardPointPosition.Hull, 5, -13, 0),
        HardPoint.empty(HardPointSize.Medium, HardPointType.WithoutExtras, HardPointPosition.Hull, 5,  13, 0)
    ]
    turretOffset = new Point(0, 0)
    description = "Breaker"
}
export const HeavyTank = new HeavyTankTemplate()

export class MediumTankTemplate extends TankTemplate
{
    modelName = "Broadsword"
    manufacturer = Manufacturers.Roskosmos
    spriteKey = "red_tank"
    turretSpriteKey = "red_tank_turret"
    hull = { front: 100, left: 75, right: 75, rear: 20 }
    structure = 50
    hitArea = { length: 38, width: 34 }
    heatDissipation = 5
    maxHeat = 100
    maxSpeed = 65
    acceleration = 65
    braking = 130
    angularSpeed = 90
    turretAngularSpeed = 120
    hardpoints = [
        HardPoint.empty(HardPointSize.Large, HardPointType.WithoutExtras, HardPointPosition.Turret, 10, 0, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 5, -13, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 5,  13, 0)
    ]
    turretOffset = new Point(0, 0)
    description = "Versatile"
}
export const MediumTank = new MediumTankTemplate()

export class LongRangeTankTemplate extends TankTemplate
{
    modelName = "Lance"
    manufacturer = Manufacturers.Roskosmos
    spriteKey = "yellow_tank"
    turretSpriteKey = "yellow_tank_turret"
    hull = { front: 80, left: 45, right: 45, rear: 15 }
    structure = 45
    hitArea = { length: 38, width: 34 }
    heatDissipation = 5
    maxHeat = 100
    maxSpeed = 55
    acceleration = 50
    braking = 100
    angularSpeed = 60
    turretAngularSpeed = 60
    hardpoints = [
        HardPoint.empty(HardPointSize.Large, HardPointType.WithoutExtras, HardPointPosition.Turret, 10, 0, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 5, -13, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 5,  13, 0)
    ]
    turretOffset = new Point(0, 0)
    description = "Long range"
}
export const LongRangeTank = new LongRangeTankTemplate()

export class TestingTankTemplate extends MediumTankTemplate
{
    modelName = "TEST TEST"
    hull = { front: 1000, left: 1000, right: 1000, rear: 500 }
    heatDissipation = 1000
    maxSpeed = 300
    acceleration = 600
    braking = 600
    angularSpeed = 240
    turretAngularSpeed = 360
    hardpoints = [
        HardPoint.empty(HardPointSize.Large, HardPointType.WithoutExtras, HardPointPosition.Turret, 10, 0, 0),
        HardPoint.empty(HardPointSize.Large, HardPointType.WithoutExtras, HardPointPosition.Hull, 0, 0, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 0, 0, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 0, 0, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 0, 0, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 0, 0, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 0, 0, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 0, 0, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 0, 0, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 0, 0, 0)
    ]
}
export const TestingTank = new TestingTankTemplate()

export class HoverScoutTemplate extends TankTemplate
{
    modelName = "Wasp"
    manufacturer = Manufacturers.RobotOrbit
    spriteKey = "hover_tank_01"
    hull = { front: 50, left: 45, right: 45, rear: 10 }
    structure = 35
    hitArea = { length: 26, width: 24 }
    heatDissipation = 8
    maxHeat = 50
    maxSpeed = 90
    acceleration = 180
    braking = 90
    angularSpeed = 150
    turretSpriteKey = "hover_tank_turret_single_barrel"
    turretAngularSpeed = 240
    turretOffset = new Point(0, 0)
    hardpoints = [
        HardPoint.empty(HardPointSize.Medium, HardPointType.WithoutExtras, HardPointPosition.Turret, 0, 0, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 0, 20, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 0, -20, 0)
    ]
    description = "Fast, Hovering"
}
export const HoverScout = new HoverScoutTemplate()

export class SupportHoverTankTemplate extends TankTemplate
{
    modelName = "Bumblebee"
    manufacturer = Manufacturers.RobotOrbit
    spriteKey = "hover_tank_02"
    hull = { front: 65, left: 50, right: 50, rear: 15 }
    structure = 50
    hitArea = { length: 34, width: 30 }
    heatDissipation = 8
    maxHeat = 120
    maxSpeed = 70
    acceleration = 80
    braking = 70
    angularSpeed = 120
    turretSpriteKey = "hover_tank_turret_single_barrel"
    turretAngularSpeed = 150
    turretOffset = new Point(0, 0)
    hardpoints = [
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Turret, -3, 0, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, -9,  15, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, -9, -15, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull,  2,  15, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull,  2, -15, 0)
    ]
    description = "Support, Hovering"
}
export const SupportHoverTank = new SupportHoverTankTemplate()

export class LightHoverTankTemplate extends TankTemplate
{
    modelName = "Hornet"
    manufacturer = Manufacturers.RobotOrbit
    spriteKey = "hover_tank_03"
    hull = { front: 100, left: 80, right: 80, rear: 35 }
    structure = 35
    hitArea = { length: 24, width: 28 }
    heatDissipation = 6
    maxHeat = 100
    maxSpeed = 80
    acceleration = 120
    braking = 80
    angularSpeed = 120
    turretSpriteKey = "hover_tank_turret_single_barrel"
    turretOffset = new Point(0, 0)
    turretAngularSpeed = 180
    hardpoints = [
        HardPoint.empty(HardPointSize.Medium, HardPointType.WithoutExtras, HardPointPosition.Turret, 20, 0, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 10,  12, 0),
        HardPoint.empty(HardPointSize.Small, HardPointType.WithoutExtras, HardPointPosition.Hull, 10, -12, 0),
    ]
    description = "Light, Hovering"
}
export const LightHoverTank = new LightHoverTankTemplate()

export const AllTemplates : TankTemplate[] = [ TestingTank, MediumTank, HeavyTank, LongRangeTank, LightHoverTank, SupportHoverTank, HoverScout ]