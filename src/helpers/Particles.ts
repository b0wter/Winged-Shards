import Phaser from 'phaser'

export abstract class ParticleHelpers
{
    public static explosionRegular(scene: Phaser.Scene, x: number, y: number, scale: number = 1.0, texture: string = 'particle_red_mini')
    {
        this.explosionRegularWith(scene, x, y, scale, texture, 350, 150);
    }

    public static explosionRegularWith(scene: Phaser.Scene, x: number, y: number, scale: number, texture: string, lifespan: number, speed: number)
    {
        const particles = scene.add.particles(
            x,
            y,
            texture,
            {
                speed: speed,
                lifespan: lifespan,
                active: true,
                scale: scale,
                stopAfter: 40,
                frequency: 20,
                quantity: 5,
                alpha: {
                    onUpdate: (p, k, t, v) => Math.sqrt(1 - t)
                }
            });
        setTimeout(() => particles.destroy(), lifespan * 2.0)
    }

    /**
     * A short burst that differs from explosions by its colour. Automatic weapons cause many at once, so it is small.
     */
    public static structureHit(scene: Phaser.Scene, x: number, y: number)
    {
        const lifespan = 250
        const particles = scene.add.particles(x, y, 'particle_red_mini', { speed: { min: 60, max: 220 }, lifespan, scale: 1.5, tint: 0xffcc00, tintMode: Phaser.TintModes.FILL, emitting: false })
        particles.explode(12)
        setTimeout(() => particles.destroy(), lifespan * 2)
    }

    /**
     * For a flat hit: a few white particles in a narrow fan.
     * @param direction In degrees.
     */
    public static spark(scene: Phaser.Scene, x: number, y: number, direction: number)
    {
        const lifespan = 200
        // White already, because Canvas ignores tints.
        const particles = scene.add.particles(x, y, '__WHITE', { speed: { min: 80, max: 220 }, angle: { min: direction - 15, max: direction + 15 }, lifespan, scale: 0.75, emitting: false })
        particles.explode(4)
        setTimeout(() => particles.destroy(), lifespan * 2)
    }

    public static explosionBigWith(scene: Phaser.Scene, x: number, y: number, scale: number, texture: string, lifespan: number, speed: number)
    {
        const particles = scene.add.particles(
            x,
            y,
            texture,
            {
                speed: speed,
                lifespan: lifespan,
                active: true,
                scale: scale,
                stopAfter: 40,
                frequency: 30,
                quantity: 5,
                alpha: {
                    onUpdate: (p, k, t, v) => Math.sqrt(1 - t)
                }
            });
        setTimeout(() => particles.destroy(), lifespan * 2.0)
    }
}
