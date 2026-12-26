import Phaser from 'phaser'

import { DefeatScene } from './scenes/DefeatScene';
import { PreloadScene } from './scenes/PreloadScene';
import TankSelectionScene from './scenes/TankSelectionScene';
import * as Campaign01 from './scenes/campaign_01/Campaign_01';
import * as Defense01 from './scenes/defense_01/Defense_01';

// Phaser 4 deprecates Canvas. `?renderer=canvas` only exists to compare both renderers on the same machine.
const forceCanvas = new URLSearchParams(window.location.search).get('renderer') === 'canvas'

const config: Phaser.Types.Core.GameConfig = {
	type: forceCanvas ? Phaser.CANVAS : Phaser.WEBGL,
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
		gamepad: true,
		mouse: true
	},
	/*
	render: {
		pixelArt: true,
		
	},
	zoom: 1,
	*/
	scale: {
		mode: Phaser.Scale.WIDTH_CONTROLS_HEIGHT,
		width: 1920,
		height: 1080,
		/*autoCenter: Phaser.Scale.CENTER_BOTH*/
	},
	scene: [ PreloadScene, DefeatScene, TankSelectionScene, ...Campaign01.AllRooms, ...Defense01.AllRooms ]
}

export default new Phaser.Game(config)
