import PlayerInput from '~/input/PlayerInput';

export type InputRequestType = () => PlayerInput | undefined

export interface IInputProvider
{
    /**
     * Undefined for a player without an input device.
     */
    request() : PlayerInput | undefined
}

export class SceneInputProvider
{
    constructor(private inputs: InputRequestType)
    {
        //
    }

    request() : PlayerInput | undefined
    {
        return this.inputs()
    }
}