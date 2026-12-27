import Phaser from 'phaser'
import { Pad, PlayerInput, heldButtons, readPad, reassign } from '~/rules/input'

/**
 * Key in the registry for the `Gamepads` of the game.
 */
export const GamepadsKey = "gamepads"

/**
 * Reads the gamepads once per frame and knows which one belongs to which player. There is one per game,
 * because gamepads keep their player when the room changes.
 */
export default class Gamepads
{
    /**
     * Every gamepad that is connected in this frame.
     */
    public get connected() { return this._connected }
    private _connected: readonly Pad[] = []

    /**
     * The buttons that were held in the last frame, by gamepad.
     */
    private held = new Map<number, readonly number[]>()
    /**
     * Buttons that do nothing until they have been released, by gamepad.
     */
    private silent = new Map<number, readonly number[]>()

    private team: readonly { readonly isDestroyed: boolean }[] = []
    /**
     * The index is the player number.
     */
    private padOf: readonly (number | undefined)[] = []
    private inputs: readonly (PlayerInput | undefined)[] = []

    constructor(events: Phaser.Events.EventEmitter)
    {
        events.on(Phaser.Core.Events.PRE_STEP, this.update, this)
    }

    /**
     * From now on the gamepads control the tanks of the team. The index of both lists is the player number.
     */
    startRun(padOf: readonly (number | undefined)[], team: readonly { readonly isDestroyed: boolean }[])
    {
        this.padOf = padOf
        this.team = team
        // The press that confirmed the tank does not fire.
        this.silent = new Map(this.held)
    }

    /**
     * Undefined for a player without a gamepad.
     */
    inputOf(playerNumber: number) : PlayerInput | undefined
    {
        return this.inputs[playerNumber]
    }

    private update()
    {
        this._connected = readBrowser()
        const before = this.held
        this.held = new Map(this._connected.map(pad => [pad.index, heldButtons(pad)]))
        // Firefox shows a gamepad only after its first press, so everything held on a new one has just been pressed.
        const pressed = [...this.held].filter(([pad, buttons]) => buttons.some(b => !before.get(pad)?.includes(b))).map(([pad]) => pad)
        this._connected.filter(pad => !before.has(pad.index)).forEach(logGamepad)

        const playersLeft = this.team.flatMap((state, player) => state.isDestroyed ? [] : [player])
        const padOf = reassign(this.padOf, playersLeft, [...this.held.keys()], pressed)
        const taken = padOf.filter((pad, player) => pad !== this.padOf[player])
        this.padOf = padOf

        this.silent = new Map([...this.held].map(([pad, buttons]) =>
            [pad, taken.includes(pad) ? buttons : buttons.filter(b => this.silent.get(pad)?.includes(b))]))
        this.inputs = padOf.map(index => {
            const pad = this._connected.find(p => p.index === index)
            return pad && readPad(pad, this.silent.get(pad.index))
        })
    }
}

function readBrowser() : Gamepad[]
{
    try
    {
        return [...navigator.getGamepads()].filter(pad => pad?.connected) as Gamepad[]
    }
    catch
    {
        // Browsers offer gamepads only on https and localhost. Without them the function can be missing, return nothing or throw.
        return []
    }
}

function logGamepad(pad: Pad)
{
    const { id, mapping } = pad as Gamepad
    console.log(`Gamepad ${pad.index}: "${id}", ${mapping === 'standard' ? 'standard layout' : `layout "${mapping}" is not the standard one, buttons may be in other places`}`)
}
