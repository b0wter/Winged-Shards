import Phaser from 'phaser'
import { PlayerInput } from '~/rules/input'
import HeldTriggers, { HeldTriggersKey, TriggerKeys } from './HeldTriggers'
import KeyCodes = Phaser.Input.Keyboard.KeyCodes

const KeyLayout = {
	forwards: KeyCodes.W,
	backwards: KeyCodes.S,
	left: KeyCodes.A,
	right: KeyCodes.D
}

export default class KeyboardMouseInput
{
	private keys!: Record<keyof typeof KeyLayout, Phaser.Input.Keyboard.Key>
	private readonly pointer: Phaser.Input.Pointer

	/**
	 * @param tank The aim is seen from here. Without it there is no aim.
	 */
	constructor(private scene: Phaser.Scene, 
				private tank?: Phaser.GameObjects.Container)
	{
		this.activate()

		this.pointer = scene.input.activePointer
		scene.input.mouse!.disableContextMenu()
		// The browser must not use them for anything else.
		scene.input.keyboard!.addCapture(TriggerKeys)
	}

	activate()
	{
		this.keys = this.scene.input.keyboard!.addKeys(KeyLayout) as typeof this.keys
	}

	deactivate()
	{
		Object.values(KeyLayout).forEach(code => this.scene.input.keyboard!.removeKey(code, false, true))
	}

	/**
	 * Changes nothing, so it can be called any number of times per frame.
	 */
	request() : PlayerInput
	{
		const { forwards, backwards, left, right } = this.keys
		return {
			throttle: forwards.isDown ? 1 : backwards.isDown ? -1 : 0,
			steering: left.isDown ? -1 : right.isDown ? 1 : 0,
			aim: this.tank && this.aimFrom(this.tank),
			triggers: (this.scene.registry.get(HeldTriggersKey) as HeldTriggers).triggers
		}
	}

	private aimFrom(tank: Phaser.GameObjects.Container)
	{
		// The mouse has not been moved yet.
		if(this.pointer.worldX === 0 && this.pointer.worldY === 0)
			return { direction: 0, distance: 0 }
		const look = this.pointer.positionToCamera(this.scene.cameras.main) as Phaser.Math.Vector2
		return {
			direction: Phaser.Math.Angle.Between(tank.x, tank.y, look.x, look.y) * Phaser.Math.RAD_TO_DEG,
			distance: Phaser.Math.Distance.Between(tank.x, tank.y, look.x, look.y)
		}
	}
}
