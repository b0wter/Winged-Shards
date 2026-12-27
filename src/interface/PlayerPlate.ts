//
// Represents a combination of shield/hull/structure/heat bar
// and additional status text.
//

import HorizontalStatusBar from './HorizontalStatusBar';
import VerticalStatusBar from './VerticalStatusBar';
import ClampedNumber from '~/utilities/ClampedNumber';
import ShieldBar from './ShieldBar';
import StructureBar from './StructureBar';
import HullBar from './HullBar';
import HeatBar from './HeatBar';
import StatusBar from './StatusBar';
import { PlayerState } from '~/entities/Player';
import { TriggeredEquipment, EquipmentCooldownChangedCallback } from '~/entities/TriggeredEquipment';
import CooldownBar from './CooldownBar';
import MiniCooldownBar from './MiniCooldownBar';
import { TriggeredEquipmentPlate } from './TriggeredEquipmentPlate';
import AbilityEquipmentPlate from './AbilityEquipmentPlate'
import { SmallShieldGenerator } from '~/entities/templates/ShieldGenerators';
import { Shotgun } from '~/entities/templates/Weapons';
import AbilitiesPlate from './AbilitiesPlate';
import { AbilityEquipment } from '~/entities/AbilityEquipment';
import { Weapon } from '~/entities/Weapon';

export default class PlayerPlate
{
    public static readonly HorizontalMargin = 3
    public static readonly VerticalMargin = 3

    private shieldBar: HorizontalStatusBar
    private hullBar: HorizontalStatusBar
    private structureBar: HorizontalStatusBar
    private heatBar: VerticalStatusBar
    private equipmentBars: CooldownBar[] = []

    constructor(scene: Phaser.Scene, x: number, y: number, { shield, hull, structure, heat, indexedEquipment }: PlayerState)
    {
        this.shieldBar      = new ShieldBar     (scene, x, y, 300, shield.min, shield.max, shield.current)
        this.hullBar        = new HullBar       (scene, x, this.shieldBar.y + PlayerPlate.VerticalMargin + this.shieldBar.height, this.shieldBar.width, hull.min, hull.max, hull.current)
        this.structureBar   = new StructureBar  (scene, x, this.hullBar.y + PlayerPlate.VerticalMargin + this.hullBar.height, this.shieldBar.width, structure.min, structure.max, structure.current)
        this.heatBar        = new HeatBar       (scene, this.shieldBar.x + PlayerPlate.HorizontalMargin + this.shieldBar.width, y, this.shieldBar.height + this.hullBar.height + this.structureBar.height + 2 * PlayerPlate.VerticalMargin, heat.min, heat.max, heat.current)

        this.showChanges(shield, this.shieldBar)
        this.showChanges(hull, this.hullBar)
        this.showChanges(structure, this.structureBar)
        this.showChanges(heat, this.heatBar)

        this.addEquipmentStatusBars(scene, indexedEquipment, this.heatBar.x + this.heatBar.width + PlayerPlate.HorizontalMargin, y, this.heatBar.height)

        const bars = [ this.shieldBar, this.hullBar, this.structureBar, this.heatBar ]
        bars.forEach(x => scene.add.existing(x))
    }

    private addEquipmentStatusBars(scene: Phaser.Scene, equipment: [number, TriggeredEquipment[]][], xOffset: number, yOffset: number, height: number) 
    {
        const abilities : [number, AbilityEquipment[]][] = equipment.filter(([index, items]) => items.length > 0 && items.every(i => i.kind === AbilityEquipment.class))
                                                                    .map(([index, items]) => [index, items.map(i => (<unknown>i as AbilityEquipment))])

        const weapons : [number, Weapon[]][] = equipment.filter(([index, items]) => items.every(i => i.kind === Weapon.class))
                                                        .map(([index, items]) => [index, items.map(i => <Weapon>i)])

        if(abilities.length + weapons.length !== equipment.length)
            console.warn("There were mixed combinations of weapons and abilities. This is currently not supported.")

        const aPlate = this.addAbilityStatusBars(scene, abilities, xOffset, yOffset)
        const wPlate = this.addWeaponStatusBars(scene, weapons, xOffset + 5 + aPlate.width, yOffset)
    }

    private addAbilityStatusBars(scene: Phaser.Scene, equipment: [number, AbilityEquipment[]][], xOffset: number, yOffset: number)
    {
        equipment.forEach(e => ([_, items]) => {
            if(items.length != 1)
                console.warn("An attempt was made to create an ability plate for multiple abilities at once.")
        })
        const mappedEquipment : [number, AbilityEquipment][] = equipment.map(([number, items]) => [number, items[0]])
        const abilities = new AbilitiesPlate(scene, mappedEquipment, xOffset, yOffset)
        return abilities
    }

    private addWeaponStatusBars(scene: Phaser.Scene, weapons: [number, Weapon[]][], xOffset: number, yOffset: number)
    {
        const plates: TriggeredEquipmentPlate[] = []
        weapons.forEach(([index, equipment]) => {
            const barHeight = plates.reduce((acc, plate) => acc + plate.height + 5, 0)
            if(equipment.length !== 0) {
                plates.push(new TriggeredEquipmentPlate(scene, xOffset, yOffset + barHeight, index, equipment))
            }
        })
        return plates
    }

    private addEquipmentStatusBar(scene: Phaser.Scene, e: TriggeredEquipment, x: number, y: number, width: number, height: number, index: number)
    {
        const bar = new MiniCooldownBar(scene, x, y, e) //, index, 0)//height)
        return bar
    }

    private showChanges(value: ClampedNumber, bar: StatusBar)
    {
        value.addChangeListener(v => {
            bar.current = v.current
            bar.draw()
        })
    }
}
