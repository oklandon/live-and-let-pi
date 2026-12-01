#!/usr/bin/env node
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  detectCliCommand,
  runPlaywrightCli,
} from "pi-playwright/skills/playwright-browser/scripts/lib/runtime.js";

const configPath = fileURLToPath(new URL("../cli.config.json", import.meta.url));
const blockedFlags = new Set([
  "--browser", "--config", "--profile", "--persistent", "--extension",
  "--cdp", "--endpoint", "--no-sandbox",
]);

// Guardrails for this browsing workflow, NOT a security boundary against an
// agent with shell access. Project test runners do not use this wrapper.
export function prepare(args, env = process.env) {
  if (detectCliCommand(args) === "attach") {
    throw new Error("Attaching to existing browsers is disabled; use open for a disposable Chrome profile.");
  }
  for (const arg of args) {
    if (blockedFlags.has(arg.split("=")[0])) {
      throw new Error(`Browser/profile/config override disabled for agent browsing: ${arg}`);
    }
  }
  const safeEnv = { ...env, PI_PLAYWRIGHT_BROWSER: "chrome" };
  // Do not inherit CDP endpoints, auth state, custom executables, init scripts,
  // or weaker launch options from another MCP/browser workflow. Undefined
  // also removes these keys after the upstream runtime merges process.env.
  for (const key of Object.keys(env)) {
    if (key.startsWith("PLAYWRIGHT_MCP_")) safeEnv[key] = undefined;
  }
  safeEnv.PLAYWRIGHT_MCP_SANDBOX = "true";
  safeEnv.PLAYWRIGHT_MCP_ISOLATED = "true";
  return {
    args: detectCliCommand(args) === "open"
      ? [...args, `--config=${configPath}`, "--browser=chrome"]
      : [...args],
    env: safeEnv,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const prepared = prepare(process.argv.slice(2));
    process.exitCode = runPlaywrightCli(prepared.args, { env: prepared.env });
  } catch (error) {
    console.error(`pi browser: ${error.message}`);
    process.exitCode = 1;
  }
}
