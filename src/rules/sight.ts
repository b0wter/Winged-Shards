import { Vector } from './movement'

/**
 * Whether no wall touches the line between two points.
 * A line passes both tiles at a corner, so it does not slip between two walls that only share one.
 * At its ends a tile owns its left and top border, but not the right and bottom one:
 * tanks that stand exactly at a wall can see along and away from it.
 */
export function isClear(from: Vector, to: Vector, tileSize: number, isWall: (column: number, row: number) => boolean) : boolean
{
    const [left, right] = [Math.min(from.x, to.x), Math.max(from.x, to.x)]
    const [top, bottom] = [Math.min(from.y, to.y), Math.max(from.y, to.y)]
    const firstRow = Math.floor(top / tileSize), lastRow = Math.max(firstRow, Math.ceil(bottom / tileSize) - 1)
    const firstColumn = Math.floor(left / tileSize), lastColumn = Math.max(firstColumn, Math.ceil(right / tileSize) - 1)
    const yAt = (x: number) => from.y + (to.y - from.y) * (x - from.x) / (to.x - from.x)

    for(let column = firstColumn; column <= lastColumn; column++)
    {
        // The rows that the line passes within this column.
        let first = firstRow, last = lastRow
        if(left !== right)
        {
            const y1 = yAt(Math.max(left, column * tileSize)), y2 = yAt(Math.min(right, (column + 1) * tileSize))
            first = Math.max(firstRow, Math.ceil(Math.min(y1, y2) / tileSize) - 1)
            last = Math.min(lastRow, Math.floor(Math.max(y1, y2) / tileSize))
        }
        for(let row = first; row <= last; row++)
            if(isWall(column, row))
                return false
    }
    return true
}

/**
 * Whether a point is inside a wall or on its border, on any side.
 */
export function touchesWall({ x, y }: Vector, tileSize: number, isWall: (column: number, row: number) => boolean) : boolean
{
    const tiles = (position: number) => [Math.ceil(position / tileSize) - 1, Math.floor(position / tileSize)]
    return tiles(x).some(column => tiles(y).some(row => isWall(column, row)))
}
