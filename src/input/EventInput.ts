import Phaser from 'phaser'

/**
 * A device that reports its changes between the frames. There is one per game, because what is held stays held when the room changes.
 */
export default abstract class EventInput
{
    /**
     * Whether something has kept the device from telling what is held, for one frame. That is not the same as letting go.
     */
    protected get isInterrupted() { return this._isInterrupted }
    private _isInterrupted = false
    private interruptsNextFrame = false

    constructor(events: Phaser.Events.EventEmitter)
    {
        events.on(Phaser.Core.Events.PRE_STEP, () => {
            this._isInterrupted = this.interruptsNextFrame
            this.interruptsNextFrame = false
            this.startFrame()
        })
        document.addEventListener('visibilitychange', () => { if(document.hidden) this.interrupt() })
    }

    protected interrupt()
    {
        this.interruptsNextFrame = true
        this.release()
    }

    protected abstract startFrame() : void

    /**
     * Forgets everything that is held. It takes a new press.
     */
    protected abstract release() : void
}
