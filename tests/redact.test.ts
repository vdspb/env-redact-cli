import assert from "node:assert/strict";
import test from "node:test";

import { redactJsonl } from "../src/jsonl.ts";
import {
  defaultOptions,
  isSecretKey,
  maskValue,
  parseKeyList,
  redactEnvText,
  redactJsonText,
  redactValue,
} from "../src/redact.ts";

test("key list falls back to defaults", () => {
  assert.equal(parseKeyList(undefined).includes("token"), true);
  assert.equal(parseKeyList("  , ").includes("secret"), true);
  assert.deepEqual(parseKeyList("token, Secret"), ["token", "secret"]);
});

test("suffix and substring matches count as secrets", () => {
  const keys = parseKeyList("token,secret");
  assert.equal(isSecretKey("GITHUB_TOKEN", keys), true);
  assert.equal(isSecretKey("client_secret", keys), true);
  assert.equal(isSecretKey("HOST", keys), false);
});

test("mask keeps the requested prefix", () => {
  const options = defaultOptions({ mask: "***", keepPrefix: 2 });
  assert.equal(maskValue("supersecret", options), "su***");
});

test("env text is redacted without touching layout", () => {
  const text = ["# sample", "HOST=localhost", "export TOKEN=abc123", "PASSWORD='hunter2'"].join("\n");
  const result = redactEnvText(text, defaultOptions());
  assert.equal(result.hits, 2);
  assert.match(result.output, /HOST=localhost/);
  assert.match(result.output, /export TOKEN=\[redacted\]/);
  assert.match(result.output, /PASSWORD='\[redacted\]'/);
  assert.match(result.output, /# sample/);
});

test("nested objects are walked recursively", () => {
  const value = { service: { name: "api", api_key: "k-123" }, entries: [{ token: "t-1" }] };
  assert.deepEqual(redactValue(value, defaultOptions()), {
    service: { name: "api", api_key: "[redacted]" },
    entries: [{ token: "[redacted]" }],
  });
});

test("json text round trips through the redactor", () => {
  const text = JSON.stringify({ name: "demo", secret: "s3cr3t" });
  const parsed = JSON.parse(redactJsonText(text, defaultOptions())) as Record<string, unknown>;
  assert.equal(parsed.name, "demo");
  assert.equal(parsed.secret, "[redacted]");
});

test("jsonl lines are redacted one record at a time", () => {
  const text = ['{"token":"a"}', '{"name":"ok"}', ""].join("\n");
  const result = redactJsonl(text, defaultOptions());
  assert.equal(result.hits, 1);
  assert.equal(result.errors.length, 0);
  assert.equal(result.output.trimEnd().split("\n").length, 2);
  assert.match(result.output, /"name":"ok"/);
});

test("broken jsonl lines are reported with a position", () => {
  const result = redactJsonl('{"token":"a"}\nnot json\n', defaultOptions());
  assert.deepEqual(result.errors, ["line 2: invalid JSON"]);
  assert.match(result.output, /not json/);
});
