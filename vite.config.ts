import { defineConfig } from 'vitest/config'

// Relative base path so the build works on GitHub Pages project sites.
export default defineConfig({
  base: './',
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
