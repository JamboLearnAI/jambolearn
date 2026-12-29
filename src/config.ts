/** Everything about the project that is a fact and not code. Empty values are never shown as if they existed. */
export const SITE = {
  name: 'JamboLearn',
  links: { x: 'https://x.com/JamboLearnAI', telegram: '', github: 'https://github.com/JamboLearnAI' },
  /**
   * Project ID from dashboard.reown.com. It is meant to be public, so it may stay in the code.
   * While it is empty, the site explains how to open it inside Robinhood Wallet instead of showing a code to scan.
   */
  walletConnect: '',
  /** Launched on Pons on 29 December 2026, Robinhood Chain. If `address` were empty, the site would say that no token exists. */
  token: { symbol: '$JAMBO', address: '0x48e1d2a19e8aed9c706a246b47b6b7ff62fcae25', explorer: 'https://robinhoodchain.blockscout.com/token/0x48e1d2a19e8aed9c706a246b47b6b7ff62fcae25', buy: 'https://ponsfamily.com/launchpad/0x48e1d2a19e8aed9c706a246b47b6b7ff62fcae25' },
}
