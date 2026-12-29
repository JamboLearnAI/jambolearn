export type ModelSpec = { id: string; name: string; params: string; bytes: number; url: string; blurb: string; license: string }
const hf = (repo: string, file: string) => `https://huggingface.co/${repo}/resolve/main/${file}`

export const MODELS: ModelSpec[] = [
  { id: 'smol-135', name: 'SmolLM2 135M', params: '135M', bytes: 144811360, url: hf('bartowski/SmolLM2-135M-Instruct-GGUF', 'SmolLM2-135M-Instruct-Q8_0.gguf'), blurb: 'Small and quick. Gets plenty wrong, so there is a lot to teach.', license: 'Apache 2.0' },
  { id: 'smol-360', name: 'SmolLM2 360M', params: '360M', bytes: 386405280, url: hf('bartowski/SmolLM2-360M-Instruct-GGUF', 'SmolLM2-360M-Instruct-Q8_0.gguf'), blurb: 'Better answers. Wants a computer with 8 GB of memory or more.', license: 'Apache 2.0' },
]
export const mb = (n: number) => `${Math.round(n / 1e6)} MB`
