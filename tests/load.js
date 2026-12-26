// Lets the checks require TypeScript files from src/ without a browser.
const fs = require('fs')
const Module = require('module')
const path = require('path')
const ts = require('typescript')

const root = path.join(__dirname, '..')
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019, esModuleInterop: true }
}).outputText, file)

// Phaser needs a browser, its math and the rules of the game do not.
const phaser = {
    Math: require(path.join(root, 'node_modules/phaser/src/math')),
    Display: { Color: require(path.join(root, 'node_modules/phaser/src/display/color')) },
    GameObjects: { Container: class {} },
    Physics: { Arcade: { Sprite: class {} } }
}
const load = Module._load
Module._load = (request, ...rest) => {
    if(request === 'phaser') return phaser
    return load(request.startsWith('~/') ? path.join(root, 'src', request.slice(2)) : request, ...rest)
}
