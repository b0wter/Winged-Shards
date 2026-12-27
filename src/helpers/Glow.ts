import Phaser from 'phaser'

export const GlowColor = '#7dc4fb'
/** How far the glow reaches beyond the picture, in px. */
const Reach = 5
const Blur = 4

/**
 * The blurred outline of a picture. It is drawn once per picture, because a filter would cost time in every frame and needs WebGL.
 * @returns Key of the texture, which has the same centre as the picture.
 */
export function glowOf(scene: Phaser.Scene, key: string) : string
{
    const glowKey = `${key}_glow`
    if(scene.textures.exists(glowKey))
        return glowKey

    const image = scene.textures.get(key).getSourceImage() as HTMLImageElement
    const width = image.width + 2 * Reach
    const texture = scene.textures.createCanvas(glowKey, width, image.height + 2 * Reach)!
    const context = texture.getContext()
    context.shadowColor = GlowColor
    context.shadowBlur = Blur
    // The picture itself is drawn outside of the canvas, only its shadow is in there.
    context.shadowOffsetX = width
    // One shadow alone is too faint at the outline.
    for(let i = 0; i < 6; i++)
        context.drawImage(image, Reach - width, Reach)
    texture.refresh()
    return glowKey
}
