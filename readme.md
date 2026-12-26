# Winged Shards

A top-down tank shooter built with [Phaser 4](https://phaser.io), TypeScript and [Vite](https://vite.dev).

## Getting started

Requires Node.js 22.13 or newer.

```bash
npm install
npm start
```

The game is then served at http://localhost:8000.

The game renders with WebGL and falls back to Canvas if WebGL is not available. If the game is slow, WebGL may be running without a graphics card: add `?renderer=canvas` to the address to force Canvas.

## Scripts

| Command | Purpose |
|---|---|
| `npm start` | Development server with live reload |
| `npm run build` | Production build into `docs/` (replaces its contents) |
| `npm run typecheck` | Type check; the build does not do this |
| `npm run lint` | ESLint |
| `npm test` | Checks of the game rules (damage, tanks, enemies) |
| `npm run check` | All of the above checks plus a trial build outside the project |

Static assets go into `public/` and are loaded by relative path, e.g. `images/my-image.png`.

## How this project is developed

Features go from a feature file over a design to code, QA and a playtest. [CLAUDE.md](CLAUDE.md) describes the workflow, [features/README.md](features/README.md) lists the features, and [design/vision.md](design/vision.md) says where the game is going.

## License

[MIT](LICENSE). Based on [phaser3-typescript-parcel-template](https://github.com/ourcade/phaser3-typescript-parcel-template).
