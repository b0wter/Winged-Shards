/** What a player wants to do right now, whatever device it comes from. */
export interface PlayerInput
{
    /** From -1 (backwards) to 1 (forwards). */
    readonly throttle: number
    /** From -1 (left) to 1 (right). */
    readonly steering: number
    /** `direction` in the room in degrees, `distance` from the tank to the aim point in pixels. Without it the last aim stays. */
    readonly aim?: { readonly direction: number, readonly distance: number }
    /** Whether the trigger is held, the index is the trigger group. */
    readonly triggers: readonly boolean[]
}
