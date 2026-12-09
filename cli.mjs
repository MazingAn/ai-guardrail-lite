#!/usr/bin/env node
/**
 * cli.mjs — Single-entry interactive wizard & one-command installer for ai-guardrail-lite.
 * Zero external dependencies (Node.js 18+ ESM).
 *
 * Commands:
 *   node cli.mjs                         Interactive Chinese menu wizard
 *   node cli.mjs audit [dir]             3-second AI readiness health audit
 *   node cli.mjs init [dir] [options]    Safe non-destructive one-click guardrail installer
 *   node cli.mjs demo                    Run EP1 Python-crash vs Java-compiler live comparison
 *   node cli.mjs select                  Open EP1 Language Selector & Review Tool in browser
 *
 * Brand: 老安的架构笔记 (MazingAn/ai-guardrail-lite) | License: MIT
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import readline from "node:readline/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { auditRepository } from "./guards/ai-readiness-audit.mjs";

const REPO_ROOT = path.dirname(fileURLToPath(import.meta.url));

function toPosix(p) {
  return p.split(path.sep).join("/");
}

/**
 * Safely write/copy a file without EVER overwriting user's existing file.
 * If destination exists and has different content, writes `<name>.guardrail-suggested<ext>` instead.
 */
function safeInstallFile(srcPath, destPath, { dryRun = false } = {}) {
  const content = fs.readFileSync(srcPath);
  if (fs.existsSync(destPath)) {
    const existing = fs.readFileSync(destPath);
    if (existing.equals(content)) {
      return { status: "unchanged", dest: destPath };
    }
    const parsed = path.parse(destPath);
    const suggested = path.join(parsed.dir, `${parsed.name}.guardrail-suggested${parsed.ext}`);
    if (!dryRun) {
      fs.mkdirSync(path.dirname(suggested), { recursive: true });
      fs.writeFileSync(suggested, content);
    }
    return { status: "suggested", dest: suggested, original: destPath };
  }
  if (!dryRun) {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, content);
  }
  return { status: "created", dest: destPath };
}

function safeWriteText(destPath, text, { dryRun = false, executable = false } = {}) {
  const buf = Buffer.from(text, "utf8");
  if (fs.existsSync(destPath)) {
    const existing = fs.readFileSync(destPath);
    if (existing.equals(buf)) {
      return { status: "unchanged", dest: destPath };
    }
    const parsed = path.parse(destPath);
    const suggested = path.join(parsed.dir, `${parsed.name}.guardrail-suggested${parsed.ext}`);
    if (!dryRun) {
      fs.mkdirSync(path.dirname(suggested), { recursive: true });
      fs.writeFileSync(suggested, buf);
    }
    return { status: "suggested", dest: suggested, original: destPath };
  }
  if (!dryRun) {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, buf);
    if (executable && process.platform !== "win32") {
      try {
        fs.chmodSync(destPath, 0o755);
      } catch {
        // ignore chmod failure
      }
    }
  }
  return { status: "created", dest: destPath };
}

function normalizeLangArg(lang) {
  if (!lang) return null;
  const v = lang.trim().toLowerCase();
  if (["ts", "typescript", "js", "javascript", "node"].includes(v)) return "ts";
  if (["py", "python"].includes(v)) return "python";
  if (["cs", "csharp", "c#", "dotnet", ".net"].includes(v)) return "csharp";
  if (["java", "java21", "spring"].includes(v)) return "java";
  return null;
}

function detectInstallLangs(report, explicitLang) {
  if (explicitLang) {
    const norm = normalizeLangArg(explicitLang);
    if (!norm) {
      throw new Error(`Unsupported --lang value: ${explicitLang} (expected ts|python|csharp|java)`);
    }
    return [norm];
  }
  const langs = new Set();
  for (const s of report.detectedStacks) {
    const low = s.toLowerCase();
    if (low.includes("typescript") || low.includes("javascript")) langs.add("ts");
    if (low.includes("python")) langs.add("python");
    if (low.includes("c#")) langs.add("csharp");
    if (low.includes("java") && !low.includes("javascript")) langs.add("java");
  }
  return [...langs];
}

