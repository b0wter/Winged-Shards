import { Vector } from '~/rules/movement'

export interface ILineOfSightProvider
{
    /**
     * Uses a line of sight test to check if a given point is visible from another point.
     */
    seesPoint(from: Vector, to: Vector) : boolean
    /**
     * Whether the given point is on a tile that the team sees.
     */
    isVisiblePoint(p: Vector) : boolean
}
