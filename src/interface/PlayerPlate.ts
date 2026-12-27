//
// Represents a combination of the drawing of the tank with its points,
// structure/heat bar and additional status text.
//

import HorizontalStatusBar from './HorizontalStatusBar';
import VerticalStatusBar from './VerticalStatusBar';
import ClampedNumber from '~/utilities/ClampedNumber';
import StructureBar from './StructureBar';
import TankPlate from './TankPlate';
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
import BarrierPlate from './BarrierPlate';
import { AbilityEquipment } from '~/entities/AbilityEquipment';
import { Weapon } from '~/entities/Weapon';
import { UI_TEXT_DEPTH } from '~/utilities/Constants';

export default class PlayerPlate
{
    public static readonly HorizontalMargin = 3

    private readonly tankPlate: TankPlate
    private structureBar: HorizontalStatusBar
    private heatBar: VerticalStatusBar
    private equipmentBars: CooldownBar[] = []
    private readonly barrierPlate?: BarrierPlate
    /**
     * Everything that is dimmed when the tank is destroyed.
     */
    private readonly parts: Phaser.GameObjects.GameObject[]
    private readonly notice: Phaser.GameObjects.Text

    private static readonly Height = 78
    private static readonly DestroyedAlpha = 0.3
    private static readonly StripWidth = 6
    private static readonly StripMargin = 2

    constructor(scene: Phaser.Scene, private readonly x: number, private readonly y: number, state: PlayerState, color: number)
    {
        const { structure, heat, indexedEquipment, barrier } = state
        const existing = scene.children.length
        this.tankPlate      = new TankPlate     (scene, x, y - 6, state)
        this.structureBar   = new StructureBar  (scene, x + 98, y + 65, 200, structure.min, structure.max, structure.current, 16, 2)
        this.heatBar        = new HeatBar       (scene, x + 303, y, PlayerPlate.Height, heat.min, heat.max, heat.current)

        this.showChanges(structure, this.structureBar)
        this.showChanges(heat, this.heatBar)

        const equipmentX = this.heatBar.x + this.heatBar.width + PlayerPlate.HorizontalMargin
        if(barrier)
            this.barrierPlate = new BarrierPlate(scene, equipmentX, y, state, barrier.generator, color)
        this.addEquipmentStatusBars(scene, indexedEquipment, equipmentX + (this.barrierPlate?.width ?? 0), y, PlayerPlate.Height)

        const bars = [ this.structureBar, this.heatBar ]
        bars.forEach(x => scene.add.existing(x))
        this.parts = scene.children.list.slice(existing)

        // Leaves the drawing and the numbers free, which still show how a tank was destroyed.
        this.notice = scene.add.text(this.structureBar.x, this.structureBar.y, "", { fontSize: 14, fontStyle: 'bold', backgroundColor: '#000000', fixedHeight: this.structureBar.height, padding: { x: 8 } })
            .setDepth(UI_TEXT_DEPTH + 1).setVisible(false)
    }

    /**
     * Marks the bars with the colour of their player.
     */
    public addStrip(scene: Phaser.Scene, color: number)
    {
        scene.add.rectangle(this.x - PlayerPlate.StripMargin - PlayerPlate.StripWidth, this.y, PlayerPlate.StripWidth, PlayerPlate.Height, color).setOrigin(0, 0)
    }

    /**
     * Has to be called once per frame.
     */
    public update()
    {
        this.barrierPlate?.update()
    }

    /**
     * Has to be called once per frame, after the rooms have run.
     */
    public turnTank()
    {
        this.tankPlate.turn()
    }

    /**
     * Shows over the bar of the structure why the player cannot act.
     */
    public showCondition(isDestroyed: boolean, hasDevice: boolean)
    {
        const text = isDestroyed ? "TANK DESTROYED" : hasDevice ? "" : "NO GAMEPAD, PRESS A BUTTON"
        if(text === this.notice.text)
            return
        this.notice.setText(text).setVisible(text !== "")
        this.parts.forEach(p => (p as Phaser.GameObjects.Graphics).setAlpha(isDestroyed ? PlayerPlate.DestroyedAlpha : 1))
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