function buildPreCommitScript() {
  return `#!/usr/bin/env sh
set -e

echo "[ai-guardrail] Running pre-commit hygiene & anti-cheat checks..."

if command -v python3 >/dev/null 2>&1; then
  python3 .ai-guardrails/git-hygiene-check.py --staged .
elif command -v python >/dev/null 2>&1; then
  python .ai-guardrails/git-hygiene-check.py --staged .
else
  echo "[ai-guardrail] WARN: python not found, skipping git-hygiene-check.py"
fi

if command -v node >/dev/null 2>&1; then
  node .ai-guardrails/anti-cheat-guard.mjs . --strict-paths domain/,application/
else
  echo "[ai-guardrail] WARN: node not found, skipping anti-cheat-guard.mjs"
fi
`;
}

/**
 * Safe one-click installer for any target project directory.
 * Never overwrites existing user files; copies guards into `.ai-guardrails/` and wires `.githooks/pre-commit`.
 */
export function initProject(targetDir, options = {}) {
  const rootDir = path.resolve(targetDir);
  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    throw new Error(`目标目录不存在：${rootDir}`);
  }
  if (path.resolve(rootDir) === path.resolve(REPO_ROOT)) {
    throw new Error("请指定你自己的业务项目目录（不要把护栏重复安装到 ai-guardrail-lite 自身目录）。");
  }

  const dryRun = Boolean(options.dryRun);
  const installHook = options.installHook !== false;

  const before = auditRepository(rootDir);
  const targetLangs = detectInstallLangs(before, options.lang);
  const ops = [];

  // 1. Core AI constitution & .gitignore
  ops.push(
    safeInstallFile(path.join(REPO_ROOT, "templates", "AGENTS.md"), path.join(rootDir, "AGENTS.md"), {
      dryRun,
    }),
  );
  ops.push(
    safeInstallFile(path.join(REPO_ROOT, ".gitignore"), path.join(rootDir, ".gitignore"), {
      dryRun,
    }),
  );

  // 2. Language-specific compiler firewall starter configs
  for (const lang of targetLangs) {
    if (lang === "ts") {
      ops.push(
        safeInstallFile(
          path.join(REPO_ROOT, "starters", "typescript-strict", "tsconfig.strict.json"),
          path.join(rootDir, "tsconfig.json"),
          { dryRun },
        ),
      );
      ops.push(
        safeInstallFile(
          path.join(REPO_ROOT, "starters", "typescript-strict", "eslint-anti-any.fragment.mjs"),
          path.join(rootDir, ".ai-guardrails", "eslint-anti-any.fragment.mjs"),
          { dryRun },
        ),
      );
    } else if (lang === "python") {
      ops.push(
        safeInstallFile(
          path.join(REPO_ROOT, "starters", "python-guarded", "pyproject.strict.toml"),
          path.join(rootDir, "pyproject.toml"),
          { dryRun },
        ),
      );
      ops.push(
        safeInstallFile(
          path.join(REPO_ROOT, "starters", "python-guarded", "order_amount_pydantic.py"),
          path.join(rootDir, ".ai-guardrails", "order_amount_pydantic.example.py"),
          { dryRun },
        ),
      );
    } else if (lang === "csharp") {
      ops.push(
        safeInstallFile(
          path.join(REPO_ROOT, "starters", "csharp-strict", "Directory.Build.props"),
          path.join(rootDir, "Directory.Build.props"),
          { dryRun },
        ),
      );
      ops.push(
        safeInstallFile(
          path.join(REPO_ROOT, "starters", "csharp-strict", ".editorconfig"),
          path.join(rootDir, ".editorconfig"),
          { dryRun },
        ),
      );
    } else if (lang === "java") {
      ops.push(
        safeInstallFile(
          path.join(REPO_ROOT, "starters", "java21-strict", "pom-strict-compiler.fragment.xml"),
          path.join(rootDir, ".ai-guardrails", "pom-strict-compiler.fragment.xml"),
          { dryRun },
        ),
      );
    }
  }

  // 3. Copy zero-dependency guard scripts into `.ai-guardrails/`
  for (const guardFile of ["ai-readiness-audit.mjs", "anti-cheat-guard.mjs", "git-hygiene-check.py"]) {
    ops.push(
      safeInstallFile(
        path.join(REPO_ROOT, "guards", guardFile),
        path.join(rootDir, ".ai-guardrails", guardFile),
        { dryRun },
      ),
    );
  }

  // 4. Wire `.githooks/pre-commit` (+ enable core.hooksPath if target is a git repo)
  let gitHookActivated = false;
  if (installHook) {
    ops.push(
      safeWriteText(path.join(rootDir, ".githooks", "pre-commit"), buildPreCommitScript(), {
        dryRun,
        executable: true,
      }),
    );
    if (!dryRun && fs.existsSync(path.join(rootDir, ".git"))) {
      const res = spawnSync("git", ["-C", rootDir, "config", "core.hooksPath", ".githooks"], {
        encoding: "utf8",
      });
      gitHookActivated = res.status === 0;
    }
  }

  const after = dryRun ? before : auditRepository(rootDir);
  return {
    rootDir,
    dryRun,
    targetLangs,
    beforeScore: before.totalScore,
    afterScore: after.totalScore,
    beforeGrade: before.grade,
    afterGrade: after.grade,
    gitHookActivated,
    ops,
    afterReport: after,
  };
}

