// Run with: node tests/damage.check.js
const assert = require('assert')
const fs = require('fs')
const Module = require('module')
const path = require('path')
const ts = require('typescript')

const src = path.join(__dirname, '..', 'src')
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019, esModuleInterop: true }
}).outputText, file)

// Phaser needs a browser, the damage rules do not.
const load = Module._load
Module._load = (request, ...rest) => {
    if(request === 'phaser') return { GameObjects: { Container: class {} } }
    return load(request.startsWith('~/') ? path.join(src, request.slice(2)) : request, ...rest)
}

const { Damage } = require('../src/entities/DamageType.ts')
const ClampedNumber = require('../src/utilities/ClampedNumber.ts').default
const PhysicalEntity = require('../src/entities/PhysicalEntity.ts').default

function hit(damage, shields, hull, structure) {
    const entity = Object.create(PhysicalEntity.prototype)
    const pool = current => new ClampedNumber(100, 0, current)
    Object.assign(entity, { _shields: pool(shields), _hull: pool(hull), _structure: pool(structure), kill() { this.killed = true } })
    entity.takeDamage(damage)
    return [entity.shields, entity.hull, entity.structure, entity.killed === true]
}

function check(actual, expected) {
    actual.forEach((a, i) => typeof a === 'number'
        ? assert(Math.abs(a - expected[i]) < 1e-9, `expected ${expected}, got ${actual}`)
        : assert.strictEqual(a, expected[i]))
}

// Scaling keeps every damage type in its place.
assert.deepStrictEqual({ ...new Damage(1, 2, 3, 4).scale(2) }, { ...new Damage(2, 4, 6, 8) })

// 20 energy: 10 shield absorbs 8 (x1.25), the other 12 hit the hull (x0.66).
check(hit(new Damage(0, 20, 0, 0), 10, 100, 100), [0, 100 - 12 * 0.66, 100, false])
// A shield that absorbs everything, also exactly, protects the hull.
check(hit(new Damage(0, 20, 0, 0), 100, 100, 100), [75, 100, 100, false])
check(hit(new Damage(0, 20, 0, 0), 25, 100, 100), [0, 100, 100, false])
// 100 physical through all layers: 6.6 shield absorbs 10, 25 hull absorbs 20, 70 reach the structure.
check(hit(new Damage(100, 0, 0, 0), 6.6, 25, 100), [0, 0, 30, false])
check(hit(new Damage(100, 0, 0, 0), 6.6, 25, 70), [0, 0, 0, true])
// Mixed: heat depletes the shield (10 of 50), explosion carries over untouched.
check(hit(new Damage(0, 0, 10, 50), 1, 100, 100), [0, 100 - 40 * 0.2 - 10, 100, false])

console.log('damage checks passed')
