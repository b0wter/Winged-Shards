import Phaser from 'phaser'
import { NavMesh } from 'navmesh'

export class Navigation
{
    private readonly _navMesh: NavMesh

    /**
     * @param layer Object layer whose rectangles cover the walkable area.
     * @param shrinkAmount Distance in pixels between the rectangles and the obstacles.
     */
    constructor(layer: Phaser.Tilemaps.ObjectLayer, shrinkAmount: number)
    {
        const polygons = layer.objects.map(({ x = 0, y = 0, width = 0, height = 0 }) => [
            { x: x, y: y },
            { x: x, y: y + height },
            { x: x + width, y: y + height },
            { x: x + width, y: y }
        ])
        this._navMesh = new NavMesh(polygons, shrinkAmount)
    }

    public between(a: Phaser.Math.Vector2, b: Phaser.Math.Vector2) : Phaser.Math.Vector2[]
    {
        const points = this._navMesh.findPath(a, b) ?? []
        return points.map(p => new Phaser.Math.Vector2(p.x, p.y))
    }

    public betweenFunc()
    {
        return this.between.bind(this)
    }
}