function printAuditSummary(report) {
  console.log("\n================================================================");
  console.log("  🩺 3 秒项目 AI 防烂尾体检报告");
  console.log("================================================================");
  console.log(`扫描目录：${report.targetDir}`);
  console.log(
    `识别技术栈：${report.detectedStacks.length ? report.detectedStacks.join(" + ") : "未识别到业务源码"}（共 ${report.filesScanned} 文件）`,
  );
  console.log(`综合健康分：${report.totalScore} / 100  【${report.grade}】`);
  console.log("----------------------------------------------------------------");

  const dims = [
    ["A. AI 契约与工程基线  ", report.dimensions.contractBaseline],
    ["B. 编译防火墙与强类型  ", report.dimensions.compilerFirewall],
    ["C. 反作弊与边界洁净度  ", report.dimensions.antiCheat],
    ["D. 仓库卫生与防污染    ", report.dimensions.repoHygiene],
  ];
  for (const [label, dim] of dims) {
    const icon = dim.findings.length === 0 ? "[PASS]" : "[WARN]";
    console.log(`${icon} ${label} ${dim.score}/${dim.max}`);
    for (const f of dim.findings) {
      console.log(`       - ${f}`);
    }
  }
  console.log("----------------------------------------------------------------");
  if (report.topActions.length > 0) {
    console.log("📌 Top 建议动作：");
    report.topActions.slice(0, 4).forEach((a, i) => console.log(`  ${i + 1}. ${a}`));
  } else {
    console.log("🎉 防烂尾护栏非常扎实，继续保持！");
  }
  console.log("================================================================\n");
}

function printInitResult(res) {
  console.log("\n================================================================");
  console.log(res.dryRun ? "  🔍 预览模式（--dry-run，未写入磁盘）" : "  🚀 一键护栏安装完成（无损模式，未覆盖任何已有文件）");
  console.log("================================================================");
  console.log(`目标项目：${res.rootDir}`);
  console.log(`匹配语言护栏：${res.targetLangs.length ? res.targetLangs.join(", ") : "通用护栏（AGENTS.md + Git 守卫）"}`);
  console.log("----------------------------------------------------------------");
  for (const op of res.ops) {
    const rel = toPosix(path.relative(res.rootDir, op.dest));
    if (op.status === "created") {
      console.log(`  [+] 新增：${rel}`);
    } else if (op.status === "suggested") {
      const origRel = toPosix(path.relative(res.rootDir, op.original));
      console.log(`  [~] 已存在 ${origRel}（已保护不覆盖）-> 生成参考稿：${rel}`);
    } else {
      console.log(`  [=] 已就绪：${rel}`);
    }
  }
  if (res.gitHookActivated) {
    console.log("  [✓] 已自动启用 Git 钩子目录：git config core.hooksPath .githooks");
  } else if (!res.dryRun) {
    console.log("  [i] 提示：若目标目录尚未 git init，初始化 Git 后执行 `git config core.hooksPath .githooks` 即可激活提交门禁。");
  }
  console.log("----------------------------------------------------------------");
  if (!res.dryRun) {
    console.log(`📈 体检分数变化：${res.beforeScore} / 100  --->  ${res.afterScore} / 100  【${res.afterGrade}】`);
    console.log(`💡 以后在你的项目里直接跑体检：node .ai-guardrails/ai-readiness-audit.mjs .`);
  }
  console.log("================================================================\n");
}

