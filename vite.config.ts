import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite'
import { neighborhood } from './build/neighborhood.mjs'

function isometry(server: ViteDevServer | PreviewServer) {
  server.middlewares.use((req, _res, next) => {
    req.url = req.url?.replace(/^\/isometry(?:\/usaquen)?\/?(?=\?|$)/, '/isometry/index.html')
    next()
  })
}

export default defineConfig({
  build: { rolldownOptions: { input: ['index.html', 'isometry/index.html'] } },
  plugins: [
    {
      name: 'isometric-neighborhoods',
      configureServer: isometry,
      configurePreviewServer: isometry,
      resolveId(id) {
        if (id === 'virtual:parque93' || id === 'virtual:usaquen') return '\0' + id
      },
      load(id) {
        if (id === '\0virtual:parque93' || id === '\0virtual:usaquen')
          return 'export default ' + JSON.stringify(neighborhood(id.split(':')[1]))
      },
    },
  ],
})
