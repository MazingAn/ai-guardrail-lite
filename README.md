# ai-guardrail-lite

**给 Cursor / Claude Code / Codex / Antigravity 装上的「免费防烂尾工具箱」**  
不用翻目录、不用手工复制配置——**一句话发给你的 AI，或者跑一条向导命令，30 秒全自动体检 + 无损装完。**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Zero Deps](https://img.shields.io/badge/Deps-Zero%20External%20Deps-16a34a.svg)](#怎么用只有-2-种极简用法不用翻文件夹)
[![Multi-Language](https://img.shields.io/badge/Lang-Java%20%7C%20C%23%20%7C%20TS%20%7C%20Python%20%7C%20Go%20%7C%20Rust-0284c7.svg)](#它到底解决什么问题)

> **出品**：公众号 **「老安的架构笔记」** ｜ 在线免下载选型器 & 国内高速打包站：[https://arch.newlearn.top/notes/ep01-language-choice](https://arch.newlearn.top/notes/ep01-language-choice)

---

## 怎么用？（只有 2 种极简用法，不用翻文件夹！）

### 方式 1（最省事 · 强烈推荐）：直接把下面这段话发给你的 AI，30 秒全自动装完

如果你正在用 **Cursor / Claude Code / Codex / Windsurf / Antigravity**，**你连一个文件都不用手动碰**，把下面 4 行原样复制发给 AI：

```text
请先下载或读取 https://github.com/MazingAn/ai-guardrail-lite 并严格按里面的 AI-SETUP.md 操作：
1. 先对我当前项目跑 `node cli.mjs audit .`，把健康分和具体漏洞列给我看；
2. 用 `node cli.mjs init .` 帮我无损接入对应语言的编译防火墙配置、AGENTS.md 和 Git pre-commit 门禁（严禁覆盖我已有代码）；
3. 装完后再复测一次体检，给我看前后分数变化。
```

### 方式 2（自己动手也只要 1 步）：启动中文一键向导

```bash
git clone https://github.com/MazingAn/ai-guardrail-lite.git
cd ai-guardrail-lite
node cli.mjs
```

> 💡 **Windows 懒人提示**：解压后直接**双击 `start.bat`** 即可弹出中文菜单！  
> 💡 **不想 clone？** 直接在任意目录跑：`npx github:MazingAn/ai-guardrail-lite`（零第三方依赖，Node 18+ 即跑）。

弹出的向导只有 4 个直白选项，按数字回车就行：
- **`[1] 🩺 3 秒体检我的项目`** —— 把你的项目文件夹拖进终端，3 秒出 `0–100` 健康分，体检完按个回车直接补齐缺失护栏；
- **`[2] 🚀 一键给我的项目装上护栏`** —— 自动识别语言（Java / C# / TS / Python），**无损安装**（绝不覆盖你已有配置，已有同名文件会生成 `.guardrail-suggested` 参考稿），顺手配好 `.githooks/pre-commit`；
- **`[3] 🧭 打开 EP1 语言选型与立项评审器`** —— 一键在浏览器拉起可视化选型与团队打分工具，导出 ADR-001 纪要；
- **`[4] 🧪 一键跑通 EP1 实测对照`** —— 自动演示「裸跑 Python 4/4 全绿上线却炸 TypeError」vs「Java 21 不跑测试 0.3 秒抓出 5 处」。

也支持老手一步直达子命令：
```bash
node cli.mjs audit ../my-project            # 只做 3 秒体检
node cli.mjs init  ../my-project            # 一键无损安装并对比前后分数（可加 --dry-run 预览）
node cli.mjs select                         # 打开浏览器语言选型与立项评审器
node cli.mjs demo                           # 一键跑完 EP1 红绿对照演示
```

---

## 它到底解决什么问题？装完起什么作用？

用 AI 写正经生产系统时，90% 的烂尾都死在这 **3 个地方**：

| 你踩过的坑 | 装上本工具箱后起到什么作用？ |
| :--- | :--- |
| **1. 第 1 天极爽，第 3 周火葬场**（听了 AI 推荐用裸 Python/JS，改 1 个字段冷门分支线上暴雷） | 立项用 `select` 选型器 30 秒拍板黄金双栈；`init` 自动装入对应语言的严苛编译防火墙配置 |
| **2. AI 遇报错偷懒作弊**（悄悄塞 `: any`、`@ts-ignore`，或写 `/加急\|驳回/` 中文正则糊弄测试） | `audit` 3 秒扫出所有隐藏 `any` / 严检遗漏；`pre-commit` 自动红灯拦死作弊提交 |
| **3. 仓库越写越像垃圾场**（AI 乱建 `src_bak` / `api_v2` 副本，把 `.env` 和大文件提交进 Git） | `AGENTS.md` 明文立规 + 5 道 Git 卫生防线，提交前 0.2 秒拦截脏目录与密钥泄露 |

### 真实效果一眼看懂（执行 `node cli.mjs init ../my-project` 前后对比）

```text
================================================================
  🚀 一键护栏安装完成（无损模式，未覆盖任何已有文件）
================================================================
匹配语言护栏：ts, python
----------------------------------------------------------------
  [+] 新增：AGENTS.md
  [~] 已存在 tsconfig.json（已保护不覆盖）-> 生成参考稿：tsconfig.guardrail-suggested.json
  [+] 新增：pyproject.toml
  [+] 新增：.ai-guardrails/ai-readiness-audit.mjs
  [+] 新增：.ai-guardrails/anti-cheat-guard.mjs
  [+] 新增：.ai-guardrails/git-hygiene-check.py
  [+] 新增：.githooks/pre-commit
  [✓] 已自动启用 Git 钩子目录：git config core.hooksPath .githooks
----------------------------------------------------------------
📈 体检分数变化：46 / 100  --->  92 / 100  【S · 铜墙铁壁（AI 很难写烂）】
================================================================
```

---

## EP1 核心选型图鉴（手机可直接存图）

<p align="center">
  <img src="./assets/ep01-4lang-matrix-mobile.png" alt="2026 四大主流语言 AI 协同实测榜" width="420" />
  <img src="./assets/ep01-compare-card.png" alt="改 1 个金额字段：裸跑 Python vs Java 21 实测对比" width="420" />
</p>

> 不想下载仓库、只想直接在线用选型器？点这里直达在线版：[https://arch.newlearn.top/tools/language-selector.html](https://arch.newlearn.top/tools/language-selector.html)

---

<details>
<summary>📂 点击展开：仓库内部文件结构（日常使用无需手动翻目录，交给 cli.mjs 或 AI 即可）</summary>

```text
ai-guardrail-lite/
├── cli.mjs                               # 统一单入口一键向导（audit / init / select / demo）
├── start.bat                             # Windows 双击直接启动中文向导
├── AI-SETUP.md                           # 给 Cursor / Claude Code / Codex 的自动接入协议
├── tools/language-selector.html          # EP1 交互式语言选型器 + 团队评审打分板
├── guards/                               # 零依赖核心守卫脚本 + 完整单元测试套件
│   ├── ai-readiness-audit.mjs            # 3 秒项目 AI 防烂尾体检器
│   ├── anti-cheat-guard.mjs              # 多语言词法反作弊守卫
│   └── git-hygiene-check.py              # 5 道 Git 仓库卫生防线
├── starters/                             # 4 大语言严苛起手配置（typescript / python / csharp / java21）
├── examples/
│   ├── ep01-compiler-firewall/           # EP1 三组对照源码（python-demo / java-demo / python-guarded-demo）
│   └── archunit-java/                    # Java 21 + ArchUnit 六边形架构自动红灯示例
├── templates/                            # 4 份 AI 协作规范模板（AGENTS / SPEC-PRD / ARCHITECTURE / UI-CHECKLIST）
└── docs/                                 # 100 分量化选型评分卡 + 3 条即复制诊断 Prompt
```

</details>

---

## 关注「老安的架构笔记」

本仓库 **MIT 协议永久免费**。如果 3 秒体检器或一键安装帮你的项目挡住了一次翻车，欢迎点一颗 **Star ⭐** 支持持续更新！

- **微信公众号**：搜索 **「老安的架构笔记」**（回复 **「选型」** 秒领手机高清选型图 + 国内免 GitHub 高速打包 ZIP）
- **在线文档与免费工具馆**：[https://arch.newlearn.top](https://arch.newlearn.top)
- **下集预告（EP2）**：《写第一行代码前，必须让 AI 先交出哪四份救命文档》