function runEp1Demo() {
  const demoBase = path.join(REPO_ROOT, "examples", "ep01-compiler-firewall");
  const pyDir = path.join(demoBase, "python-demo");
  const pyGuardedDir = path.join(demoBase, "python-guarded-demo");
  const javaDir = path.join(demoBase, "java-demo");
  const pyCmd = process.platform === "win32" ? "python" : "python3";

  console.log("\n================================================================");
  console.log("  🧪 EP1 同款实测一键演示：改 1 个金额字段，三种结局");
  console.log("================================================================\n");

  console.log(">>> [1/4] 裸跑 Python：先跑主流程单元测试（4 个用例）...");
  spawnSync(pyCmd, ["-B", "test_main_flow.py"], { cwd: pyDir, stdio: "inherit" });

  console.log("\n>>> [2/4] 裸跑 Python：两周后线上撞上冷门跨月退票分支（预期炸 TypeError！）...");
  spawnSync(pyCmd, ["-B", "app.py", "--mode", "cold-refund"], { cwd: pyDir, stdio: "inherit" });

  console.log("\n>>> [3/4] Java 21 LTS：不跑任何测试，直接原生 javac 编译...");
  const hasJavac = spawnSync("javac", ["-version"], { encoding: "utf8" }).status === 0;
  if (hasJavac) {
    const outDir = path.join(javaDir, "out-demo-tmp");
    fs.mkdirSync(outDir, { recursive: true });
    const javaFiles = fs
      .readdirSync(path.join(javaDir, "src", "com", "flowdesk"))
      .filter((f) => f.endsWith(".java"))
      .map((f) => path.join("src", "com", "flowdesk", f));
    const t0 = Date.now();
    spawnSync("javac", ["-encoding", "UTF-8", "-d", outDir, ...javaFiles], {
      cwd: javaDir,
      stdio: "inherit",
    });
    console.log(`⏱️  javac 编译耗时：${((Date.now() - t0) / 1000).toFixed(2)} 秒（全部 5 处含冷门分支一次标红！）`);
    fs.rmSync(outDir, { recursive: true, force: true });
  } else {
    console.log("（本机未检测到 javac，跳过现场编译；完整实测截图见 assets/ep01-compare-card.png）");
  }

  console.log("\n>>> [4/4] 说句公道话：Python 补齐强类型与静态门禁修复后的冷门分支...");
  spawnSync(pyCmd, ["-B", "escalation_refund_guarded.py"], { cwd: pyGuardedDir, stdio: "inherit" });
  console.log("\n================================================================\n");
}

function openSelectorInBrowser() {
  const htmlPath = path.join(REPO_ROOT, "tools", "language-selector.html");
  console.log(`\n🧭 正在打开 EP1 语言选型与立项评审器：${htmlPath}`);
  if (process.platform === "win32") {
    spawnSync("cmd", ["/c", "start", "", htmlPath], { stdio: "ignore" });
  } else if (process.platform === "darwin") {
    spawnSync("open", [htmlPath], { stdio: "ignore" });
  } else {
    spawnSync("xdg-open", [htmlPath], { stdio: "ignore" });
  }
  console.log("如果浏览器未自动弹出，请直接用浏览器打开上方路径即可（纯离线运行）。\n");
}

