import Phaser from 'phaser'
import { Area, Away, CountedPlayer, checkExits, checkSign } from '~/rules/exits'
import { UI_TEXT_DEPTH } from '~/utilities/Constants'

/**
 * Pixels between an exit and its sign, so that the sign covers no tank in the exit.
 */
const SignDistance = 36

interface Exit
{
    readonly area: Area
    /**
     * Name of the scene behind the exit.
     */
    readonly target: string
    /**
     * Says why the exit stays closed.
     */
    readonly sign: Phaser.GameObjects.Text
    /**
     * For how long everybody has been in the exit, in milliseconds.
     */
    waited: number
}

/**
 * Knows when the team leaves a room and where to.
 */
export default class RoomExits
{
    private static readonly LayerName = "objectives"
    private static readonly ExitType = "objectives_change_room"
    private static readonly TargetTag = "target"

    private readonly exits: Exit[]
    /**
     * The team starts in the entrance, which must not lead it straight back.
     */
    private away: Away = []

    constructor(scene: Phaser.Scene, map: Phaser.Tilemaps.Tilemap)
    {
        const objects = map.getObjectLayer(RoomExits.LayerName)?.objects ?? []
        this.exits = objects.filter(o => o.type === RoomExits.ExitType).map(o => {
            const area = { x: o.x!, y: o.y!, width: o.width!, height: o.height! }
            return { area, target: o.properties.find(p => p.name === RoomExits.TargetTag).value, sign: createSign(scene, map, area), waited: 0 }
        })
    }

    /**
     * Has to be called when the team returns to the room.
     */
    public enterRoom()
    {
        this.away = []
        this.exits.forEach(exit => exit.waited = 0)
    }

    /**
     * @param counted The players who have to be in the exit.
     * @param dt Milliseconds since the last frame.
     * @returns The name of the scene that the team changes to, if it does.
     */
    public update(counted: readonly CountedPlayer[], dt: number) : string | undefined
    {
        const { away, inside, open } = checkExits(this.exits.map(e => e.area), counted, this.away)
        this.away = away
        this.exits.forEach((exit, i) => {
            const { waited, text } = checkSign(inside[i], counted.length, exit.waited, dt)
            exit.waited = waited
            exit.sign.setVisible(text !== undefined)
            if(text !== undefined)
                exit.sign.setText(text)
        })
        return open === undefined ? undefined : this.exits[open].target
    }
}

/**
 * Next to a long side of the exit, towards the middle of the room.
 */
function createSign(scene: Phaser.Scene, map: Phaser.Tilemaps.Tilemap, { x, y, width, height }: Area)
{
    const middle = { x: x + width / 2, y: y + height / 2 }
    const [toRight, toBottom] = width < height ? [Math.sign(map.widthInPixels / 2 - middle.x), 0] : [0, Math.sign(map.heightInPixels / 2 - middle.y)]
    return scene.add.text(middle.x + toRight * (width / 2 + SignDistance), middle.y + toBottom * (height / 2 + SignDistance), "",
        { fontSize: 28, fontStyle: 'bold', align: 'center', backgroundColor: '#000000', padding: { x: 8, y: 4 } })
        .setOrigin((1 - toRight) / 2, (1 - toBottom) / 2).setDepth(UI_TEXT_DEPTH).setVisible(false)
}
