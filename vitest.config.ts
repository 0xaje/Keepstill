import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The picture engine does real Fourier transforms; give heavy tests room on slower machines.
    testTimeout: 30_000,
  },
});
