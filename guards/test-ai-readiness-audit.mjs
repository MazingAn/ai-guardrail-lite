import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { auditRepository } from "./ai-readiness-audit.mjs";

function makeTempRepo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-audit-test-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, "utf8");
  }
  return dir;
}

test("scores a well-guarded TypeScript project >= 90", () => {
  const dir = makeTempRepo({
    "AGENTS.md": "# rules",
    ".gitignore": "node_modules/\n",
    ".githooks/pre-commit": "#!/bin/sh\n",
    "tsconfig.json": JSON.stringify({
      compilerOptions: { strict: true, noUncheckedIndexedAccess: true },
    }),
    "src/order.ts": "export interface Order { id: string; cents: number; }\nexport function getYuan(o: Order): number { return o.cents / 100; }\n",
  });
  try {
    const res = auditRepository(dir);
    assert.ok(res.totalScore >= 95, `Expected >=95, got ${res.totalScore}`);
    assert.deepEqual(res.detectedStacks, ["TypeScript"]);
    assert.equal(res.dimensions.compilerFirewall.score, 45);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("catches naked JS, missing AGENTS.md, backup folder, and .env leak", () => {
  const dir = makeTempRepo({
    "index.js": "function run(x) { return x.amount / 100; }\n",
    "src_bak/old.js": "console.log('old');\n",
    ".env": "SECRET_KEY=123456\n",
  });
  try {
    const res = auditRepository(dir);
    assert.ok(res.totalScore < 45, `Expected low score <45, got ${res.totalScore}`);
    assert.ok(res.dimensions.contractBaseline.score === 0);
    assert.ok(res.dimensions.repoHygiene.findings.length >= 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("catches explicit any and @ts-ignore in TypeScript", () => {
  const dir = makeTempRepo({
    "AGENTS.md": "# rules",
    ".gitignore": "dist/\n",
    "tsconfig.json": '{ "compilerOptions": { "strict": false } }',
    "src/bad.ts": [
      "export function parse(x: any): any {",
      "  // @ts-ignore",
      "  return (x as any).price;",
      "}",
    ].join("\n"),
  });
  try {
    const res = auditRepository(dir);
    const tsAudit = res.dimensions.compilerFirewall.perLang[0];
    assert.equal(tsAudit.details.strictTs, false);
    assert.ok(tsAudit.details.anyCount >= 2);
    assert.equal(tsAudit.details.tsIgnoreCount, 1);
    assert.ok(res.dimensions.compilerFirewall.score < 20);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("distinguishes naked Python vs Pydantic + mypy strict Python", () => {
  const naked = makeTempRepo({
    "app.py": "def calc(ticket):\n    return ticket.amount // 100\n",
  });
  const guarded = makeTempRepo({
    "AGENTS.md": "# rules",
    ".gitignore": "__pycache__/\n",
    ".githooks/pre-commit": "#!/bin/sh\n",
    "pyproject.toml": "[tool.mypy]\nstrict = true\n[project]\ndependencies = ['pydantic>=2.0']\n",
    "app.py": "from pydantic import BaseModel\ndef calc(cents: int) -> float:\n    return cents / 100.0\n",
  });
  try {
    const rNaked = auditRepository(naked);
    const rGuarded = auditRepository(guarded);
    assert.ok(rNaked.dimensions.compilerFirewall.score <= 10, `Naked py score=${rNaked.dimensions.compilerFirewall.score}`);
    assert.equal(rGuarded.dimensions.compilerFirewall.score, 45);
    assert.ok(rGuarded.totalScore >= 95);
  } finally {
    fs.rmSync(naked, { recursive: true, force: true });
    fs.rmSync(guarded, { recursive: true, force: true });
  }
});

test("audits C# Directory.Build.props and Java ArchUnit projects accurately", () => {
  const csDir = makeTempRepo({
    "AGENTS.md": "# rules",
    ".gitignore": "bin/\nobj/\n",
    ".githooks/pre-commit": "#!/bin/sh\n",
    "Directory.Build.props": "<Project><PropertyGroup><Nullable>enable</Nullable><TreatWarningsAsErrors>true</TreatWarningsAsErrors></PropertyGroup></Project>",
    "App.csproj": "<Project><ItemGroup><PackageReference Include='NetArchTest.Rules' Version='1.3.2' /></ItemGroup></Project>",
    "Program.cs": "public record OrderAmount(int Cents, string Currency);\n",
  });
  const javaDir = makeTempRepo({
    "AGENTS.md": "# rules",
    ".gitignore": "target/\n",
    ".githooks/pre-commit": "#!/bin/sh\n",
    "pom.xml": "<project><properties><maven.compiler.release>21</maven.compiler.release></properties><dependencies><dependency><artifactId>archunit-junit5</artifactId></dependency></dependencies></project>",
    "src/Main.java": "public record OrderAmount(int cents, String currency) {}\n",
  });
  try {
    assert.equal(auditRepository(csDir).totalScore, 100);
    assert.equal(auditRepository(javaDir).totalScore, 100);
  } finally {
    fs.rmSync(csDir, { recursive: true, force: true });
    fs.rmSync(javaDir, { recursive: true, force: true });
  }
});

test("penalizes anti-cheat CJK regex inside business code", () => {
  const dir = makeTempRepo({
    "AGENTS.md": "# rules",
    ".gitignore": "node_modules/\n",
    "tsconfig.json": '{ "compilerOptions": { "strict": true, "noUncheckedIndexedAccess": true } }',
    "src/router.ts": 'export function isUrgent(text: string): boolean { return /加急|紧急/.test(text); }\n',
  });
  try {
    const res = auditRepository(dir);
    assert.ok(res.dimensions.antiCheat.violations >= 1);
    assert.ok(res.dimensions.antiCheat.score < 15);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
