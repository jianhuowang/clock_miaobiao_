import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: '/clock_miaobiao_/',
  test: {
    environment: 'jsdom',
    clearMocks: true,
  },
})
