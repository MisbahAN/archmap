import { chmod, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { Provider } from './providers/index.js'

const KEY_ENV = { claude: 'ANTHROPIC_API_KEY', openai: 'OPENAI_API_KEY' } as const
type KeyedProvider = keyof typeof KEY_ENV

type KeyFile = Partial<Record<KeyedProvider, string>>

export const defaultConfigPath = () => path.join(os.homedir(), '.archmap', 'config.json')

export const needsKey = (provider: Provider): provider is KeyedProvider =>
  Object.hasOwn(KEY_ENV, provider)

async function readKeyFile(file: string): Promise<KeyFile> {
  const info = await stat(file).catch(() => null)
  if (!info) return {}
  // Windows has no Unix permission bits to check.
  if (process.platform !== 'win32' && info.mode & 0o077)
    throw new Error(`${file} can be read by other users; run: chmod 600 ${file}`)
  return JSON.parse(await readFile(file, 'utf8')) as KeyFile
}

/** The environment wins over the config file. Returns undefined when no key is set. */
export async function readKey(
  provider: KeyedProvider,
  file = defaultConfigPath(),
): Promise<string | undefined> {
  return process.env[KEY_ENV[provider]] || (await readKeyFile(file))[provider]
}

export async function requireKey(provider: KeyedProvider, file?: string): Promise<string> {
  const key = await readKey(provider, file)
  if (!key)
    throw new Error(
      `no API key for ${provider}; set ${KEY_ENV[provider]} or run: archmap config set-key ${provider}`,
    )
  return key
}

export async function saveKey(
  provider: KeyedProvider,
  key: string,
  file = defaultConfigPath(),
): Promise<void> {
  const keys = { ...(await readKeyFile(file)), [provider]: key }
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 })
  await writeFile(file, `${JSON.stringify(keys, null, 2)}\n`, { mode: 0o600 })
  await chmod(file, 0o600)
}
