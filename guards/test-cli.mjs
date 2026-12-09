import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { initProject } from "../cli.mjs";

function makeTempDir(files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-cli-test-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, "utf8");
  }
  return dir;
}

test("initProject safely upgrades a naked Python repo and boosts health score", () => {
  const dir = makeTempDir({
    "app.py": "def calc(cents: int) -> float:\n    return cents / 100.0\n",
  });
  try {
    const res = initProject(dir);
    assert.deepEqual(res.targetLangs, ["python"]);
    assert.ok(res.afterScore > res.beforeScore, `Expected score jump: ${res.beforeScore} -> ${res.afterScore}`);
    assert.ok(fs.existsSync(path.join(dir, "AGENTS.md")));
    assert.ok(fs.existsSync(path.join(dir, "pyproject.toml")));
    assert.ok(fs.existsSync(path.join(dir, ".githooks", "pre-commit")));
    assert.ok(fs.existsSync(path.join(dir, ".ai-guardrails", "ai-readiness-audit.mjs")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("initProject NEVER overwrites user's existing tsconfig.json or AGENTS.md", () => {
  const origTsconfig = '{"compilerOptions":{"strict":false}}\n';
  const origAgents = "# My Custom Team Rules\n";
  const dir = makeTempDir({
    "tsconfig.json": origTsconfig,
    "AGENTS.md": origAgents,
    "src/index.ts": "export const ok: number = 1;\n",
  });
  try {
    const res = initProject(dir);
    assert.equal(fs.readFileSync(path.join(dir, "tsconfig.json"), "utf8"), origTsconfig);
    assert.equal(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), origAgents);
    assert.ok(fs.existsSync(path.join(dir, "tsconfig.guardrail-suggested.json")));
    assert.ok(fs.existsSync(path.join(dir, "AGENTS.guardrail-suggested.md")));
    assert.ok(res.ops.some((o) => o.status === "suggested"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("initProject --dry-run writes zero files to disk", () => {
  const dir = makeTempDir({
    "Program.cs": "public record Money(int Cents);\n",
  });
  try {
    const res = initProject(dir, { dryRun: true });
    assert.deepEqual(res.targetLangs, ["csharp"]);
    assert.equal(fs.existsSync(path.join(dir, "AGENTS.md")), false);
    assert.equal(fs.existsSync(path.join(dir, "Directory.Build.props")), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("initProject activates git core.hooksPath when target is a Git repository", () => {
  const dir = makeTempDir({
    "src/Main.java": "public record OrderAmount(int cents, String currency) {}\n",
  });
  try {
    const g = spawnSync("git", ["init"], { cwd: dir, encoding: "utf8" });
    assert.equal(g.status, 0);
    const res = initProject(dir, { lang: "java" });
    assert.equal(res.gitHookActivated, true);
    const cfg = spawnSync("git", ["config", "--get", "core.hooksPath"], { cwd: dir, encoding: "utf8" });
    assert.equal(cfg.stdout.trim(), ".githooks");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
