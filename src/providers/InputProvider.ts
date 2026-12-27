import { PlayerInput } from '~/rules/input';

export type InputRequestType = () => PlayerInput | undefined

export interface IInputProvider
{
    /**
     * Whether the device shows by itself where the player aims, like a mouse.
     */
    readonly hasPointer: boolean
    /**
     * Undefined for a player without an input device.
     */
    request() : PlayerInput | undefined
}

export class SceneInputProvider
{
    constructor(private inputs: InputRequestType, public readonly hasPointer: boolean)
    {
        //
    }

    request() : PlayerInput | undefined
    {
        return this.inputs()
    }
}