/** Local UI separation, not a server authorization boundary. Guest keeps legacy keys. */
export function scopedStorageKey(key: string, account: string | null = null): string {
  return account === null ? `dmusic:${key}` : `dmusic:account:${encodeURIComponent(account)}:${key}`;
}
