import Phaser from 'phaser'
import EventInput from './EventInput'
import KeyCodes = Phaser.Input.Keyboard.KeyCodes

/**
 * Key in the registry for the `HeldTriggers` of the game.
 */
export const HeldTriggersKey = "heldTriggers"

/** Of the mouse in the browser, the index is the trigger group. */
const Buttons = [0, 2]
/** The index is the trigger group, the first two are the mouse buttons. */
export const TriggerKeys = [KeyCodes.Q, KeyCodes.E, KeyCodes.F, KeyCodes.G]

/**
 * The trigger groups that mouse and keyboard hold.
 * Not Phaser's pointer and keys: they miss a press that ends before the next frame, and keep a button whose release got lost.
 */
export default class HeldTriggers extends EventInput
{
    private readonly held = new Set<number>()
    /**
     * Since the last frame, or not shown yet.
     */
    private readonly pressed = new Set<number>()
    /**
     * Since the last frame.
     */
    private readonly released = new Set<number>()
    private inFrame: readonly boolean[] = []

    /**
     * The index is the trigger group. Undefined in the frame after an interruption.
     */
    public get triggers() : readonly boolean[] | undefined { return this.isInterrupted ? undefined : this.inFrame }

    constructor(events: Phaser.Events.EventEmitter)
    {
        super(events)
        // On the window, because a button can also be let go outside of it.
        window.addEventListener('mousedown', e => this.press(Buttons.indexOf(e.button)))
        window.addEventListener('mouseup', e => this.letGo(Buttons.indexOf(e.button)))
        // The repetition of a held key is not a press (F-02 R20).
        window.addEventListener('keydown', e => { if(!e.repeat) this.press(groupOfKey(e)) })
        window.addEventListener('keyup', e => this.letGo(groupOfKey(e)))
        window.addEventListener('blur', () => this.interrupt())
    }

    private press(group: number)
    {
        this.held.add(group)
        this.pressed.add(group)
    }

    private letGo(group: number)
    {
        this.held.delete(group)
        this.released.add(group)
    }

    protected startFrame()
    {
        this.inFrame = [...Buttons, ...TriggerKeys].map((_, group) => {
            // Let go and pressed again since the last frame: this one shows the letting go, the next one the press.
            if(this.inFrame[group] && this.released.has(group)) return false
            // A press that is already over counts for one frame.
            return this.pressed.delete(group) || this.held.has(group)
        })
        this.released.clear()
    }

    protected release()
    {
        this.held.clear()
        this.pressed.clear()
        this.released.clear()
    }
}

/** -1 for all other keys. */
function groupOfKey({ keyCode }: KeyboardEvent) : number
{
    const key = TriggerKeys.indexOf(keyCode)
    return key === -1 ? -1 : Buttons.length + key
}
