// The rules of F-08. Angles are degrees, clockwise positive. Speeds are pixels per second.
import { DriveValues, Motion } from './movement'

/** What one shot of a weapon does to its tank. */
export interface Recoil
{
    /** The turret jumps by at most this, and at least half of it. */
    readonly jump: number
    /** Against the direction of the weapon. */
    readonly push: number
    /** How far the hull is drawn aside when the weapon points to the side, in pixels. */
    readonly rocking: number
}
export const NoRecoil : Recoil = { jump: 0, push: 0, rocking: 0 }

/** What shots do to a tank. Several add up. */
export interface Kick
{
    /** Of the turret. */
    readonly turn: number
    /** Along the hull. */
    readonly speed: number
}
export const NoKick : Kick = { turn: 0, speed: 0 }

/** The picture of a tank that leans to the side, in pixels to the right of the hull. */
export interface Rocking
{
    readonly from: number
    readonly to: number
    /** Seconds since the last shot. */
    readonly age: number
}
export const NoRocking : Rocking = { from: 0, to: 0, age: Infinity }

/** In seconds after a shot. The lean lasts longer than the pause between two shots of a salvo, otherwise the picture trembles. */
const LeansAfter = 0.05
const SwingsBackAfter = 0.1
const FurthestBackAfter = 0.34
const StillAfter = 0.5
/** How far the picture swings over the middle, as a part of the lean. */
const Overshoot = 1 / 3

const toRadians = (degrees: number) => degrees * Math.PI / 180

/**
 * @param gun Direction of the weapon relative to the hull, without the spread of the shot.
 * @param random From 0 to 1, decides side and size of the jump.
 */
export function kickOf({ jump, push }: Recoil, gun: number, isOnTurret: boolean, random: number) : Kick
{
    const side = random < 0.5 ? -1 : 1, size = random < 0.5 ? 2 * random : 2 * random - 1
    return { turn: isOnTurret ? side * jump * (1 + size) / 2 : 0, speed: -push * Math.cos(toRadians(gun)) }
}

export function both(a: Kick, b: Kick) : Kick
{
    return { turn: a.turn + b.turn, speed: a.speed + b.speed }
}

/**
 * The top speed only limits what the push adds (R7): a tank that is faster already, because it has just raised its barrier, keeps its speed.
 */
export function kicked(motion: Motion, kick: Kick, { maxSpeed }: DriveValues) : Motion
{
    const { speed } = motion, pushed = speed + kick.speed
    return {
        ...motion,
        turret: motion.turret + kick.turn,
        speed: kick.speed > 0 ? Math.max(speed, Math.min(maxSpeed, pushed)) : Math.min(speed, Math.max(-maxSpeed, pushed))
    }
}

/**
 * A new shot replaces the lean of the one before.
 * @param gun Direction of the weapon relative to the hull.
 */
export function rockedBy(rocking: Rocking, recoil: Recoil, gun: number) : Rocking
{
    // Otherwise the guns on the hull would end what the gun on the turret causes.
    if(recoil.rocking === 0) return rocking
    return { from: shiftOf(rocking), to: -recoil.rocking * Math.sin(toRadians(gun)), age: 0 }
}

/**
 * Leans, stays, swings back over the middle and comes to rest.
 */
export function shiftOf({ from, to, age }: Rocking) : number
{
    /** From 0 to 1 between two times, slow at both ends. */
    const between = (start: number, end: number) => (1 - Math.cos(Math.PI * (age - start) / (end - start))) / 2
    if(age >= StillAfter) return 0
    if(age >= FurthestBackAfter) return -to * Overshoot * (1 - between(FurthestBackAfter, StillAfter))
    if(age >= SwingsBackAfter) return to * (1 - (1 + Overshoot) * between(SwingsBackAfter, FurthestBackAfter))
    return from + (to - from) * Math.sin(Math.min(1, age / LeansAfter) * Math.PI / 2)
}
