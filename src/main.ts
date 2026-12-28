import Phaser from 'phaser'

import Gamepads, { GamepadsKey } from './input/Gamepads';
import HeldTriggers, { HeldTriggersKey } from './input/HeldTriggers';
import { showHullStrokes } from './helpers/HullStrokes';
import TouchControls, { TouchControlsKey } from './input/TouchControls';
import { DefeatScene } from './scenes/DefeatScene';
import HudScene from './scenes/HudScene';
import { PreloadScene } from './scenes/PreloadScene';
import TankSelectionScene from './scenes/TankSelectionScene';
import * as Campaign01 from './scenes/campaign_01/Campaign_01';
import * as Defense01 from './scenes/defense_01/Defense_01';

// AUTO only falls back to Canvas if WebGL is missing, not if it is slow (software rendering).
// `?renderer=canvas` is the way out for that case.
const forceCanvas = new URLSearchParams(window.location.search).get('renderer') === 'canvas'

const config: Phaser.Types.Core.GameConfig = {
	parent: 'game',
	type: forceCanvas ? Phaser.CANVAS : Phaser.AUTO,
	width: 1920,
	height: 1080,
	backgroundColor: '#000000',
	physics: {
		default: 'arcade',
		arcade: {
			//gravity: { y: 200 }
		}
	},
	input: {
		keyboard: true,
		mouse: true,
		// See TouchControls.
		touch: false
	},
	/*
	render: {
		pixelArt: true,
		
	},
	zoom: 1,
	*/
	scale: {
		mode: Phaser.Scale.FIT,
		width: 1920,
		height: 1080,
		autoCenter: Phaser.Scale.CENTER_BOTH
	},
	// The last scene is drawn on top.
	scene: [ PreloadScene, DefeatScene, TankSelectionScene, ...Campaign01.AllRooms, ...Defense01.AllRooms, HudScene ]
}

const game = new Phaser.Game(config)
game.registry.set(GamepadsKey, new Gamepads(game.events))
game.registry.set(HeldTriggersKey, new HeldTriggers(game.events))
game.registry.set(TouchControlsKey, new TouchControls(game.events, game.scale))

// Only in the development version. The published one contains neither the switch nor the strokes.
if(import.meta.env.DEV && new URLSearchParams(window.location.search).has('debug'))
	showHullStrokes(game)

export default game
