import Phaser from 'phaser'
import PhysicalEntity from '~/entities/PhysicalEntity'
import { HitSide, condition } from '~/rules/damage'
import { ConditionColors } from '~/utilities/Constants'

const Thickness = 3
/** Between the ends of two strokes, so that one can tell them apart. */
const Gap = 4

/**
 * For testing: marks the edges of the hit area of every tank in the colour of their side. A broken side has no stroke.
 * Nothing in this file may run when it is loaded, otherwise it becomes part of the published game.
 */
export function showHullStrokes(game: Phaser.Game)
{
    // The scenes do not exist earlier.
    game.events.once(Phaser.Core.Events.READY, () => game.scene.scenes.forEach(scene =>
        scene.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, (added: Phaser.GameObjects.GameObject) => {
            if(added instanceof PhysicalEntity)
                addStrokes(added)
        })
    ))
}

function addStrokes(tank: PhysicalEntity)
{
    const { length, width } = tank.hitArea
    addStroke(tank, 'front', length / 2, 0, Thickness, width - Gap)
    addStroke(tank, 'rear', -length / 2, 0, Thickness, width - Gap)
    addStroke(tank, 'left', 0, -width / 2, length - Gap, Thickness)
    addStroke(tank, 'right', 0, width / 2, length - Gap, Thickness)
}

function addStroke(tank: PhysicalEntity, side: HitSide, x: number, y: number, width: number, height: number)
{
    const points = tank.hull[side], stroke = tank.scene.add.rectangle(x, y, width, height)
    stroke.name = `${side} stroke`
    tank.add(stroke)
    const show = () => {
        const current = condition(points.current, points.max)
        stroke.setFillStyle(Phaser.Display.Color.HexStringToColor(ConditionColors[current]).color).setVisible(current !== 'broken')
    }
    points.addChangeListener(show)
    show()
}
