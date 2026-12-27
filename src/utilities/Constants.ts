import { Condition } from '~/rules/damage'

export const UI_ELEMENTS_DEPTH = 100
export const UI_TEXT_DEPTH = 101
export const INFINITY_SYMBOL = "∞"

/**
 * What is left of a side of the hull. Its broken state is a hole, only the frame and the number have this colour.
 */
export const ConditionColors : { readonly [condition in Condition]: string } = { good: '#3fae2a', worn: '#e0b020', weak: '#d83a2e', broken: '#d83a2e' }
