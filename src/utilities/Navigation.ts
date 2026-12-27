import Phaser from 'phaser'
import { NavMesh } from 'navmesh'
import { Area } from '~/rules/exits'
import { Vector } from '~/rules/movement'

export class Navigation
{
    private readonly _navMesh: NavMesh
    private readonly areas: Area[]

    /**
     * @param layer Object layer whose rectangles cover the walkable area.
     * @param tolerance Points up to this many pixels outside of the rectangles still have a route.
     */
    constructor(layer: Phaser.Tilemaps.ObjectLayer, private readonly tolerance: number)
    {
        this.areas = layer.objects.map(({ x = 0, y = 0, width = 0, height = 0 }) => ({ x, y, width, height }))
        const polygons = this.areas.map(({ x, y, width, height }) => [
            { x: x, y: y },
            { x: x, y: y + height },
            { x: x + width, y: y + height },
            { x: x + width, y: y }
        ])
        this._navMesh = new NavMesh(polygons, tolerance)
    }

    /**
     * Whether something that moves like this still finds a route afterwards, or at least gets closer to where it does.
     */
    public allowsStep(from: Vector, to: Vector) : boolean
    {
        const distance = this.distanceTo(to)
        return distance <= this.tolerance || distance < this.distanceTo(from)
    }

    /**
     * From a point to the walkable area.
     */
    private distanceTo(p: Vector) : number
    {
        let nearest = Infinity
        for(const { x, y, width, height } of this.areas)
            nearest = Math.min(nearest, Math.hypot(Math.max(x - p.x, 0, p.x - x - width), Math.max(y - p.y, 0, p.y - y - height)))
        return nearest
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