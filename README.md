# env-redact-cli

Redact secret-looking values in `.env` files and JSON or JSONL dumps before you paste them into a ticket.

```sh
node --experimental-strip-types src/cli.ts .env --keys TOKEN,SECRET
```

```text
DATABASE_URL=postgres://local/app
TOKEN=[redacted]
SECRET=[redacted]
HOST=localhost
```

## How it works

The CLI reads one file (or `-` for stdin), picks a format from the extension, and rewrites only the values whose key matches one of the configured fragments. Matching is case-insensitive and accepts exact names, `_`-suffixed names and substrings, so `GITHUB_TOKEN` is caught by `token`.

- `.env` input keeps comments, blank lines, quoting and `export` prefixes.
- `.json` input is walked recursively; nested objects and arrays are all visited.
- `.jsonl` and `.ndjson` input is processed one record per line so large dumps stream through memory once.

## Options

| flag | default | meaning |
| --- | --- | --- |
| `--keys LIST` | token, secret, password, apikey, ... | comma separated key fragments |
| `--mask TEXT` | `[redacted]` | replacement marker |
| `--keep-prefix N` | `0` | keep the first N characters of a value |
| `--format NAME` | from extension | `env`, `json` or `jsonl` |
| `--check` | off | exit `1` when something was redacted |

Exit codes: `0` clean run, `1` hits under `--check`, `2` bad usage or unparsable input.

## Output format

Standard output carries the redacted document and nothing else. For JSONL the record order is preserved; a malformed line is echoed unchanged and reported as `line N: invalid JSON` with exit code `2`.

## Project layout

```text
src/redact.ts   key matching, masking, env and JSON passes
src/jsonl.ts    line oriented JSONL wrapper
src/cli.ts      argument parsing and the run() entry point
tests/          node:test suite for both passes
```

## Development and tests

```sh
node --experimental-strip-types --test tests/*.test.ts
```

There are no runtime dependencies; Node 22 built-ins only.

## Limitations

The redactor is pattern based, so a secret stored under an unrelated key is left alone. Numeric and boolean values under a matching key are replaced wholesale by the mask. MIT licensed, see `LICENSE`.
