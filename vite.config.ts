import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'

/** Lists every built file in the service worker, so the whole site opens offline after one visit. */
const offline = () => ({
  name: 'offline', apply: 'build' as const,
  closeBundle() {
    const files = readdirSync('dist/assets').filter(f => /\.(js|css|woff2|webp)$/.test(f) && !/^(phone|secp256k1)-/.test(f)).map(f => './assets/' + f).concat('./words.json')
    const version = createHash('sha1').update(files.join() + readFileSync('dist/index.html') + readFileSync('public/sw.js')).digest('hex').slice(0, 10)
    writeFileSync('dist/sw.js', readFileSync('public/sw.js', 'utf8').replace("'dev', FILES = []", `'${version}', FILES = ${JSON.stringify(files)}`))
  },
})

/** Runs the functions of api/ during development, the way Vercel does. */
const functions = (): Plugin => ({
  name: 'functions', apply: 'serve',
  configureServer(s) {
    s.middlewares.use('/api', async (req, res) => {
      const name = (req.url ?? '').split('?')[0].slice(1)
      if (!/^[a-z]+$/.test(name) || !existsSync(`api/${name}.ts`)) { res.statusCode = 404; res.end(); return }
      const parts: Buffer[] = []; for await (const c of req) parts.push(c as Buffer)
      const f = (await s.ssrLoadModule(`/api/${name}.ts`))[req.method!], h = new Headers(Object.entries(req.headers).filter(x => typeof x[1] === 'string') as [string, string][])
      const r: Response = f ? await f(new Request(`http://${req.headers.host}/api${req.url}`, { method: req.method, headers: h, body: parts.length ? Buffer.concat(parts) : undefined })) : new Response(null, { status: 405 })
      res.statusCode = r.status; r.headers.forEach((v, k) => res.setHeader(k, v))
      if (r.body) for await (const c of r.body as any) res.write(c)
      res.end()
    })
  },
})

export default defineConfig({
  base: './',
  plugins: [react(), offline(), functions()],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1800 },
  optimizeDeps: { include: ['@tensorflow/tfjs-core','@tensorflow/tfjs-core/dist/register_all_gradients','@tensorflow/tfjs-backend-webgpu','@tensorflow/tfjs-backend-webgl','three','lucide-react','react-dom/client'], exclude: ['@huggingface/transformers'] },
})