async function runInteractiveWizard() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log("\n╔══════════════════════════════════════════════════════════════╗");
    console.log("║   ai-guardrail-lite · 老安的架构笔记（一键防烂尾工具箱）     ║");
    console.log("╚══════════════════════════════════════════════════════════════╝");
    console.log("请选择你要做的事（输入数字后按回车）：\n");
    console.log("  [1] 🩺 3 秒体检我的项目（输入项目路径，当场打分 + 抓漏洞）");
    console.log("  [2] 🚀 一键给我的项目装上护栏（自动识别语言，无损补齐配置与门禁）");
    console.log("  [3] 🧭 打开 EP1 语言选型与立项评审器（浏览器可视化选型 + 导出 ADR）");
    console.log("  [4] 🧪 一键跑一遍 EP1 实测对照（Python 暴雷 vs Java 半秒抓 5 处）");
    console.log("  [0] 退出\n");

    const choice = (await rl.question("请输入选项 [1/2/3/4/0]：")).trim();

    if (choice === "1") {
      const target = (await rl.question("请输入要体检的项目目录路径（可把文件夹直接拖进终端）：")).trim().replace(/^["']|["']$/g, "");
      if (!target) {
        console.log("未输入路径，已退出。");
        return;
      }
      const report = auditRepository(target);
      printAuditSummary(report);
      if (report.totalScore < 90 && path.resolve(target) !== path.resolve(REPO_ROOT)) {
        const ans = (await rl.question("是否立刻一键为这个项目无损补齐缺失护栏？(Y/n)：")).trim().toLowerCase();
        if (ans === "" || ans === "y" || ans === "yes") {
          const res = initProject(target);
          printInitResult(res);
        }
      }
    } else if (choice === "2") {
      const target = (await rl.question("请输入你的业务项目目录路径（可把文件夹直接拖进终端）：")).trim().replace(/^["']|["']$/g, "");
      if (!target) {
        console.log("未输入路径，已退出。");
        return;
      }
      const lang = (await rl.question("指定主力语言（留空自动识别，或输入 ts / python / csharp / java）：")).trim();
      const res = initProject(target, { lang: lang || undefined });
      printInitResult(res);
    } else if (choice === "3") {
      openSelectorInBrowser();
    } else if (choice === "4") {
      runEp1Demo();
    } else {
      console.log("已退出。");
    }
  } finally {
    rl.close();
  }
}

function printHelp() {
  console.log(`ai-guardrail-lite 统一入口（零第三方依赖）

用法：
  node cli.mjs                           启动中文交互向导（最简单！）
  node cli.mjs audit <项目路径>          3 秒体检项目 AI 防烂尾健康分
  node cli.mjs init <项目路径> [选项]    一键无损安装对应语言的防烂尾护栏与 Git 门禁
  node cli.mjs select                    在浏览器打开 EP1 语言选型与立项评审器
  node cli.mjs demo                      一键运行 EP1 Python 暴雷 vs Java 0.3s 实测

init 选项：
  --lang <ts|python|csharp|java>   显式指定主力语言（默认自动识别）
  --dry-run                        只预览将要生成的文件，不写入磁盘
  --no-hook                        不写入 .githooks/pre-commit`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    await runInteractiveWizard();
    return;
  }

  const cmd = args[0];
  if (cmd === "-h" || cmd === "--help" || cmd === "help") {
    printHelp();
    return;
  }

  if (cmd === "audit") {
    const target = args[1] || ".";
    const format = args.includes("--json") ? "json" : "text";
    const report = auditRepository(target);
    if (format === "json") {
      console.log(JSON.stringify(report, null, 2));
    } else {
      printAuditSummary(report);
    }
    return;
  }

  if (cmd === "init") {
    let target = null;
    let lang;
    let dryRun = false;
    let installHook = true;
    for (let i = 1; i < args.length; i++) {
      const a = args[i];
      if (a === "--lang") lang = args[++i];
      else if (a.startsWith("--lang=")) lang = a.slice("--lang=".length);
      else if (a === "--dry-run") dryRun = true;
      else if (a === "--no-hook") installHook = false;
      else if (!a.startsWith("-") && !target) target = a;
    }
    if (!target) {
      console.error("[ai-guardrail] 请指定目标项目路径，例如：node cli.mjs init ../my-project");
      process.exit(2);
    }
    const res = initProject(target, { lang, dryRun, installHook });
    printInitResult(res);
    return;
  }

  if (cmd === "demo") {
    runEp1Demo();
    return;
  }

  if (cmd === "select") {
    openSelectorInBrowser();
    return;
  }

  console.error(`[ai-guardrail] 未知命令：${cmd}\n`);
  printHelp();
  process.exit(2);
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  main().catch((err) => {
    console.error(`[ai-guardrail] Error: ${err.message}`);
    process.exit(1);
  });
}
