import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { CARDS } from './src/cards.ts'

/** Lists every built file in the service worker, so the whole site opens offline after one visit. */
const offline = () => ({
  name: 'offline', apply: 'build' as const,
  closeBundle() {
    const files = readdirSync('dist/assets').filter(f => /\.(js|css|woff2|webp)$/.test(f) && !/^(phone|secp256k1)-/.test(f)).map(f => './assets/' + f).concat('./words.json')
    const version = createHash('sha1').update(files.join() + readFileSync('dist/index.html') + readFileSync('public/sw.js')).digest('hex').slice(0, 10)
    writeFileSync('dist/sw.js', readFileSync('public/sw.js', 'utf8').replace("'dev', FILES = []", `'${version}', FILES = ${JSON.stringify(files)}`))
  },
})

/**
 * The pages live behind a #, which a server never sees, so every link used to show the same picture.
 * This gives each page a real address, such as /room, that carries its own picture and then opens the page.
 */
const addresses = () => ({
  name: 'addresses', apply: 'build' as const,
  closeBundle() {
    for (const [page, [a, b, line]] of Object.entries(CARDS)) {
      if (!page) continue
      const at = `https://jambolearn.com/${page}`, picture = `https://jambolearn.com/cards/${page}.jpg`
      if (!existsSync(`dist/cards/${page}.jpg`)) throw new Error(`no picture for /${page}, draw it with dev/card.html`)
      mkdirSync(`dist/${page}`, { recursive: true })
      writeFileSync(`dist/${page}/index.html`, `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${a} ${b.replace(/\.$/, "")} · JamboLearn</title>
  <meta name="description" content="${line}">
  <meta name="theme-color" content="#131417">
  <meta property="og:title" content="${a} ${b}">
  <meta property="og:description" content="${line}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${at}">
  <meta property="og:image" content="${picture}">
  <meta property="og:image:width" content="1800">
  <meta property="og:image:height" content="945">
  <meta property="og:image:alt" content="${a} ${b}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:site" content="@JamboLearnAI">
  <link rel="icon" href="/icon-32.png" sizes="32x32" type="image/png">
  <style>body{background:#131417;color:#ebebe6;font:18px/1.5 system-ui;padding:32px}a{color:#f58aa0}</style>
  <script>location.replace('/#/${page}' + location.search)</script>
</head>
<body><p>${line}</p><p><a href="/#/${page}">Open the page</a></p></body>
</html>
`)
    }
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
  plugins: [react(), offline(), addresses(), functions()],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1800 },
  optimizeDeps: { include: ['@tensorflow/tfjs-core','@tensorflow/tfjs-core/dist/register_all_gradients','@tensorflow/tfjs-backend-webgpu','@tensorflow/tfjs-backend-webgl','three','lucide-react','react-dom/client'], exclude: ['@huggingface/transformers'] },
})
