import Phaser from 'phaser'
import { Tank } from '~/entities/Tank'
import EventInput from './EventInput'
import { PlayerInput, Trigger } from '~/rules/input'
import { Vector } from '~/rules/movement'
import { NoTouches, Touches, land, lift, move, readTouches, steer } from '~/rules/touch'

/**
 * Key in the registry for the `TouchControls` of the game.
 */
export const TouchControlsKey = "touch"

/**
 * Where a finger has landed and where it was lifted.
 */
export interface Tap
{
    readonly from: Vector
    readonly to: Vector
}

/**
 * Reads the touchscreen for player number 0. There is one per game, because fingers stay on the glass when the room changes.
 * Not Phaser's touch input: that one only sees the canvas, and its first finger counts as the mouse.
 */
export default class TouchControls extends EventInput
{
    /**
     * Whether the current run uses these controls.
     */
    public get isActive() { return this._isActive }
    private _isActive = false

    /**
     * Whether there has been a touch since the page was loaded.
     */
    public get wasUsed() { return this._wasUsed }
    private _wasUsed = false

    /**
     * What has been tapped since the last frame.
     */
    public get taps() : readonly Tap[] { return this._taps }
    private _taps: Tap[] = []
    private nextTaps: Tap[] = []
    private readonly landed = new Map<number, Vector>()

    public get touches() { return this._touches }
    private _touches: Touches = NoTouches

    /**
     * Whether the tank has something in trigger group 1.
     */
    public get hasSwitch() { return this._hasSwitch }
    private _hasSwitch = false

    /**
     * Whether the tank fires group 0. After a room change the stick can be at its edge without firing.
     */
    public get isFiring() { return this._isFiring }
    private _isFiring = false

    constructor(events: Phaser.Events.EventEmitter, private readonly scale: Phaser.Scale.ScaleManager)
    {
        super(events)
        // On the window, because the sticks also work on the black strips beside the canvas.
        window.addEventListener('touchstart', e => this.start(e), { passive: false })
        window.addEventListener('touchmove', e => this.move(e), { passive: false })
        window.addEventListener('touchend', e => this.end(e))
        window.addEventListener('touchcancel', () => this.interrupt())
        // The centres of the sticks would be somewhere else on the glass.
        scale.on(Phaser.Scale.Events.RESIZE, () => this.interrupt())
    }

    public startRun(tank: Tank)
    {
        this._isActive = true
        this._hasSwitch = tank.triggeredEquipmentGroup(1).length > 0 || tank.barrierGenerator?.group === 1
    }

    /**
     * Changes nothing, so it can be called any number of times per frame.
     * @param hull Direction of the tank in the room.
     */
    public request(hull: number) : PlayerInput
    {
        const input = readTouches(this._touches, hull)
        return this.isInterrupted ? { ...input, triggers: undefined } : input
    }

    /**
     * Has to be called in every frame after the tank has used the input.
     * @param hull Direction of the tank in the room.
     * @param triggers What the tank does, the index is the trigger group.
     * @param isBarrierUp Undefined for a tank without a barrier.
     */
    public follow(hull: number, triggers: readonly Trigger[], isBarrierUp?: boolean)
    {
        this._touches = { ...this._touches, isReversing: steer(this._touches, hull).isReversing }
        this._isFiring = triggers[0] === 'held'
        // Triggers that were held during a room change and a barrier that is down take a new press.
        // With a switch that stayed on this would be two taps (F-05 R6).
        if(triggers[1] !== 'held' || isBarrierUp === false)
            this._touches = { ...this._touches, isSwitchOn: false }
    }

    private start(event: TouchEvent)
    {
        // Neither scrolling nor zooming, and no mouse events that browsers send after a touch.
        event.preventDefault()
        this._wasUsed = true
        for(const touch of event.changedTouches)
        {
            const at = this.positionOf(touch)
            this.landed.set(touch.identifier, at)
            this._touches = land(this._touches, touch.identifier, at, this._hasSwitch)
        }
    }

    private move(event: TouchEvent)
    {
        event.preventDefault()
        for(const touch of event.changedTouches)
            this._touches = move(this._touches, touch.identifier, this.positionOf(touch))
    }

    private end(event: TouchEvent)
    {
        for(const touch of event.changedTouches)
        {
            const from = this.landed.get(touch.identifier)
            if(from)
                this.nextTaps.push({ from, to: this.positionOf(touch) })
            this.landed.delete(touch.identifier)
        }
        this._touches = lift(this._touches, [...event.touches].map(t => t.identifier))
    }

    protected startFrame()
    {
        this._taps = this.nextTaps
        this.nextTaps = []
    }

    protected release()
    {
        this.landed.clear()
        this._touches = NoTouches
    }

    private positionOf({ pageX, pageY }: Touch) : Vector
    {
        return { x: this.scale.transformX(pageX), y: this.scale.transformY(pageY) }
    }
}
