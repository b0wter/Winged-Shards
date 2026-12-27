// Run with: node tests/sight.check.js
const assert = require('assert')
const fs = require('fs')
const path = require('path')
require('./load')

const { isClear, touchesWall } = require('../src/rules/sight.ts')
const touches = require('../node_modules/phaser/src/geom/intersects/LineToRectangle')

/** Whether a line is clear in a room of 32 px tiles, drawn with # for walls. It has to be the same in both directions. */
function clear(room, x1, y1, x2, y2) {
    const isWall = (column, row) => room[row]?.[column] === '#'
    const [there, back] = [isClear({ x: x1, y: y1 }, { x: x2, y: y2 }, 32, isWall), isClear({ x: x2, y: y2 }, { x: x1, y: y1 }, 32, isWall)]
    assert.strictEqual(there, back, `${x1},${y1} to ${x2},${y2}: both directions`)
    return there
}

const block = ['.....', '.....', '..#..', '.....', '.....']
for(const [line, expected, what] of [
    [[10, 80, 150, 80], false, 'through a wall'],
    [[80, 10, 80, 150], false, 'through a wall from above'],
    [[10, 50, 150, 50], true, 'past a wall'],
    [[80, 80, 80, 10], false, 'from inside a wall'],
    [[70, 70, 72, 72], false, 'within a wall'],
    [[10, 80, 63.9, 80], true, 'ends in front of a wall'],
    // A tank next to a wall touches its border.
    [[10, 80, 64, 80], true, 'ends at the left border'],
    [[80, 10, 80, 64], true, 'ends at the top border'],
    [[96, 80, 150, 80], true, 'ends at the right border'],
    [[80, 96, 80, 150], true, 'ends at the bottom border'],
    [[10, 64, 150, 64], false, 'along the top border'],
    [[64, 10, 64, 150], false, 'along the left border'],
    [[10, 96, 150, 96], true, 'along the bottom border'],
    [[96, 10, 96, 150], true, 'along the right border'],
    [[32, 96, 96, 32], false, 'over the top left corner'],
    [[33, 32, 129, 128], false, 'just beside the diagonal'],
    [[64, 32, 128, 96], false, 'over the top right corner'],
    [[-50, -50, -10, 200], true, 'outside of the room']
])
    assert.strictEqual(clear(block, ...line), expected, what)
assert.strictEqual(clear(['#.', '.#'], 40, 24, 24, 40), false, 'between two walls that share a corner')
assert.strictEqual(clear(['#.', '.#'], 40, 20, 60, 24), true)
// Exactly over one corner of a wall, once on each side of the line.
assert.strictEqual(clear(['..', '#.'], 16, 16, 48, 48), false)
assert.strictEqual(clear(['.#', '..'], 16, 16, 48, 48), false)

// A wall includes its border, the same on all four sides.
const touchesBlock = (x, y) => touchesWall({ x, y }, 32, (column, row) => block[row]?.[column] === '#')
for(const [x, y] of [[80, 80], [64, 80], [96, 80], [80, 64], [80, 96], [64, 64], [96, 96], [96, 64]])
    assert(touchesBlock(x, y), `${x},${y} touches the wall`)
for(const [x, y] of [[63.99, 80], [96.01, 80], [80, 63.99], [80, 96.01], [48, 80], [-10, -10], [1000, 80]])
    assert(!touchesBlock(x, y), `${x},${y} does not touch the wall`)

// Random lines in the rooms of the campaign: clear if they touch none of the walls.
let seed = 1
const random = max => { seed = seed * 48271 % 2147483647; return seed / 2147483647 * max }
const maps = path.join(__dirname, '../public/maps')
const files = fs.readdirSync(maps).filter(f => /^campaign_.*\.json$/.test(f))
assert(files.length > 6)
for(const file of files) {
    const { layers, width, height } = JSON.parse(fs.readFileSync(path.join(maps, file), 'utf8'))
    const { data } = layers.find(l => l.name === 'collision')
    const room = Array.from({ length: height }, (_, row) => data.slice(row * width, (row + 1) * width).map(tile => tile === 0 ? '.' : '#'))
    const walls = data.flatMap((tile, i) => tile === 0 ? [] : [{ x: i % width * 32, y: Math.floor(i / width) * 32 }]).map(({ x, y }) => ({ x, y, right: x + 32, bottom: y + 32 }))
    for(let i = 0; i < 500; i++) {
        const [x1, y1, x2, y2] = [width, height, width, height].map(size => random(size * 32))
        assert.strictEqual(clear(room, x1, y1, x2, y2), !walls.some(w => touches({ x1, y1, x2, y2 }, w)), `${file}: ${x1},${y1} to ${x2},${y2}`)
    }
}

console.log('sight checks passed')
