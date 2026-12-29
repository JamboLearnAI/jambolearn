/** Makes the owner's code for the launch desk, stores it in Vercel and puts it to work. It is shown here once and written nowhere else. */
import { randomInt } from 'node:crypto'
import { spawnSync } from 'node:child_process'

const say = t => process.stdout.write(t + '\n'), ABC = 'abcdefghjkmnpqrstuvwxyz23456789', site = process.argv[2] ?? 'jambolearn.com'
if (!process.stdout.isTTY) { say('Jalankan ini di Terminal kamu sendiri, supaya hanya kamu yang melihat kodenya.'); process.exit(1) }
const code = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => ABC[randomInt(ABC.length)]).join('')).join('-')
say('\n  Menyimpan kode pemilik ke Vercel ...')
const s = spawnSync('npx', ['vercel', 'env', 'add', 'OWNER_CODE', 'production', '--sensitive', '--force', '--yes'], { input: code, encoding: 'utf8' })
if (s.status !== 0) { say('  Vercel menolak: ' + (s.stderr || s.stdout).replaceAll(code, '(kode)').trim().split('\n').slice(-3).join(' ')); process.exit(1) }
say(`\n  KODE PEMILIK:   ${code}\n\n  Simpan di password manager. Tidak bisa dilihat lagi, tapi bisa dibuat ulang dengan perintah yang sama.\n  Siapa pun yang punya kode ini bisa meluncurkan token dengan Pons API key kamu.\n\n  Memasang ulang situs supaya kodenya aktif (sekitar 1 menit) ...`)
const d = spawnSync('npx', ['vercel', 'redeploy', site, '--target', 'production'], { encoding: 'utf8' })
say(d.status === 0 ? `  Selesai. Buka https://${site}/#/pons/desk\n` : '  Pemasangan ulang gagal. Kodenya sudah tersimpan dan aktif pada pemasangan berikutnya.\n')
