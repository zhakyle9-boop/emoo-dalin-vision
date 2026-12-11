/** The offline edition embeds the same files as data URLs before React starts. */
declare global {
  interface Window {
    dalinDemoAssets?: Readonly<Record<string, string>>
  }
}

export function assetUrl(path: string): string {
  return window.dalinDemoAssets?.[path] ?? path
}
