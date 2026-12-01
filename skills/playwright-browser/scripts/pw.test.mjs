import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { prepare } from "./pw.mjs";
import { runPlaywrightCli } from "pi-playwright/skills/playwright-browser/scripts/lib/runtime.js";

test("open pins Chrome and the checked-in config, preserving sessions and headed mode", () => {
  const result = prepare(["-s", "test", "open", "about:blank", "--headed"], {});
  assert.deepEqual(result.args.slice(0, 5), ["-s", "test", "open", "about:blank", "--headed"]);
  assert.match(result.args[5], /^--config=.*\/cli\.config\.json$/);
  assert.equal(result.args[6], "--browser=chrome");
  const config = JSON.parse(readFileSync(result.args[5].slice(9), "utf8"));
  assert.equal(config.browser.isolated, true);
  assert.equal(config.browser.launchOptions.channel, "chrome");
  assert.equal(config.browser.launchOptions.chromiumSandbox, true);
  assert.equal(config.allowUnrestrictedFileAccess, false);
});

test("clears inherited MCP overrides, forces sandbox and isolation", () => {
  const result = prepare(["open"], {
    PATH: "/bin", PI_PLAYWRIGHT_BROWSER: "chromium",
    PLAYWRIGHT_MCP_SANDBOX: "false", PLAYWRIGHT_MCP_ISOLATED: "false",
    PLAYWRIGHT_MCP_CDP_ENDPOINT: "http://localhost:9222",
    PLAYWRIGHT_MCP_STORAGE_STATE: "personal-cookies.json",
    PLAYWRIGHT_MCP_EXECUTABLE_PATH: "/old/chromium",
  });
  assert.equal(result.env.PATH, "/bin");
  assert.equal(result.env.PI_PLAYWRIGHT_BROWSER, "chrome");
  assert.equal(result.env.PLAYWRIGHT_MCP_SANDBOX, "true");
  assert.equal(result.env.PLAYWRIGHT_MCP_ISOLATED, "true");
  assert.equal(result.env.PLAYWRIGHT_MCP_CDP_ENDPOINT, undefined);
  assert.equal(result.env.PLAYWRIGHT_MCP_STORAGE_STATE, undefined);
  assert.equal(result.env.PLAYWRIGHT_MCP_EXECUTABLE_PATH, undefined);
});

test("rejects launch overrides and existing-browser attachment", () => {
  for (const flag of ["--browser", "--config", "--profile", "--persistent", "--extension", "--cdp", "--endpoint", "--no-sandbox"]) {
    assert.throws(() => prepare(["open", `${flag}=value`]), /override disabled/);
    assert.throws(() => prepare(["open", flag, "value"]), /override disabled/);
  }
  assert.throws(() => prepare(["-s", "test", "attach"]), /Attaching/);
});

test("ordinary commands are preserved without extra launch arguments", () => {
  for (const args of [["snapshot"], ["-s=test", "close"], ["--help"], ["fill", "e1", "hello"]]) {
    assert.deepEqual(prepare(args, {}).args, args);
  }
});

test("upstream runtime passes the hardened arguments and environment to the CLI", () => {
  const prepared = prepare(["-s=unit-test", "open", "about:blank"], process.env);
  let called = false;
  const code = runPlaywrightCli(prepared.args, {
    env: prepared.env,
    spawn(binary, args, options) {
      called = true;
      assert.equal(binary, process.execPath);
      assert.match(args[0], /playwright-cli\.js$/);
      assert.equal(args.filter((arg) => arg.startsWith("--browser=")).length, 1);
      assert.ok(args.includes("--browser=chrome"));
      assert.equal(options.env.PLAYWRIGHT_MCP_SANDBOX, "true");
      assert.equal(options.env.PLAYWRIGHT_MCP_ISOLATED, "true");
      return { status: 0 };
    },
  });
  assert.equal(called, true);
  assert.equal(code, 0);
});
