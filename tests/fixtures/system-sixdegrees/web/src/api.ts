const base: string = import.meta.env.VITE_API_URL ?? ''

async function getJSON<T>(path: string): Promise<T> {
  const res = await fetch(base + path)
  return (await res.json()) as T
}

export const search = (q: string) => getJSON(`/api/search?q=${q}`)

export function openSearch(origin: string) {
  return new WebSocket(`${origin}/api/ws`)
}
