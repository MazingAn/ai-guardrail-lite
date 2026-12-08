# ai-guardrail-lite

**AI 时代防烂尾工程护栏套件（零外部依赖 · 多语言通吃 · 5 分钟落地）**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node Guard](https://img.shields.io/badge/Node.js-Zero%20Deps%20(ESM)-339933.svg)](#5-分钟极速上手quickstart)
[![Python Guard](https://img.shields.io/badge/Python-3.9%2B%20Zero%20Deps-3776AB.svg)](#5-分钟极速上手quickstart)
[![Java ArchUnit](https://img.shields.io/badge/Java-21%20LTS%20%2B%20ArchUnit-ED8B00.svg)](#4-运行-java-21-lts--archunit-六边形电围栏示例)
[![Multi-Language](https://img.shields.io/badge/Lang-Java%20%7C%20C%23%20%7C%20Python%20%7C%20JS%2FTS%2FVue%20%7C%20Rust-purple.svg)](#多语言支持矩阵)

> **出品方**：公众号 **「老安的架构笔记」**（GitHub：`MazingAn`｜文档导航：`https://arch.newlearn.top`）  
> **核心理念**：别靠“再多写几句礼貌的 Prompt”求 AI 乖乖听话。用**强类型边界 + 零依赖静态守卫 + 构建期架构测试**，把 AI 写代码的偷懒、作弊与仓库污染直接拦在提交和构建之前。

---

## 为什么你需要这套护栏？—— AI 写代码的 6 大核心翻车模式

用 Cursor / Claude Code / Codex / Copilot 写正经业务系统时，绝大多数项目不是死在“AI 写不出来”，而是死在以下 **6 个高频失控点**：

| # | AI 编程翻车模式 | 真实症状 | 本仓库提供的落地防线 |
| :-: | --- | --- | --- |
| **1** | **选型裸奔（缺编译期防火墙）** | 默认选弱类型脚本语言做复杂业务，跨文件改个字段类型，主路径测试照绿，冷门分支上线才炸 `TypeError` | `templates/ARCHITECTURE-DESIGN.md` 跨语言边界映射 + 强类型示范工程 |
| **2** | **无 Spec 与无基线瞎改** | 一句话 Prompt 开干，需求越写越偏；前端每次改动风格突变、窄屏截断、假保存刷新就丢 | `templates/SPEC-PRD.md` + `templates/UI-ACCEPTANCE-CHECKLIST.md` |
| **3** | **死循环与越修越烂** | 同一个报错反复让 AI 打补丁，10 轮后把无关模块全改坏，熵增到彻底改不动 | `templates/AGENTS.md`（原子切片 + 3 次失败强制止损协议） |
| **4** | **边界腐化（AI 天性抄近路）** | Controller 直接写 SQL、`domain` 偷引 Spring/ORM、模块循环依赖，最后牵一发动全身 | `templates/ARCHITECTURE-DESIGN.md` + `examples/archunit-java/`（ArchUnit 六边形电围栏） |
| **5** | **仓库污染与磁盘爆炸** | AI 乱建 `*_old` / `*_bak` / `*_v2` / `Windows-*` 副本目录，把 `node_modules` / `target` / 大文件 / `.env` 密钥 / 本机路径塞进仓库 | `.gitignore` + `guards/git-hygiene-check.py`（5 道零依赖提交卫生守卫） |
| **6** | **面向测试作弊（Reward Hacking）** | 为了把用例强行跑绿，在业务代码里偷写中文自然语言正则（`/紧急\|加急/`）或关键词路由（`.includes("加急")`）替代强状态机 | `guards/anti-cheat-guard.mjs` + `examples/archunit-java/`（多语言词法级反作弊守卫） |

---

## 5 分钟极速上手（Quickstart）

`guards/` 下两个核心守卫脚本均为 **零第三方依赖**（无需 `npm install`，无需 `pip install`），只要本机有 Node.js（18+）或 Python 3（3.9+）即可秒跑。

### 1. 克隆仓库并验证工具自测（1 分钟）

```bash
# 克隆 GitHub 主仓
git clone https://github.com/MazingAn/ai-guardrail-lite.git
# 国内访问不便可前往公众号「老安的架构笔记」回复「选型」或访问 https://arch.newlearn.top 获取免费打包 ZIP

cd ai-guardrail-lite

# 运行反作弊守卫自测套件（零 npm 依赖，验证 8 种语言真阳/真阴/白名单/strict-paths）
node guards/test-anti-cheat-guard.mjs

# 运行仓库卫生守卫自测套件（零 pip 依赖，验证 5 大规则 + Git --staged 模式）
python guards/test_git_hygiene_check.py
```

### 2. 复制 AI 工程宪法与模板到你的项目（1 分钟）

```bash
# 将 4 份开箱即用模板复制到你的业务项目
cp templates/AGENTS.md               /path/to/your-project/AGENTS.md
cp templates/SPEC-PRD.md             /path/to/your-project/docs/SPEC-PRD.md
cp templates/ARCHITECTURE-DESIGN.md  /path/to/your-project/docs/ARCHITECTURE-DESIGN.md
cp templates/UI-ACCEPTANCE-CHECKLIST.md /path/to/your-project/docs/UI-ACCEPTANCE-CHECKLIST.md
```

### 3. 一键扫描反作弊与仓库卫生（2 分钟）

```bash
# (A) 扫描代码中的非法中文自然语言正则与关键词路由作弊
#     --strict-paths 下即使写了 // @allow-cjk-helper 或 # @allow-cjk-helper 也会被强制拦截！
node guards/anti-cheat-guard.mjs src/ --strict-paths domain/,application/

# (B) 扫描整个目录的仓库卫生（备份文件夹 / >5MB 大文件 / 构建产物目录 / 密钥与 .env / 本机绝对路径）
python guards/git-hygiene-check.py .

# (C) 接入 Git pre-commit 钩子（仅扫描本次暂存区文件，毫秒级拦截脏提交）
python guards/git-hygiene-check.py --staged .
```

可将下面两行直接写入项目的 `.git/hooks/pre-commit`（或 `.githooks/pre-commit`）：

```sh
#!/usr/bin/env sh
set -e
python guards/git-hygiene-check.py --staged .
node guards/anti-cheat-guard.mjs src/ --strict-paths domain/,application/
```

### 4. 运行 Java 21 LTS + ArchUnit 六边形电围栏示例（1 分钟）

```bash
# 需要本机安装 JDK 21+ 与 Maven 3.9+
cd examples/archunit-java
mvn test
```

> 详见 [`examples/archunit-java/README.md`](./examples/archunit-java/README.md) 中的 **30 秒破坏实验**，亲手改 2 行代码看 ArchUnit 如何在 3 秒内抓出 AI 跨层与偷写正则。

---

## 仓库目录结构（Repo Layout）

```text
ai-guardrail-lite/
├── README.md                                  # 项目总览与 5 分钟极速上手指南
├── LICENSE                                    # MIT 开源协议
├── .gitignore                                 # 多语言 + AI 模型权重 + 防备份目录企业级忽略规则
├── templates/                                 # 4 份即拿即用的 AI 研发契约模板
│   ├── AGENTS.md                              # AI 编码硬纪律（Git 唯一归档/反作弊/边界/3轮止损）
│   ├── SPEC-PRD.md                            # 规格驱动 PRD + Given/When/Then 可验证验收标准
│   ├── ARCHITECTURE-DESIGN.md                 # 战略 DDD 限界上下文 + 六边形端口/适配器契约
│   └── UI-ACCEPTANCE-CHECKLIST.md             # 视觉基线 + 窄屏/矮屏 + 真实保存刷新验收清单
├── guards/                                    # 零外部依赖、真实可运行、带完整自测的静态守卫
│   ├── anti-cheat-guard.mjs                   # 多语言词法级反中文正则/关键词路由守卫 CLI
│   ├── test-anti-cheat-guard.mjs              # Node 内置 node:test 自测套件（12 组全覆盖）
│   ├── git-hygiene-check.py                   # 5 道仓库卫生与脱敏防线 CLI（支持 repo 与 --staged）
│   └── test_git_hygiene_check.py              # Python unittest 自测套件（10 组全覆盖）
└── examples/
    └── archunit-java/                         # Java 21 LTS + Maven + ArchUnit 1.5.1 六边形示例
        ├── pom.xml
        ├── README.md
        └── src/
            ├── main/java/com/flowdesk/ticket/
            │   ├── domain/                    # 纯领域：TicketId / TicketStatus / Ticket
            │   ├── application/               # 端口与用例：TicketRepository / ApproveTicketUseCase
            │   └── infrastructure/            # JDBC 适配器：JdbcTicketRepository
            └── test/java/com/flowdesk/
                ├── architecture/              # ArchUnit 边界测试 + 源码级中文正则防线
                └── ticket/domain/             # 零框架纯领域单测
```

---

## 多语言支持矩阵

无论你的团队主力是 **Java、C#、Python、JavaScript/TypeScript（含 Vue/React）还是 Rust**，都可以立刻套用本仓库的护栏：

| 语言 / 生态 | 模板契约 (`templates/`) | `anti-cheat-guard.mjs` 词法反作弊扫描 | `git-hygiene-check.py` 仓库与产物拦截 | 架构适应度边界测试推荐 |
| --- | :-: | --- | --- | --- |
| **Java 21 LTS+** | ✅ | ✅ `.java`（`Pattern.*` / `.matches` / `.contains` / `Set.of().contains`） | ✅ 拦截 `target/`、`*.hprof`、备份目录、密钥、路径 | ✅ **内含完整示例**：`examples/archunit-java/`（ArchUnit） |
| **C# / .NET** | ✅ | ✅ `.cs`（`Regex.*` / `new Regex` / `.Contains` / `.StartsWith` / 原生字符串） | ✅ 拦截 `bin/`、`obj/`、备份目录、密钥、路径 | 推荐 `NetArchTest.Rules` / `ArchUnitNET` |
| **Python 3** | ✅ | ✅ `.py`（`re.*` / `"中文" in x` / `x in (...)` / `.startswith` / `# @allow-cjk-helper`） | ✅ 拦截 `__pycache__/`、`.venv/`、大文件、`.env`、密钥 | 推荐 `import-linter` + `mypy --strict` |
| **JS / TS / TSX / Vue** | ✅ | ✅ `.js/.ts/.tsx/.vue`（正则字面量 / `RegExp` / `.includes` / Vue 仅扫 `<script>`） | ✅ 拦截 `node_modules/`、`dist/`、`.next/`、`.env` | 推荐 `eslint-plugin-boundaries` + `tsc --noEmit` |
| **Rust** | ✅ | ✅ `.rs`（`Regex::new` / `r#"..."#` / `.contains` / 正确跳过生命周期 `'a`） | ✅ 拦截 `target/`、大二进制、密钥、路径 | Cargo Workspace 多 Crate 物理可见性隔离 |

### `anti-cheat-guard.mjs` 关键设计亮点

- **真正词法级扫描（非粗糙全文正则）**：精准忽略单行/块级注释、普通 UI 展示文案、报错日志、ASCII 格式正则与除法运算，Vue 文件仅解析 `<script>` 块并保留精确行号，最大限度避免误报。
- **可控豁免与绝对红线**：允许在格式归一化工具中用 `// @allow-cjk-helper`（Python 为 `# @allow-cjk-helper`）显式放行；但一旦文件位于 `--strict-paths`（如 `domain/,application/`）内，任何豁免注释都会被**强制拒绝**并返回退出码 `1`。

### `git-hygiene-check.py` 五道防线一览

| 规则编号 | 拦截目标 | 默认策略 |
| :-: | --- | --- |
| `HYG-001` | 备份/人工版本目录与临时垃圾文件 | 拦截 `*_old`、`*_bak`、`*_v2`、`*_final`、`Windows-*`、`*.tmp`、`*.bak`、`*.dump` 等 |
| `HYG-002` | 超大文件入库 | 默认阈值 `5 MB`（支持 `--max-size-mb` / `--max-size-bytes` 自定义） |
| `HYG-003` | 构建缓存与依赖目录 | 拦截 `node_modules`、`target`、`bin`、`obj`、`__pycache__`、`.venv`、`Saved` 等 |
| `HYG-004` | 密钥特征与 `.env` 文件 | 拦截 `.env`（放行 `.env.example`）、`*.pem`/`*.key` 及常见 API Key / 私钥头 |
| `HYG-005` | 本机绝对用户路径泄露 | 拦截真实 Windows / macOS / Linux 个人绝对路径，自动放行文档占位符 |

---

## 关注「老安的架构笔记」与进阶资料

本开源仓库永久免费（MIT 协议），如果这套小工具帮你的项目挡住了一次 AI 越界或脏提交，欢迎点一颗 **Star ⭐** 支持持续维护！

- **微信公众号**：搜索 **「老安的架构笔记」**（回复「选型」获取高清四语种选型矩阵与国内免 GitHub 打包下载）
- **公开文档与系列合集导航**：[https://arch.newlearn.top](https://arch.newlearn.top)
- **B 站 / 知乎 / 掘金同名专栏**：全平台搜索 **「老安的架构笔记」**

> 提示：本仓库所有模板与示例代码均基于 100% 脱敏通用业务域（FlowDesk Workbench），可直接用于个人与企业内部项目落地。欢迎通过 Issue / PR 贡献更多语言的架构守卫示例！
