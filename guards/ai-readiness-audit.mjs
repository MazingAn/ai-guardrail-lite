#!/usr/bin/env node
/**
 * ai-readiness-audit.mjs — Zero-dependency 3-second AI Coding Readiness & Guardrail Auditor.
 *
 * Scans any local repository (Java / C# / TypeScript / JavaScript / Python / Go / Rust) and
 * produces a 0-100 "AI 防烂尾健康分" report covering 4 dimensions:
 *   A. AI Contract & Engineering Baseline (25 pts): AGENTS.md / .cursorrules, .gitignore, hooks/CI
 *   B. Compiler Firewall & Strong Typing  (45 pts): strict tsconfig / any / @ts-ignore, Python
 *      mypy+Pydantic+annotations, C# Nullable+WarnAsError+NetArchTest, Java 21+ArchUnit, Go/Rust
 *   C. Anti-Reward-Hacking Cleanliness    (15 pts): reuses anti-cheat-guard.mjs lexical scanner
 *   D. Repository Hygiene                 (15 pts): backup junk dirs (*_bak/*_v2), >5MB files, .env
 *
 * Usage:
 *   node guards/ai-readiness-audit.mjs [targetDir] [--min-score 75] [--format text|json]
 *
 * Brand: 老安的架构笔记 (MazingAn/ai-guardrail-lite) | License: MIT
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { scanPaths as scanAntiCheat } from "./anti-cheat-guard.mjs";

const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "target",
  "bin",
  "obj",
  "dist",
  "build",
  "out",
  ".next",
  ".nuxt",
  "__pycache__",
  ".venv",
  "venv",
  ".pytest_cache",
  ".mypy_cache",
  ".ruff_cache",
  ".gradle",
  "coverage",
  ".idea",
  ".vscode",
]);

const BACKUP_DIR_RE =
  /^(?:.+_(?:old|bak|backup|copy|tmp|temp|final|v\d+)|(?:windows|macos|linux|backup)-.+)$/i;

const ALLOWED_ENV = new Set([".env.example", ".env.sample", ".env.template", ".env.dist"]);
const KEY_EXTS = new Set([".pem", ".key", ".p12", ".pfx", ".jks", ".keystore"]);
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function readTextSafe(filePath) {
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return "";
  }
}

function walkRepo(rootDir) {
  const files = [];
  const backupDirs = [];
  const largeFiles = [];
  const envOrKeyFiles = [];

  function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      const rel = toPosix(path.relative(rootDir, full));
      if (entry.isDirectory()) {
        if (BACKUP_DIR_RE.test(entry.name)) {
          backupDirs.push(rel);
          continue;
        }
        if (SKIP_DIRS.has(entry.name)) {
          continue;
        }
        walk(full);
      } else if (entry.isFile()) {
        files.push({ full, rel, name: entry.name, ext: path.extname(entry.name).toLowerCase() });
        try {
          const st = fs.statSync(full);
          if (st.size > MAX_FILE_BYTES) {
            largeFiles.push({ rel, sizeMB: +(st.size / (1024 * 1024)).toFixed(2) });
          }
        } catch {
          // ignore stat failures
        }
        const lower = entry.name.toLowerCase();
        if ((lower === ".env" || lower.startsWith(".env.")) && !ALLOWED_ENV.has(lower)) {
          envOrKeyFiles.push(rel);
        } else if (KEY_EXTS.has(path.extname(lower))) {
          envOrKeyFiles.push(rel);
        }
      }
    }
  }

  walk(rootDir);
  return { files, backupDirs, largeFiles, envOrKeyFiles };
}

function stripJsonComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1")
    .replace(/,\s*([}\]])/g, "$1");
}

function auditTypeScriptJs(rootDir, files) {
  const tsFiles = files.filter((f) => f.ext === ".ts" || f.ext === ".tsx");
  const jsFiles = files.filter((f) => f.ext === ".js" || f.ext === ".jsx" || f.ext === ".mjs");
  const vueFiles = files.filter((f) => f.ext === ".vue");
  const tsconfigFiles = files.filter((f) => f.name.toLowerCase() === "tsconfig.json");

  const findings = [];
  const actions = [];
  let score = 0;

  if (tsFiles.length === 0 && tsconfigFiles.length === 0) {
    // Pure JS without TypeScript
    score = 10;
    findings.push(`检测到 ${jsFiles.length} 个纯 JS 文件但无 tsconfig.json（裸跑 JavaScript，无编译期类型拦截）`);
    actions.push("前端/Node 正经项目建议迁移至 TypeScript 并套用 starters/typescript-strict/tsconfig.strict.json");
    return {
      lang: "JavaScript (无 TS)",
      score,
      max: 45,
      details: { tsFiles: 0, jsFiles: jsFiles.length, strictTs: false, anyCount: 0, tsIgnoreCount: 0 },
      findings,
      actions,
    };
  }

  let hasStrict = false;
  let hasNoUnchecked = false;
  for (const cfg of tsconfigFiles) {
    const raw = readTextSafe(cfg.full);
    try {
      const parsed = JSON.parse(stripJsonComments(raw));
      const co = parsed.compilerOptions || {};
      if (co.strict === true) hasStrict = true;
      if (co.noUncheckedIndexedAccess === true) hasNoUnchecked = true;
    } catch {
      if (/"strict"\s*:\s*true/.test(raw)) hasStrict = true;
      if (/"noUncheckedIndexedAccess"\s*:\s*true/.test(raw)) hasNoUnchecked = true;
    }
  }

  if (hasStrict) {
    score += 20;
  } else {
    findings.push("tsconfig.json 未开启 \"strict\": true（AI 容易制造隐式 any 与空指针隐患）");
    actions.push("在 tsconfig.json 中开启 strict: true，参考 starters/typescript-strict/tsconfig.strict.json");
  }
  if (hasNoUnchecked) {
    score += 5;
  } else {
    findings.push("建议在 tsconfig.json 补充 \"noUncheckedIndexedAccess\": true 防止数组下标越界");
  }

  // Scan for : any, as any, <any>, @ts-ignore, @ts-nocheck
  let anyCount = 0;
  let tsIgnoreCount = 0;
  const badHits = [];

  for (const f of [...tsFiles, ...vueFiles]) {
    const content = readTextSafe(f.full);
    const lines = content.split(/\r?\n/);
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      if (/@ts-ignore\b|@ts-nocheck\b/.test(line)) {
        tsIgnoreCount++;
        if (badHits.length < 6) {
          badHits.push(`${f.rel}:${idx + 1} (${line.trim().slice(0, 60)})`);
        }
        continue;
      }
      // Strip single-line comments before checking any usage
      const codePart = line.replace(/\/\/.*$/, "");
      if (/(?::\s*any\b|\bas\s+any\b|<any>|Array<any>|Record<\s*string\s*,\s*any\s*>)/.test(codePart)) {
        anyCount++;
        if (badHits.length < 6) {
          badHits.push(`${f.rel}:${idx + 1} (${codePart.trim().slice(0, 60)})`);
        }
      }
    }
  }

  const totalEscapes = anyCount + tsIgnoreCount * 2;
  const escapeScore = Math.max(0, 20 - totalEscapes * 3);
  score += escapeScore;

  if (anyCount > 0 || tsIgnoreCount > 0) {
    findings.push(
      `发现 ${anyCount} 处 explicit any 与 ${tsIgnoreCount} 处 @ts-ignore/@ts-nocheck 逃生漏洞` +
        (badHits.length ? `，例如：${badHits.slice(0, 3).join(" | ")}` : ""),
    );
    actions.push("接入 starters/typescript-strict/eslint-anti-any.fragment.mjs 彻底封死 any 与 @ts-ignore");
  }

  return {
    lang: "TypeScript",
    score: Math.min(45, score),
    max: 45,
    details: { tsFiles: tsFiles.length, strictTs: hasStrict, noUncheckedIndexedAccess: hasNoUnchecked, anyCount, tsIgnoreCount, sampleHits: badHits },
    findings,
    actions,
  };
}

function auditPython(rootDir, files) {
  const pyFiles = files.filter((f) => f.ext === ".py");
  const findings = [];
  const actions = [];
  let score = 0;

  // Check mypy / pyright strict config
  const cfgFiles = files.filter((f) =>
    ["pyproject.toml", "mypy.ini", ".mypy.ini", "setup.cfg", "pyrightconfig.json"].includes(
      f.name.toLowerCase(),
    ),
  );
  const reqFiles = files.filter(
    (f) => f.name.toLowerCase().startsWith("requirements") || f.name.toLowerCase() === "pyproject.toml",
  );

  let hasStrictTypeChecker = false;
  let hasPydantic = false;

  for (const cfg of cfgFiles) {
    const txt = readTextSafe(cfg.full);
    if (
      (/\[tool\.mypy\]/i.test(txt) && /strict\s*=\s*true/i.test(txt)) ||
      (/\[mypy\]/i.test(txt) && /strict\s*=\s*true/i.test(txt)) ||
      (/typeCheckingMode["']?\s*[:=]\s*["']strict["']/i.test(txt))
    ) {
      hasStrictTypeChecker = true;
    }
  }
  for (const rf of reqFiles) {
    if (/\bpydantic\b/i.test(readTextSafe(rf.full))) {
      hasPydantic = true;
    }
  }

  // Scan python source files for type annotations, pydantic usage, dict[str, Any], # type: ignore
  let totalDefs = 0;
  let typedDefs = 0;
  let dictAnyCount = 0;
  let typeIgnoreCount = 0;
  const badHits = [];

  for (const f of pyFiles) {
    const content = readTextSafe(f.full);
    if (/\bfrom\s+pydantic\b|\bimport\s+pydantic\b/.test(content)) {
      hasPydantic = true;
    }
    const lines = content.split(/\r?\n/);
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      if (/#\s*type:\s*ignore\b/.test(line)) {
        typeIgnoreCount++;
        if (badHits.length < 5) badHits.push(`${f.rel}:${idx + 1} (# type: ignore)`);
      }
      if (/\bdict\s*\[\s*str\s*,\s*Any\s*\]|\bDict\s*\[\s*str\s*,\s*Any\s*\]/.test(line)) {
        dictAnyCount++;
        if (badHits.length < 5) badHits.push(`${f.rel}:${idx + 1} (dict[str, Any])`);
      }
      const defMatch = line.match(/^\s*(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)(.*):/);
      if (defMatch) {
        const fnName = defMatch[1];
        if (fnName === "__init__" || fnName.startsWith("test_")) continue;
        totalDefs++;
        const args = defMatch[2];
        const ret = defMatch[3];
        if (/->/.test(ret) || /:/.test(args)) {
          typedDefs++;
        }
      }
    }
  }

  if (hasStrictTypeChecker) {
    score += 18;
  } else {
    findings.push("未检测到 mypy --strict 或 pyright strict 配置（冷门分支字段漏改将在运行期才炸）");
    actions.push("复制 starters/python-guarded/pyproject.strict.toml 并将 mypy/pyright 挂进提交门禁");
  }

  if (hasPydantic) {
    score += 7;
  } else {
    findings.push("未检测到 Pydantic 数据契约校验（业务对象若靠裸 dict 传递极易字段漂移）");
    actions.push("核心接口入参/领域值对象改用 Pydantic v2（参考 starters/python-guarded/order_amount_pydantic.py）");
  }

  const coverage = totalDefs === 0 ? 1 : typedDefs / totalDefs;
  let covPoints = Math.round(coverage * 14);
  const penalty = dictAnyCount * 2 + typeIgnoreCount * 3;
  const hygienePoints = Math.max(0, 6 - penalty);
  score += covPoints + hygienePoints;

  if (totalDefs > 0 && coverage < 0.7) {
    findings.push(`Python 函数类型注解覆盖率偏低：${Math.round(coverage * 100)}%（${typedDefs}/${totalDefs}）`);
  }
  if (dictAnyCount > 0 || typeIgnoreCount > 0) {
    findings.push(
      `检测到 ${dictAnyCount} 处 dict[str, Any] 与 ${typeIgnoreCount} 处 # type: ignore` +
        (badHits.length ? `（${badHits.slice(0, 3).join(" | ")}）` : ""),
    );
  }

  return {
    lang: "Python",
    score: Math.min(45, score),
    max: 45,
    details: {
      pyFiles: pyFiles.length,
      hasStrictTypeChecker,
      hasPydantic,
      typedCoveragePct: Math.round(coverage * 100),
      dictAnyCount,
      typeIgnoreCount,
    },
    findings,
    actions,
  };
}

function auditCSharp(rootDir, files) {
  const csFiles = files.filter((f) => f.ext === ".cs");
  const buildFiles = files.filter(
    (f) => f.ext === ".csproj" || f.name.toLowerCase() === "directory.build.props",
  );
  const findings = [];
  const actions = [];
  let score = 12; // Strong compiler baseline

  let hasNullable = false;
  let hasWarnAsError = false;
  let hasArchTest = false;

  for (const bf of buildFiles) {
    const txt = readTextSafe(bf.full);
    if (/<Nullable>\s*enable\s*<\/Nullable>/i.test(txt)) hasNullable = true;
    if (/<TreatWarningsAsErrors>\s*true\s*<\/TreatWarningsAsErrors>/i.test(txt)) hasWarnAsError = true;
    if (/NetArchTest|ArchUnitNET/i.test(txt)) hasArchTest = true;
  }

  if (hasNullable) {
    score += 13;
  } else {
    findings.push("未开启 <Nullable>enable</Nullable>（存在可空引用隐患）");
    actions.push("在解决方案根目录放入 starters/csharp-strict/Directory.Build.props 全局开启严格可空与告警即错误");
  }
  if (hasWarnAsError) {
    score += 10;
  } else {
    findings.push("未开启 <TreatWarningsAsErrors>true</TreatWarningsAsErrors>（AI 容易无视编译器警告）");
  }
  if (hasArchTest) {
    score += 10;
  } else {
    findings.push("未检测到 NetArchTest / ArchUnitNET 架构边界测试（建议补充防止 AI 跨层抄近路）");
  }

  return {
    lang: "C# / .NET",
    score: Math.min(45, score),
    max: 45,
    details: { csFiles: csFiles.length, hasNullable, hasWarnAsError, hasArchTest },
    findings,
    actions,
  };
}

function auditJava(rootDir, files) {
  const javaFiles = files.filter((f) => f.ext === ".java");
  const buildFiles = files.filter(
    (f) =>
      f.name.toLowerCase() === "pom.xml" ||
      f.name.toLowerCase() === "build.gradle" ||
      f.name.toLowerCase() === "build.gradle.kts",
  );
  const findings = [];
  const actions = [];
  let score = 22; // Strong compiler baseline

  let hasModernJdk = false;
  let hasArchUnit = false;
  for (const bf of buildFiles) {
    const txt = readTextSafe(bf.full);
    if (/(?:release|source|target|java\.version|JavaLanguageVersion\.of)\s*[>(=]\s*2[1-9]/.test(txt)) {
      hasModernJdk = true;
    }
    if (/archunit/i.test(txt)) {
      hasArchUnit = true;
    }
  }
  for (const jf of javaFiles) {
    const txt = readTextSafe(jf.full);
    if (/\bpublic\s+record\b/.test(txt)) hasModernJdk = true;
    if (/com\.tngtech\.archunit/.test(txt)) hasArchUnit = true;
  }

  if (hasModernJdk) {
    score += 8;
  } else {
    findings.push("未检测到 Java 21+ LTS / record 值对象用法（建议升级至 Java 21 LTS 减少样板与可变 DTO）");
  }
  if (hasArchUnit) {
    score += 15;
  } else {
    findings.push("未检测到 ArchUnit 架构边界测试（AI 容易在 Controller 直接写 SQL 或让 domain 侵入框架）");
    actions.push("参考 examples/archunit-java/ 为项目挂上 ArchUnit 自动红灯边界测试");
  }

  return {
    lang: "Java",
    score: Math.min(45, score),
    max: 45,
    details: { javaFiles: javaFiles.length, hasModernJdk, hasArchUnit },
    findings,
    actions,
  };
}

function auditGoRust(files, lang) {
  const ext = lang === "Go" ? ".go" : ".rs";
  const count = files.filter((f) => f.ext === ext).length;
  const hasLintCfg =
    lang === "Go"
      ? files.some((f) => /\.golangci\.ya?ml$/i.test(f.name))
      : files.some((f) => f.name.toLowerCase() === "clippy.toml" || f.name.toLowerCase() === "cargo.toml");
  const score = 30 + (hasLintCfg ? 15 : 8);
  const findings = hasLintCfg ? [] : [`建议补充 ${lang === "Go" ? ".golangci.yml" : "Cargo clippy"} 静态严检配置`];
  return {
    lang,
    score,
    max: 45,
    details: { files: count, hasLintCfg },
    findings,
    actions: [],
  };
}

export function auditRepository(targetDir) {
  const rootDir = path.resolve(targetDir);
  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    throw new Error(`Target directory does not exist: ${rootDir}`);
  }

  const { files, backupDirs, largeFiles, envOrKeyFiles } = walkRepo(rootDir);

  // Dimension A: AI Contract & Engineering Baseline (25 pts)
  const hasAgentsDoc = files.some((f) =>
    ["agents.md", "claude.md", ".cursorrules", "copilot-instructions.md"].includes(f.name.toLowerCase()) ||
    f.rel.toLowerCase().endsWith(".github/copilot-instructions.md"),
  );
  const hasGitignore = files.some((f) => f.name === ".gitignore");
  const hasHookOrCi =
    files.some(
      (f) =>
        f.rel.includes(".githooks/") ||
        f.rel.includes(".husky/") ||
        f.name === ".pre-commit-config.yaml" ||
        f.rel.startsWith(".github/workflows/"),
    ) || fs.existsSync(path.join(rootDir, ".git", "hooks", "pre-commit"));

  let dimAScore = 0;
  const dimAFindings = [];
  const actions = [];

  if (hasAgentsDoc) {
    dimAScore += 12;
  } else {
    dimAFindings.push("缺少项目级 AI 工程宪法（AGENTS.md / CLAUDE.md / .cursorrules）");
    actions.push("复制 templates/AGENTS.md 到项目根目录，明文禁止 AI 越界、删测试与新建备份目录");
  }
  if (hasGitignore) {
    dimAScore += 5;
  } else {
    dimAFindings.push("缺少 .gitignore（AI 生成的缓存与构建产物极易污染仓库）");
    actions.push("复制本仓根目录 .gitignore 拦截常见构建产物与大模型权重");
  }
  if (hasHookOrCi) {
    dimAScore += 8;
  } else {
    dimAFindings.push("未配置本地 pre-commit 钩子或 CI 自动化门禁（规则仅停留在口头）");
    actions.push("执行 scripts 或手动将 git-hygiene-check.py + anti-cheat-guard.mjs 接入 .githooks/pre-commit");
  }

  // Dimension B: Compiler Firewall & Strong Typing (45 pts)
  const langAudits = [];
  const hasTsOrJs = files.some((f) => [".ts", ".tsx", ".js", ".jsx", ".mjs", ".vue"].includes(f.ext));
  const hasPy = files.some((f) => f.ext === ".py");
  const hasCs = files.some((f) => f.ext === ".cs" || f.ext === ".csproj");
  const hasJava = files.some((f) => f.ext === ".java" || f.name.toLowerCase() === "pom.xml");
  const hasGo = files.some((f) => f.ext === ".go");
  const hasRust = files.some((f) => f.ext === ".rs");

  if (hasJava) langAudits.push(auditJava(rootDir, files));
  if (hasCs) langAudits.push(auditCSharp(rootDir, files));
  if (hasTsOrJs) langAudits.push(auditTypeScriptJs(rootDir, files));
  if (hasPy) langAudits.push(auditPython(rootDir, files));
  if (hasGo) langAudits.push(auditGoRust(files, "Go"));
  if (hasRust) langAudits.push(auditGoRust(files, "Rust"));

  let dimBScore = 0;
  const dimBFindings = [];
  if (langAudits.length === 0) {
    dimBScore = 25;
    dimBFindings.push("未检测到主流业务源码文件（仅文档或空目录）");
  } else {
    dimBScore = Math.round(langAudits.reduce((acc, a) => acc + a.score, 0) / langAudits.length);
    for (const a of langAudits) {
      for (const f of a.findings) dimBFindings.push(`[${a.lang}] ${f}`);
      for (const act of a.actions) actions.push(act);
    }
  }

  // Dimension C: Anti-Reward-Hacking Cleanliness (15 pts)
  const cheatRes = scanAntiCheat([rootDir], { baseDir: rootDir });
  const cheatCount = cheatRes.violations.length;
  const dimCScore = Math.max(0, 15 - cheatCount * 5);
  const dimCFindings = [];
  if (cheatCount > 0) {
    const sample = cheatRes.violations
      .slice(0, 3)
      .map((v) => `${toPosix(path.relative(rootDir, v.file))}:${v.line}`)
      .join(" | ");
    dimCFindings.push(`发现 ${cheatCount} 处疑似自然语言中文正则/关键词硬编码作弊（${sample}）`);
    actions.push("用强类型 enum / 状态机替换中文关键词正则，避免 AI 面向测试作弊");
  }

  // Dimension D: Repository Hygiene (15 pts)
  const hygieneHits = backupDirs.length + largeFiles.length + envOrKeyFiles.length;
  const dimDScore = Math.max(0, 15 - hygieneHits * 5);
  const dimDFindings = [];
  if (backupDirs.length > 0) {
    dimDFindings.push(`发现 ${backupDirs.length} 个 AI 副本/垃圾备份目录：${backupDirs.slice(0, 3).join(", ")}`);
    actions.push("清理 *_bak / *_v2 等人工备份目录，统一由 Git commit/tag 留存历史版本");
  }
  if (largeFiles.length > 0) {
    dimDFindings.push(
      `发现 ${largeFiles.length} 个超 5MB 大文件：${largeFiles.slice(0, 3).map((x) => `${x.rel}(${x.sizeMB}MB)`).join(", ")}`,
    );
  }
  if (envOrKeyFiles.length > 0) {
    dimDFindings.push(`发现 ${envOrKeyFiles.length} 个敏感 .env/私钥文件：${envOrKeyFiles.slice(0, 3).join(", ")}`);
    actions.push("立即将真实 .env 与私钥移出 Git 追踪，仅保留 .env.example");
  }

  const totalScore = dimAScore + dimBScore + dimCScore + dimDScore;
  let grade = "D · 正在裸奔（第 3 周高危）";
  if (totalScore >= 90) grade = "S · 铜墙铁壁（AI 很难写烂）";
  else if (totalScore >= 78) grade = "A · 稳健护栏（少量可补强）";
  else if (totalScore >= 60) grade = "B · 存在漏洞（AI 容易钻空子）";
  else if (totalScore >= 45) grade = "C · 第 3 周重构高危区";

  return {
    targetDir: rootDir,
    filesScanned: files.length,
    detectedStacks: langAudits.map((a) => a.lang),
    totalScore,
    grade,
    dimensions: {
      contractBaseline: { score: dimAScore, max: 25, findings: dimAFindings },
      compilerFirewall: { score: dimBScore, max: 45, findings: dimBFindings, perLang: langAudits },
      antiCheat: { score: dimCScore, max: 15, findings: dimCFindings, violations: cheatCount },
      repoHygiene: { score: dimDScore, max: 15, findings: dimDFindings },
    },
    topActions: [...new Set(actions)].slice(0, 5),
  };
}

function formatTextReport(r) {
  const lines = [];
  lines.push("================================================================");
  lines.push("  ai-readiness-audit · 3 秒项目 AI 防烂尾体检报告");
  lines.push("  出品：老安的架构笔记 (MazingAn/ai-guardrail-lite)");
  lines.push("================================================================");
  lines.push(`扫描目录：${r.targetDir}`);
  lines.push(`识别技术栈：${r.detectedStacks.length ? r.detectedStacks.join(" + ") : "未检测到业务源码"}（共扫描 ${r.filesScanned} 个文件）`);
  lines.push(`综合健康分：${r.totalScore} / 100  【${r.grade}】`);
  lines.push("----------------------------------------------------------------");

  const sections = [
    ["A. AI 协作契约与工程基线", r.dimensions.contractBaseline],
    ["B. 编译防火墙与强类型护栏", r.dimensions.compilerFirewall],
    ["C. 反作弊与边界洁净度    ", r.dimensions.antiCheat],
    ["D. 仓库卫生与防污染      ", r.dimensions.repoHygiene],
  ];

  for (const [label, dim] of sections) {
    const icon = dim.findings.length === 0 ? "[PASS]" : "[WARN]";
    lines.push(`${icon} ${label}  ${dim.score}/${dim.max}`);
    for (const f of dim.findings) {
      lines.push(`       - ${f}`);
    }
  }

  lines.push("----------------------------------------------------------------");
  if (r.topActions.length === 0) {
    lines.push("🎉 你的项目防烂尾护栏非常扎实，继续保持！");
  } else {
    lines.push("📌 建议立即执行的 Top 整改动作：");
    r.topActions.forEach((act, idx) => {
      lines.push(`  ${idx + 1}. ${act}`);
    });
  }
  lines.push("================================================================");
  return lines.join("\n");
}

function parseCliArgs(argv) {
  let target = ".";
  let format = "text";
  let minScore = 0;
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") {
      help = true;
    } else if (a === "--format") {
      format = argv[++i] || "text";
    } else if (a.startsWith("--format=")) {
      format = a.slice("--format=".length);
    } else if (a === "--min-score") {
      minScore = Number(argv[++i] || 0);
    } else if (a.startsWith("--min-score=")) {
      minScore = Number(a.slice("--min-score=".length));
    } else if (!a.startsWith("-")) {
      target = a;
    } else {
      throw new Error(`Unknown option: ${a}`);
    }
  }
  return { target, format, minScore, help };
}

function main() {
  let opts;
  try {
    opts = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[ai-readiness-audit] Error: ${err.message}`);
    process.exit(2);
  }
  if (opts.help) {
    console.log(`ai-readiness-audit.mjs — 3 秒检测你的项目在 AI 编程下容不容易烂尾

用法：
  node guards/ai-readiness-audit.mjs [项目路径] [选项]

选项：
  --min-score <0-100>   设定 CI 最低合格分（低于此分返回退出码 1）
  --format <text|json>  输出格式（默认 text）
  -h, --help            显示帮助`);
    process.exit(0);
  }

  let report;
  try {
    report = auditRepository(opts.target);
  } catch (err) {
    console.error(`[ai-readiness-audit] Error: ${err.message}`);
    process.exit(2);
  }

  if (opts.format === "json") {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatTextReport(report));
  }

  if (opts.minScore > 0 && report.totalScore < opts.minScore) {
    process.exit(1);
  }
  process.exit(0);
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  main();
}
