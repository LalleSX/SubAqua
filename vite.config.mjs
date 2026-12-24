import {readFileSync} from 'node:fs'
import {basename} from 'node:path'
import {defineConfig} from 'vite'

// Ship both the usual cacheable web build and a single file that can be
// opened on a disconnected machine without running a local HTTP server.
function portableEdition() {
  return {
    name:'subaqua-portable',
    apply:'build',
    generateBundle: {
      order:'post',
      handler(_,bundle) {
        const pages=Object.values(bundle)
        const entry=pages.find(chunk=>chunk.type==='chunk'&&chunk.isEntry)
        const styles=pages.filter(file=>file.fileName.endsWith('.css'))
        if(!entry || entry.imports.length || entry.dynamicImports.length || !bundle['index.html']) {
          throw Error('The offline edition requires one self-contained entry module.')
        }
        const packages=['three','@fontsource-variable/space-grotesk','@fontsource-variable/orbitron','@fontsource/ibm-plex-mono']
        const notices=packages.map(id=>id+'\n\n'+readFileSync('node_modules/'+id+'/LICENSE','utf8')).join('\n\n')
        const icon='data:image/svg+xml;base64,'+readFileSync('public/mark.svg').toString('base64')
        let script=entry.code.replace(/<\/script/gi,'<\\/script')
        // Vite resolves sound URLs relative to the entry module in assets/.
        for(const sound of pages.filter(file=>file.fileName.endsWith('.ogg'))) {
          const uri='data:audio/ogg;base64,'+Buffer.from(sound.source).toString('base64')
          script=script.replaceAll(basename(sound.fileName),uri)
        }
        const html=String(bundle['index.html'].source)
          .replaceAll('./mark.svg',icon)
          .replace(/<script [^>]*src="[^"]+"[^>]*><\/script>/g,'')
          .replace(/<link [^>]*rel="stylesheet"[^>]*>/g,'')
          .replace('</head>',()=>'<style>'+styles.map(s=>s.source).join('\n')+'</style></head>')
          .replace('</body>',()=>'<script type="text/plain" id="licenses">'+notices+'</script>\n'+
            '<script type="module">'+script+'</script></body>')
        this.emitFile({type:'asset',fileName:'SubAqua.html',source:html})
        this.emitFile({type:'asset',fileName:'THIRD-PARTY-NOTICES.txt',source:notices})
      }
    }
  }
}

export default defineConfig({
  base:'./',
  build:{
    outDir:'build',
    assetsInlineLimit:65536,
    modulePreload:false,
    // Three and the game form one module for offline use.
    chunkSizeWarningLimit:800
  },
  plugins:[portableEdition()]
})
