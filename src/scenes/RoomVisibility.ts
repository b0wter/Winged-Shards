import Phaser from 'phaser'
import { Mrpas } from 'mrpas'
import { Enemy } from '~/entities/Enemy'
import { PlayerEntity } from '~/entities/Player'
import { Projectile } from '~/entities/Projectile'
import { IPlayerProvider } from '~/providers/EntityProvider'
import { ILineOfSightProvider } from '~/providers/LineOfSightProdiver'
import { Vector } from '~/rules/movement'
import { isClear, touchesWall } from '~/rules/sight'
import { HeightLayer } from '~/utilities/HeightLayer'

/**
 * What a single player sees.
 */
interface View
{
    computedAt: number
    readonly tiles: Uint8Array
}

/**
 * Knows what can be seen in a room and shows it: the team sees what each player would see alone, added together.
 * Tiles are addressed by their index, row by row.
 */
export default class RoomVisibility implements ILineOfSightProvider
{
    /**
     * Milliseconds between two calculations of the same view.
     */
    private static readonly RefreshInterval = 333
    private static readonly DarkAlpha = 0.33

    private readonly columns: number
    private readonly rows: number
    private readonly tileSize: number
    /**
     * Undefined where there is no floor. Such a place is never visible.
     */
    private readonly floor: (Phaser.Tilemaps.Tile | undefined)[] = []
    private readonly walls: boolean[] = []
    private readonly heights: number[] = []

    private readonly fovByHeight = new Map<number, Mrpas>()
    private readonly views = new Map<PlayerEntity, View>()
    private readonly lit: boolean[] = []

    constructor(private readonly players: IPlayerProvider, terrain: Phaser.Tilemaps.TilemapLayer, wallLayer: Phaser.Tilemaps.TilemapLayer, heightLayer: HeightLayer)
    {
        const { width, height, tileWidth } = terrain.tilemap
        this.columns = width
        this.rows = height
        this.tileSize = tileWidth
        for(let row = 0; row < height; row++) {
            for(let column = 0; column < width; column++) {
                const tile = terrain.getTileAt(column, row) ?? undefined
                tile?.setAlpha(RoomVisibility.DarkAlpha)
                this.floor.push(tile)
                this.walls.push(wallLayer.getTileAt(column, row) !== null)
                this.heights.push(heightLayer.getHeight(column, row))
                this.lit.push(false)
            }
        }
    }

    public seesPoint(from: Vector, to: Vector)
    {
        return isClear(from, to, this.tileSize, this.isWall)
    }

    public touchesWall(p: Vector)
    {
        return touchesWall(p, this.tileSize, this.isWall)
    }

    public isVisiblePoint(p: Vector)
    {
        return this.lit[this.tileAt(p)] ?? false
    }

    public update(t: number, enemies: Enemy[], projectiles: Phaser.GameObjects.GameObject[])
    {
        projectiles.forEach(p => (p as Projectile).visible = this.isProjectileVisible(p.body as Phaser.Physics.Arcade.Body))
        this.updateTiles(t)
        enemies.forEach(e => e.setVisible(this.isVisiblePoint(e) || this.isSeenByPlayer(e)))
    }

    private readonly isWall = (column: number, row: number) => this.walls[this.tileIndex(column, row)] ?? false

    /**
     * -1 outside of the room.
     */
    private tileIndex(column: number, row: number) : number
    {
        return column >= 0 && column < this.columns && row >= 0 && row < this.rows ? row * this.columns + column : -1
    }

    private tileAt({ x, y }: Vector) : number
    {
        return this.tileIndex(Math.floor(x / this.tileSize), Math.floor(y / this.tileSize))
    }

    private heightAt(p: Vector) : number
    {
        return this.heights[this.tileAt(p)] ?? 0
    }

    private isSeenByPlayer(p: Vector) : boolean
    {
        return this.players.all().some(player => this.seesPoint(player, p))
    }

    private isProjectileVisible({ x, y }: Phaser.Physics.Arcade.Body) : boolean
    {
        const position = { x, y }, height = this.heightAt(position)
        return this.players.all().some(p => this.heightAt(p) > height) || this.isSeenByPlayer(position)
    }

    /**
     * Calculates at most one view per call, because that takes long.
     */
    private updateTiles(t: number)
    {
        const players = this.players.all()
        let hasChanged = false
        for(const player of this.views.keys())
            if(!players.includes(player))
                hasChanged = this.views.delete(player)

        const computedAt = (player: PlayerEntity) => this.views.get(player)?.computedAt ?? -Infinity
        const oldest = players.reduce<PlayerEntity | undefined>((a, b) => a && computedAt(a) <= computedAt(b) ? a : b, undefined)
        if(oldest !== undefined && t - computedAt(oldest) >= RoomVisibility.RefreshInterval) {
            this.views.set(oldest, { computedAt: t, tiles: this.computeView(oldest) })
            hasChanged = true
        }
        if(hasChanged)
            this.showTiles()
    }

    private computeView(player: PlayerEntity) : Uint8Array
    {
        const tiles = new Uint8Array(this.floor.length)
        this.fovAt(this.heightAt(player)).compute(Math.floor(player.x / this.tileSize), Math.floor(player.y / this.tileSize), Infinity, (column, row) => {
            tiles[this.tileIndex(column, row)] = 1
        })
        return tiles
    }

    /**
     * Players see over everything lower than themselves, and nothing higher lets them through.
     */
    private fovAt(height: number) : Mrpas
    {
        let fov = this.fovByHeight.get(height)
        if(fov === undefined) {
            fov = new Mrpas(this.columns, this.rows, this.heights.map((h, tile) => h < height || h === height && !this.walls[tile]))
            this.fovByHeight.set(height, fov)
        }
        return fov
    }

    private showTiles()
    {
        const views = [...this.views.values()]
        this.floor.forEach((tile, i) => {
            const isLit = tile !== undefined && views.some(v => v.tiles[i] === 1)
            if(isLit === this.lit[i])
                return
            this.lit[i] = isLit
            tile!.setAlpha(isLit ? 1 : RoomVisibility.DarkAlpha)
        })
    }
}
