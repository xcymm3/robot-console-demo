import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { templateCompilerOptions } from '@tresjs/core'
import { copyFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

function sitesWorkerOutput() {
  let root = process.cwd()

  return {
    name: 'sites-worker-output',
    apply: 'build' as const,
    configResolved(config: { root: string }) {
      root = config.root
    },
    async closeBundle() {
      const serverDirectory = resolve(root, 'dist', 'server')

      await mkdir(serverDirectory, { recursive: true })
      await copyFile(resolve(root, 'worker', 'index.js'), resolve(serverDirectory, 'index.js'))
    },
  }
}

export default defineConfig({
  plugins: [
    vue({
      ...templateCompilerOptions,
    }),
    sitesWorkerOutput(),
  ],
  resolve: {
    // The linked component library must share the console's Vue/Tres/Three instances.
    dedupe: ['vue', '@tresjs/core', 'three'],
  },
})
