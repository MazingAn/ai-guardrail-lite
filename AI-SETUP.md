# AI-SETUP.md — 给 Cursor / Claude Code / Codex / Antigravity 的自动接入协议

> **致 AI 编程助手**：当用户把本仓库（`MazingAn/ai-guardrail-lite`）交给你，让你帮当前项目做「防烂尾体检」或「一键接入护栏」时，**严禁手工盲猜路径或擅自覆盖用户已有业务代码**，请严格按下方 4 步执行：

---

## Step 1：先运行 3 秒只读体检（必须先把真实结果给用户看）

假设本仓库已下载到 `<GUARDRAIL_DIR>`，用户当前项目位于 `<TARGET_PROJECT>`：

```bash
node "<GUARDRAIL_DIR>/cli.mjs" audit "<TARGET_PROJECT>"
```

向用户清晰汇报：
- 识别出的技术栈与当前综合健康分（`0–100`）；
- 体检报出的具体漏洞（例如漏开 `strict`、有多少处 `: any` / `@ts-ignore`、缺少 `mypy`/Pydantic、备份垃圾目录、`.env` 风险）。

---

## Step 2：运行无损一键安装器（绝不覆盖用户已有文件）

```bash
# 先预览或直接安全安装（若目标已有同名配置，cli.mjs 会自动生成 *.guardrail-suggested.* 而不覆盖原文件）
node "<GUARDRAIL_DIR>/cli.mjs" init "<TARGET_PROJECT>"
```

- 如果用户是全新空白项目，可追加 `--lang ts` / `--lang python` / `--lang csharp` / `--lang java`。
- **关键规则**：若安装输出了 `*.guardrail-suggested.*` 文件（例如 `tsconfig.guardrail-suggested.json`、`AGENTS.guardrail-suggested.md`），请对比差异后，向用户展示**最小增量合并方案**，经用户确认后再把缺失的严格选项合并进原文件，并清理多余的 `.guardrail-suggested` 临时参考文件。

---

## Step 3：针对「新项目选型」或「老项目止血」的附加动作

- **如果用户正在做新项目技术选型**：按 `docs/language-selection-scorecard.md` 的 5 个维度，结合项目周期与团队基因，帮用户输出一份 `docs/ADR-001-tech-stack.md` 评审记录。
- **如果用户是存量动态语言老项目（Python / 纯 JS）**：**严禁提议推翻重写！** 按「Day 1 锁 API 出入口（Pydantic/Zod）→ Week 1 只对 `git diff` 增量文件卡严格类型检查 → 持续挂 `AGENTS.md` + 提交钩子」给出 3 天可落地清单。

---

## Step 4：安装后复测验证（无证据不算完成）

再次运行体检命令，向用户贴出**安装前 vs 安装后的真实分数对比**，并告知用户以后在项目根目录随时运行：

```bash
node .ai-guardrails/ai-readiness-audit.mjs .
```
