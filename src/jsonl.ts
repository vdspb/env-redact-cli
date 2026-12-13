import { redactValue, type RedactOptions } from "./redact.ts";

export interface JsonlResult {
  output: string;
  hits: number;
  errors: string[];
}

// One record per line keeps large dumps streaming through memory once.
export function redactJsonl(text: string, options: RedactOptions): JsonlResult {
  const errors: string[] = [];
  const lines: string[] = [];
  let hits = 0;
  text.split("\n").forEach((line, index) => {
    if (line.trim().length === 0) {
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(line) as unknown;
    } catch {
      errors.push(`line ${index + 1}: invalid JSON`);
      lines.push(line);
      return;
    }
    const redacted = redactValue(parsed, options);
    if (JSON.stringify(redacted) !== JSON.stringify(parsed)) {
      hits += 1;
    }
    lines.push(JSON.stringify(redacted));
  });
  return { output: lines.length > 0 ? `${lines.join("\n")}\n` : "", hits, errors };
}
