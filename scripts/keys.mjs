/** Stores the two API keys in Vercel. What you paste is not shown, not written to disk and not logged. */
import readline from 'node:readline'
import { Writable } from 'node:stream'
import { spawnSync } from 'node:child_process'

const KEYS = [
  { name: 'PONS_API_KEY', title: 'Pons API key', like: /^pons_live_\S{8,}$/, looks: 'pons_live_...', test: k => fetch('https://launchapi.ponsfamily.com/v1/account/limits', { headers: { authorization: `Bearer ${k}`, 'user-agent': 'node' }, signal: AbortSignal.timeout(12000) }) },
  { name: 'ANTHROPIC_API_KEY', title: 'Claude API key', like: /^sk-ant-\S{20,}$/, looks: 'sk-ant-...', test: k => fetch('https://api.anthropic.com/v1/models?limit=1', { headers: { 'x-api-key': k, 'anthropic-version': '2023-06-01' }, signal: AbortSignal.timeout(12000) }) },
]
const say = t => process.stdout.write(t + '\n')
const rl = readline.createInterface({ input: process.stdin, output: new Writable({ write: (_, __, done) => done() }), terminal: !!process.stdin.isTTY })
rl.on('SIGINT', () => { say('\nDihentikan.'); process.exit(1) })
const lines = rl[Symbol.asyncIterator]()
const ask = async t => { process.stdout.write(t); const { value, done } = await lines.next(); say(''); return done ? null : value.trim() }

say('\n  JamboLearn: simpan API key ke Vercel')
say('  Yang kamu paste tidak akan terlihat di layar. Itu normal: paste, lalu tekan Enter.')
say('  JANGAN paste private key atau seed phrase. Tidak dibutuhkan, dan akan ditolak.\n')
for (const [i, k] of KEYS.entries()) {
  for (;;) {
    const v = await ask(`  ${i + 1}/${KEYS.length}  Paste ${k.title} (${k.looks}), atau Enter untuk lewati: `)
    if (v === null) process.exit(1)
    if (!v) { say('       dilewati\n'); break }
    if (/^(0x)?[0-9a-fA-F]{64}$/.test(v) || v.split(/\s+/).length >= 12) { say('       DITOLAK: itu private key atau seed phrase. Tidak disimpan. Jangan paste itu di mana pun.\n'); continue }
    if (!k.like.test(v)) { say(`       Bentuknya bukan ${k.title}. Harus diawali ${k.looks.replace('...', '')}. Coba lagi.\n`); continue }
    const r = await k.test(v).catch(() => null)
    if (r && (r.status === 401 || r.status === 403)) { say(`       ${k.title} ditolak oleh layanannya (${r.status}). Key salah atau sudah dicabut. Coba lagi.\n`); continue }
    say(r?.ok ? '       key valid, menyimpan ...' : '       key belum bisa dicek dari jaringan ini, tetap disimpan ...')
    const s = spawnSync('npx', ['vercel', 'env', 'add', k.name, 'production', '--sensitive', '--force', '--yes'], { input: v, encoding: 'utf8' })
    if (s.status === 0) { say('       TERSIMPAN di Vercel\n'); break }
    say('       Vercel menolak: ' + (s.stderr || s.stdout).replaceAll(v, '(key)').trim().split('\n').slice(-3).join(' ') + '\n')
  }
}
say('  Selesai. Tab ini boleh ditutup.\n')
process.exit(0)
