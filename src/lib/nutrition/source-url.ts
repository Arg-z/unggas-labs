const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

/**
 * Validates a scientific source URL. Plain citations and DOIs are not URLs and
 * must be stored as text, not passed through this function.
 */
export function normalizeSourceUrl(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== "string") throw new Error("Source URL must be a string.");
  const raw = value.trim();
  if (!raw) return undefined;
  if (CONTROL_CHARACTERS.test(raw)) throw new Error("Source URL contains control characters.");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Source URL is malformed.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Source URL must use http or https.");
  }
  if (url.username || url.password) throw new Error("Source URL must not contain credentials.");
  return url.toString();
}

export function sanitizeSourceUrl(value: unknown): string | undefined {
  try {
    return normalizeSourceUrl(value);
  } catch {
    return undefined;
  }
}
