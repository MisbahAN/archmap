import { chmod, mkdtemp, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { summaryHtml } from '../renderers/html.js'
import { readKey, saveKey } from './keys.js'
import { askModel } from './providers/index.js'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

function stubFetch(...replies: unknown[]) {
  const fetchMock = vi.fn()
  for (const reply of replies) fetchMock.mockResolvedValueOnce(Response.json(reply))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const configFile = async () =>
  path.join(await mkdtemp(path.join(os.tmpdir(), 'archmap-')), 'config.json')

describe('keys', () => {
  it('prefers the environment, then the config file, and keeps other keys on save', async () => {
    const file = await configFile()
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    await saveKey('claude', 'from-file', file)
    await saveKey('openai', 'other', file)
    expect(await readKey('claude', file)).toBe('from-file')
    vi.stubEnv('ANTHROPIC_API_KEY', 'from-env')
    expect(await readKey('claude', file)).toBe('from-env')
  })

  it.skipIf(process.platform === 'win32')(
    'writes mode 600 and refuses a file others can read',
    async () => {
      const file = await configFile()
      await saveKey('claude', 'secret', file)
      expect((await stat(file)).mode & 0o777).toBe(0o600)
      await chmod(file, 0o644)
      vi.stubEnv('ANTHROPIC_API_KEY', '')
      await expect(readKey('claude', file)).rejects.toThrow('chmod 600')
    },
  )
})

describe('askModel', () => {
  it('sends Claude the key in a header and returns the text', async () => {
    const fetchMock = stubFetch({ content: [{ type: 'text', text: 'hello' }] })
    const reply = await askModel({ provider: 'claude', apiKey: 'k1' }, 'sys', [
      { role: 'user', content: 'hi' },
    ])
    expect(reply).toBe('hello')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('k1')
    expect(JSON.parse(init.body as string).system).toBe('sys')
  })

  it('sends OpenAI the system prompt as a message', async () => {
    const fetchMock = stubFetch({ choices: [{ message: { content: 'yo' } }] })
    expect(await askModel({ provider: 'openai', apiKey: 'k2' }, 'sys', [])).toBe('yo')
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(init.body as string).messages[0]).toEqual({ role: 'system', content: 'sys' })
  })

  it('uses the first installed Ollama model and needs no key', async () => {
    const fetchMock = stubFetch({ models: [{ name: 'llama3' }] }, { message: { content: 'local' } })
    expect(await askModel({ provider: 'ollama' }, 'sys', [])).toBe('local')
    const [, init] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(JSON.parse(init.body as string).model).toBe('llama3')
  })

  it('reports the provider error without the key', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ error: { message: 'bad key' } }, { status: 401 })),
    )
    const error = await askModel({ provider: 'claude', apiKey: 'sk-secret' }, 's', []).catch(
      (e) => e,
    )
    expect(error.message).toBe('api.anthropic.com answered 401: bad key')
  })
})

describe('summaryHtml', () => {
  it('escapes first, then renders bold, code and lists', () => {
    const html = summaryHtml('**API** in `a<b>.ts`\n- one\n- two\n<script>')
    expect(html).toBe(
      '<p><b>API</b> in <code>a&#60;b&#62;.ts</code></p><ul><li>one</li><li>two</li></ul><p>&#60;script&#62;</p>',
    )
  })
})
