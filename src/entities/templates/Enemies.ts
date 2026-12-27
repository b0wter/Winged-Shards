import { TriggeredEquipmentTemplate, TriggeredEquipment } from '../TriggeredEquipment'
import GameplayScene from '~/scenes/GameplayScene'
import { AddEntityFunc, AddProjectileFunc } from '~/scenes/ColliderCollection'
import { Enemy } from '../Enemy'
import ClampedNumber from '~/utilities/ClampedNumber'
import { Teams } from '../Teams'
import { TripleLaserTemplate, TripleLaser, LightLaser, LightLaserTemplate } from './Weapons'
import InitialPosition from '~/utilities/InitialPosition'
import { ScenePlayerProvider, IPlayerProvider, IProviderCollection } from '~/providers/EntityProvider'
import { ILineOfSightProvider } from '~/providers/LineOfSightProdiver'
import { HitArea } from '~/rules/shots'
import { Sides, eachSide } from '~/rules/damage'

export abstract class EnemyTemplate
{
    public readonly abstract name: string
    public readonly abstract spriteKey 
    public readonly abstract shield
    public readonly abstract hull: Sides<number>
    public readonly abstract structure
    /**
     * What shots have to touch. Smaller than the picture, so that hardly any shot hits without touching it.
     */
    public readonly abstract hitArea: HitArea
    public readonly abstract maxVelocity
    public readonly abstract angularSpeed
    /**
     * The enemy backs off when a player gets closer than this. 0 for never.
     */
    public readonly abstract minimalDistance
    /**
     * In seconds. The enemy aims ahead of a target that keeps moving as it remembers it (F-06). Without it, it aims at where the target is.
     */
    public readonly memoryTime?: number
    public readonly abstract maxHeat
    public readonly abstract heatDissipation
    public readonly abstract equipment : TriggeredEquipmentTemplate[]

    public instatiate(scene: GameplayScene, position: InitialPosition, colliderFunc: AddEntityFunc, bulletsColliderFunc: AddProjectileFunc, providerCollection: IProviderCollection)
    {
        const equipment = this.equipment.map(e => e())
        return new Enemy(scene, 
                         position, 
                         this.spriteKey, 
                         new ClampedNumber(this.shield), 
                         eachSide(side => new ClampedNumber(this.hull[side])), 
                         new ClampedNumber(this.structure), 
                         new ClampedNumber(this.maxHeat, 0, 0), 
                         this.hitArea, 
                         this.heatDissipation, 
                         this.maxVelocity, 
                         this.angularSpeed, 
                         this.minimalDistance, 
                         this.memoryTime, 
                         colliderFunc, 
                         bulletsColliderFunc, 
                         equipment, 
                         providerCollection
                        )
    }
}

export class LightFighter extends EnemyTemplate {
    name = "light_fighter"
    spriteKey = "spaceship_02"
    shield = 40
    hull = { front: 20, left: 15, right: 15, rear: 10 }
    structure = 10
    hitArea = { length: 22, width: 36 }
    maxVelocity = 175
    angularSpeed = 120
    minimalDistance = 300
    memoryTime = 1
    maxHeat = 100
    heatDissipation = 10
    equipment = [ LightLaserTemplate ]
}

/**
 * Sturdy, but slow to turn: a target that is worth flanking.
 */
export class Bulwark extends EnemyTemplate {
    name = "bulwark"
    spriteKey = "spaceship_01"
    shield = 0
    hull = { front: 450, left: 300, right: 300, rear: 160 }
    structure = 100
    hitArea = { length: 30, width: 30 }
    maxVelocity = 60
    angularSpeed = 30
    minimalDistance = 0
    maxHeat = 100
    heatDissipation = 10
    equipment = [ LightLaserTemplate ]
}

export const EnemyTemplates : { [id: string] : EnemyTemplate; } = { 
    "light_fighter": new LightFighter (),
    "bulwark": new Bulwark()
}