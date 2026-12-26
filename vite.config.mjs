import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
	root: 'src',
	base: './',
	publicDir: '../public',
	resolve: { alias: { '~': fileURLToPath(new URL('./src', import.meta.url)) } },
	server: { host: true, port: 8000, strictPort: true },
	build: { outDir: '../docs', emptyOutDir: true, sourcemap: true, chunkSizeWarningLimit: 2000 }
})
