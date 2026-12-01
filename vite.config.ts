import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { nitro } from 'nitro/vite'

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  ssr: { external: ['@materials/workbook-pdf'] },
  server: { host: '127.0.0.1', port: 43187, strictPort: true },
  preview: { host: '127.0.0.1', port: 43187, strictPort: true },
  plugins: [
    devtools(),
    nitro({
      traceDeps: ['@materials/workbook-pdf', '@matbee/libreoffice-converter*'],
    }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})

export default config
