import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig({
  // Preserve the host page's inline noscript CSS verbatim.
  build: { cssMinify: false },
  plugins: [
    {
      name: 'third-party-notices',
      generateBundle() {
        const packages = [
          'lucide',
          '@fontsource/barlow-semi-condensed',
          '@fontsource/ibm-plex-mono',
          '@fontsource/orbitron',
        ]
        const source = packages
          .map((pkg) => pkg + '\n\n' + readFileSync('node_modules/' + pkg + '/LICENSE', 'utf8'))
          .join('\n\n')
        this.emitFile({ type: 'asset', fileName: 'notices.txt', source })
      },
    },
  ],
})
