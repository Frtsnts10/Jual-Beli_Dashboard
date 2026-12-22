/** `path` if it stays on this site, else `fallback`. Parsed like the browser does, so "/\\evil.com" is caught too. */
export function safePath(path: string, fallback: string): string {
  try {
    return path.startsWith("/") && new URL(path, "http://self.invalid").origin === "http://self.invalid" ? path : fallback;
  } catch {
    return fallback;
  }
}
