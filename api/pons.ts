/** Whether Pons takes launches right now, and what a launch may be paired with. Public, no key. */
import { no, reply } from '../src/server/guard.js'
import { pons } from '../src/server/pons.js'

export async function GET(): Promise<Response> {
  try {
    const [s, q] = await Promise.all([pons('/status'), pons('/quote-assets')])
    if (s.status !== 200) return no('Pons did not answer.', 502)
    return reply({ open: !!s.json.accepting_launches && !s.json.sponsor_paused, gas: Number(s.json.gas_price_gwei) || null, waiting: s.json.queue_length ?? null, quotes: (q.json?.quote_assets ?? []).slice(0, 150).map((a: any) => ({ address: String(a.pair_token), symbol: String(a.symbol).slice(0, 12), name: String(a.name).slice(0, 60) })) }, 200, 60)
  } catch { return no('Pons could not be reached.', 502) }
}
