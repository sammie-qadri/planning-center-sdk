import { defineConfig } from 'tsup'

export default defineConfig([
  {
    entry: {
      index: 'src/index.ts',
      'next-auth/index': 'src/next-auth/index.ts',
      'people/index': 'src/people/index.ts',
      'services/index': 'src/services/index.ts',
      'webhooks/index': 'src/webhooks/index.ts',
    },
    format: ['esm', 'cjs'],
    dts: true,
    sourcemap: true,
    clean: true,
    splitting: false,
    external: ['next-auth'],
  },
])
