#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { redactJsonl } from "./jsonl.ts";
import { defaultOptions, parseKeyList, redactEnvText, redactJsonText } from "./redact.ts";

const HELP = [
  "usage: env-redact <file|-> [options]",
  "",
  "options:",
  "  --keys LIST        comma separated key fragments to redact",
  "  --mask TEXT        replacement marker (default: [redacted])",
  "  --keep-prefix N    keep the first N characters of each value",
  "  --format FORMAT    env, json or jsonl (default: from file extension)",
  "  --check            exit 1 when anything was redacted",
  "  -h, --help         show this text",
].join("\n");

export interface Io {
  read: (file: string) => string;
  write: (text: string) => void;
}

export interface CliArgs {
  file: string;
  keys?: string;
  mask: string;
  keepPrefix: number;
  format: string;
  check: boolean;
  help: boolean;
}

export function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { file: "", mask: "[redacted]", keepPrefix: 0, format: "auto", check: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (current === "-h" || current === "--help") {
      args.help = true;
    } else if (current === "--check") {
      args.check = true;
    } else if (current === "--keys") {
      args.keys = argv[(index += 1)];
    } else if (current === "--mask") {
      args.mask = argv[(index += 1)] ?? args.mask;
    } else if (current === "--keep-prefix") {
      const parsed = Number.parseInt(argv[(index += 1)] ?? "0", 10);
      args.keepPrefix = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } else if (current === "--format") {
      args.format = argv[(index += 1)] ?? args.format;
    } else if (current.startsWith("-") && current !== "-") {
      throw new Error(`unknown flag: ${current}`);
    } else if (args.file.length === 0) {
      args.file = current;
    } else {
      throw new Error(`unexpected argument: ${current}`);
    }
  }
  return args;
}

export function detectFormat(file: string, explicit: string): string {
  if (explicit !== "auto") {
    return explicit;
  }
  const lowered = file.toLowerCase();
  if (lowered.endsWith(".jsonl") || lowered.endsWith(".ndjson")) {
    return "jsonl";
  }
  if (lowered.endsWith(".json")) {
    return "json";
  }
  return "env";
}

export function readInput(file: string): string {
  if (file === "-") {
    return readFileSync(0, "utf8");
  }
  return readFileSync(file, "utf8");
}

export function run(argv: string[], io: Io): number {
  let parsed: CliArgs;
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    io.write(`${(error as Error).message}\n`);
    return 2;
  }
  if (parsed.help) {
    io.write(`${HELP}\n`);
    return 0;
  }
  if (parsed.file.length === 0) {
    io.write("missing input file\n");
    return 2;
  }
  let text: string;
  try {
    text = io.read(parsed.file);
  } catch {
    io.write(`cannot read ${parsed.file}\n`);
    return 2;
  }
  const options = defaultOptions({
    keys: parseKeyList(parsed.keys),
    mask: parsed.mask,
    keepPrefix: parsed.keepPrefix,
  });
  const format = detectFormat(parsed.file, parsed.format);
  try {
    if (format === "json") {
      const output = redactJsonText(text, options);
      io.write(output.endsWith("\n") ? output : `${output}\n`);
      return 0;
    }
    if (format === "jsonl") {
      const result = redactJsonl(text, options);
      io.write(result.output);
      for (const message of result.errors) {
        io.write(`${message}\n`);
      }
      if (result.errors.length > 0) {
        return 2;
      }
      return parsed.check && result.hits > 0 ? 1 : 0;
    }
    const result = redactEnvText(text, options);
    io.write(result.output.endsWith("\n") ? result.output : `${result.output}\n`);
    return parsed.check && result.hits > 0 ? 1 : 0;
  } catch (error) {
    io.write(`${(error as Error).message}\n`);
    return 2;
  }
}

const invokedDirectly = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  process.exitCode = run(process.argv.slice(2), { read: readInput, write: (text) => process.stdout.write(text) });
}
