import { defineConfig } from 'vitest/config';

/**
 * Unit tests for code that doesn't depend on Meteor: the game engine and pure server-side
 * rules. They run in plain Node, outside the Meteor build.
 */
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
