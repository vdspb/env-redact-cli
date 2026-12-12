// Redaction helpers for .env files and JSON or JSONL dumps.
//
// Everything is plain TypeScript over built-in modules so the CLI can run with
// `node --experimental-strip-types` and no install step.

export const DEFAULT_MASK = "[redacted]";

export const DEFAULT_KEYS: readonly string[] = [
  "token",
  "secret",
  "password",
  "passwd",
  "apikey",
  "api_key",
  "access_key",
  "private_key",
  "client_secret",
  "credential",
];

export interface RedactOptions {
  keys: readonly string[];
  mask: string;
  keepPrefix: number;
}

export function defaultOptions(overrides: Partial<RedactOptions> = {}): RedactOptions {
  return { keys: DEFAULT_KEYS, mask: DEFAULT_MASK, keepPrefix: 0, ...overrides };
}

export function parseKeyList(raw: string | undefined): string[] {
  if (raw === undefined) {
    return [...DEFAULT_KEYS];
  }
  const parsed = raw
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length > 0);
  return parsed.length > 0 ? parsed : [...DEFAULT_KEYS];
}

export function isSecretKey(key: string, keys: readonly string[]): boolean {
  const lowered = key.trim().toLowerCase();
  if (lowered.length === 0) {
    return false;
  }
  return keys.some((needle) => lowered === needle || lowered.endsWith(`_${needle}`) || lowered.includes(needle));
}

export function maskValue(value: string, options: RedactOptions): string {
  if (value.length === 0) {
    return value;
  }
  const prefixLength = Math.min(options.keepPrefix, Math.max(value.length - 1, 0));
  return `${value.slice(0, prefixLength)}${options.mask}`;
}

function maskSecret(value: unknown, options: RedactOptions): unknown {
  if (typeof value === "string") {
    return maskValue(value, options);
  }
  if (value === null || value === undefined) {
    return value;
  }
  return options.mask;
}

export function redactValue(value: unknown, options: RedactOptions): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, options));
  }
  if (value !== null && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      output[key] = isSecretKey(key, options.keys) ? maskSecret(item, options) : redactValue(item, options);
    }
    return output;
  }
  return value;
}

export interface TextResult {
  output: string;
  hits: number;
}

function stripQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2) {
    const quote = trimmed[0];
    if ((quote === '"' || quote === "'") && trimmed.endsWith(quote)) {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

export function redactEnvText(text: string, options: RedactOptions): TextResult {
  let hits = 0;
  const output = text.split("\n").map((line) => {
    const trimmed = line.trimStart();
    if (trimmed.length === 0 || trimmed.startsWith("#")) {
      return line;
    }
    const exportAt = line.indexOf("export ");
    const body = exportAt >= 0 ? line.slice(exportAt + "export ".length) : line;
    const separator = body.indexOf("=");
    if (separator < 0) {
      return line;
    }
    const key = body.slice(0, separator).trim();
    const rawValue = body.slice(separator + 1);
    const value = stripQuotes(rawValue);
    if (value.length === 0 || !isSecretKey(key, options.keys)) {
      return line;
    }
    hits += 1;
    const masked = maskValue(value, options);
    const quote = rawValue.trim()[0];
    const wrapped = quote === '"' || quote === "'" ? `${quote}${masked}${quote}` : masked;
    return `${line.slice(0, line.length - body.length)}${body.slice(0, separator + 1)}${wrapped}`;
  });
  return { output: output.join("\n"), hits };
}

export function redactJsonText(text: string, options: RedactOptions): string {
  const parsed = JSON.parse(text) as unknown;
  return JSON.stringify(redactValue(parsed, options), null, 2);
}
