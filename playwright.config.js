// Browser tests: npm run test:browser
const os = require('os')
const path = require('path')
const { defineConfig } = require('@playwright/test')

module.exports = defineConfig({
    testDir: 'tests/browser',
    outputDir: path.join(os.tmpdir(), 'winged-shards-browser'),
    fullyParallel: true,
    workers: 3,
    timeout: 60_000,
    use: { baseURL: 'http://localhost:8000', viewport: { width: 1920, height: 1080 }, screenshot: 'only-on-failure' },
    projects: [
        // Without a window Firefox has no WebGL on Linux and uses Canvas. Add `--headed` for WebGL.
        { name: 'firefox', use: { browserName: 'firefox' } },
        // Covers WebGL. The rules of combat and those tagged with @rule do not depend on the renderer.
        { name: 'chromium', testIgnore: '**/combat.spec.js', grepInvert: /@rule/, use: { browserName: 'chromium', launchOptions: { args: ['--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist'] } } }
    ],
    webServer: { command: 'npm start', url: 'http://localhost:8000', reuseExistingServer: true }
})
