// The rules of F-01 for movement. Angles are degrees, clockwise positive. Speeds are pixels per second.

/** Top speed backwards, as a part of the top speed forwards. */
const ReverseFactor = 0.6
/** Tanks whose centres are closer than this do not get any closer. */
const ContactDistance = 48
/** An obstacle limits the speed to the top speed times this times the share of the velocity it leaves: from 60 degrees to a wall on. */
const ObstacleFactor = 2
/** While the player keeps pushing, an obstacle never limits the speed to less than this part of the top speed. */
const PushingFactor = 0.5

export interface Vector
{
    readonly x: number
    readonly y: number
}

export interface DriveValues
{
    readonly maxSpeed: number
    readonly acceleration: number
    readonly braking: number
    readonly angularSpeed: number
    readonly turretAngularSpeed: number
}

export interface DriveInput
{
    /** From -1 (backwards) to 1 (forwards). */
    readonly throttle: number
    /** From -1 (left) to 1 (right). */
    readonly steering: number
    /** Direction in the room. Without it the turret turns straight ahead. */
    readonly aim?: number
}

export interface Motion
{
    /** Along the hull, negative in reverse. */
    readonly speed: number
    /** Direction in the room. */
    readonly hull: number
    /** Relative to the hull. */
    readonly turret: number
}

/**
 * Changes speed, hull and turret for the given time. The turret sits on the hull, so its own rate comes on top (R1, R2, R4 to R6).
 */
export function drive(motion: Motion, values: DriveValues, input: DriveInput, seconds: number) : Motion
{
    const hull = motion.hull + values.angularSpeed * input.steering * seconds
    const maxTurn = values.turretAngularSpeed * seconds
    const turn = shortestTurn(motion.turret, input.aim === undefined ? 0 : input.aim - hull)
    return { speed: approach(motion.speed, values, input.throttle, seconds), hull, turret: motion.turret + Math.max(-maxTurn, Math.min(maxTurn, turn)) }
}

/** Top speed forwards, or backwards if the direction is negative. */
function topSpeed(values: DriveValues, direction: number) : number
{
    return values.maxSpeed * (direction < 0 ? ReverseFactor : 1)
}

function approach(speed: number, values: DriveValues, throttle: number, seconds: number) : number
{
    const target = throttle * topSpeed(values, throttle)
    if(speed * target < 0)
    {
        const rate = values.braking + values.acceleration
        const untilStop = Math.abs(speed) / rate
        if(untilStop >= seconds)
            return speed + Math.sign(target) * rate * seconds
        // The rest of the time goes into accelerating the other way.
        speed = 0
        seconds -= untilStop
    }
    const change = (Math.abs(target) > Math.abs(speed) ? values.acceleration : values.braking) * seconds
    return speed + Math.max(-change, Math.min(change, target - speed))
}

/**
 * Limits the speed of a tank by the share of its velocity that an obstacle leaves (R7).
 * It does not matter whether the obstacle is a wall or another tank.
 * Without one the speed stays, also above the top speed: a tank that has just raised its barrier brakes (F-03 R11).
 */
export function speedAfterObstacles(speed: number, velocityLeft: Vector, values: DriveValues, throttle: number) : number
{
    if(speed === 0) return 0
    const share = Math.hypot(velocityLeft.x, velocityLeft.y) / Math.abs(speed)
    const isPushing = throttle * speed > 0
    // A part of the top speed, not of the speed: the obstacle takes its share again with every step, and the speed would decay.
    const part = Math.max(isPushing ? PushingFactor : 0, ObstacleFactor * share)
    if(part >= 1) return speed
    const limit = topSpeed(values, speed) * part
    return Math.max(-limit, Math.min(limit, speed))
}

/** Tanks on exactly the same spot do not block each other, so a tank itself may be among the others. */
function isContact(distance: number) : boolean
{
    return distance > 0 && distance < ContactDistance
}

/**
 * Whether a movement led closer to a tank that was in contact at its start (R8). `velocityInContact` never plans one,
 * but a wall that takes its part of the velocity afterwards can turn the rest towards the other tank again.
 */
export function movedCloser(from: Vector, to: Vector, others: readonly Vector[]) : boolean
{
    return others.some(o => {
        const distance = Math.hypot(o.x - from.x, o.y - from.y)
        // The margin is for rounding errors.
        return isContact(distance) && Math.hypot(o.x - to.x, o.y - to.y) < distance - 1e-6
    })
}

/**
 * Drops the part of the velocity that leads towards tanks in contact (R8).
 */
export function velocityInContact(position: Vector, velocity: Vector, others: readonly Vector[]) : Vector
{
    const directions = others
        .map(o => ({ x: o.x - position.x, y: o.y - position.y, distance: Math.hypot(o.x - position.x, o.y - position.y) }))
        .filter(o => isContact(o.distance))
        .map(o => ({ x: o.x / o.distance, y: o.y / o.distance }))
    const towards = (v: Vector, direction: Vector) => v.x * direction.x + v.y * direction.y

    // Dropping the part towards one tank must not push into another one. Then the tank stands still.
    const without = (v: Vector, d: Vector) => ({ x: v.x - Math.max(0, towards(v, d)) * d.x, y: v.y - Math.max(0, towards(v, d)) * d.y })
    const options = [velocity, ...directions.map(d => without(velocity, d))]
    // The margin is for rounding errors.
    return options.find(v => directions.every(d => towards(v, d) < 1e-6)) ?? { x: 0, y: 0 }
}

/**
 * The shorter way from one direction to another: from -180 to 180 degrees, clockwise if they are opposite.
 */
export function shortestTurn(from: number, to: number) : number
{
    const clockwise = ((to - from) % 360 + 360) % 360
    // The margin keeps rounding errors from deciding the way to the opposite direction.
    return clockwise > 180 + 1e-6 ? clockwise - 360 : clockwise
}
