export const PROVIDERS = ['claude', 'openai', 'ollama'] as const
export type Provider = (typeof PROVIDERS)[number]

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface ModelConfig {
  provider: Provider
  model?: string
  /** Not needed for Ollama. */
  apiKey?: string
}

const DEFAULT_MODEL = { claude: 'claude-sonnet-5-6', openai: 'gpt-6.2-sol' }
// shortcut: Ollama is only reached on its default local address; add a host option when someone needs a remote one.
const OLLAMA_URL = 'http://localhost:11434'

function errorText(body: string): string {
  try {
    const { error } = JSON.parse(body) as { error?: string | { message?: string } }
    if (typeof error === 'string') return error
    if (error?.message) return error.message
  } catch {}
  return body.slice(0, 200)
}

async function request(url: string, init: RequestInit): Promise<unknown> {
  const host = new URL(url).host
  const response = await fetch(url, init).catch(() => {
    throw new Error(`could not reach ${host}`)
  })
  const body = await response.text()
  if (!response.ok) throw new Error(`${host} answered ${response.status}: ${errorText(body)}`)
  return JSON.parse(body)
}

const post = (url: string, headers: Record<string, string>, body: unknown) =>
  request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })

async function ollamaModel(): Promise<string> {
  const tags = (await request(`${OLLAMA_URL}/api/tags`, {})) as { models?: { name: string }[] }
  const first = tags.models?.[0]?.name
  if (!first) throw new Error('Ollama has no models installed; run "ollama pull <model>" first')
  return first
}

/** The model a request will use, so callers can show the real name. */
export async function resolveModel({ provider, model }: ModelConfig): Promise<string> {
  if (model) return model
  return provider === 'ollama' ? ollamaModel() : DEFAULT_MODEL[provider]
}

/** Sends one conversation to the chosen provider and returns the reply text. */
export async function askModel(
  config: ModelConfig,
  system: string,
  messages: ChatMessage[],
): Promise<string> {
  const { provider, apiKey } = config
  if (provider !== 'ollama' && !apiKey) throw new Error(`no API key for ${provider}`)

  if (provider === 'claude') {
    const reply = (await post(
      'https://api.anthropic.com/v1/messages',
      { 'x-api-key': apiKey ?? '', 'anthropic-version': '2023-06-01' },
      { model: await resolveModel(config), max_tokens: 2048, system, messages },
    )) as { content: { type: string; text?: string }[] }
    return reply.content.map((block) => block.text ?? '').join('')
  }

  const withSystem = [{ role: 'system', content: system }, ...messages]
  if (provider === 'openai') {
    const reply = (await post(
      'https://api.openai.com/v1/chat/completions',
      { authorization: `Bearer ${apiKey}` },
      { model: await resolveModel(config), messages: withSystem },
    )) as { choices: { message: { content: string | null } }[] }
    return reply.choices[0]?.message.content ?? ''
  }

  const reply = (await post(
    `${OLLAMA_URL}/api/chat`,
    {},
    { model: await resolveModel(config), stream: false, messages: withSystem },
  )) as { message: { content: string } }
  return reply.message.content
}
