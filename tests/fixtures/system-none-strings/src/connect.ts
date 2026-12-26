// Builds text for a docs page. Nothing here connects.
export function connectionStrings(user: string, host: string) {
  const uri = `postgresql://${user}@${host}:5432/postgres`
  return { uri }
}
