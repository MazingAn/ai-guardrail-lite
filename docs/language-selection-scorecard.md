# AI 时代技术栈量化选型与立项评审卡（EP1 配套）

> **适用前提（零语言鄙视链）**：写 30 行数据清洗脚本、算法原型或一次性小工具，Python 与纯 JS 依然是最快的选择。本评分卡仅面向**借助 AI 协作开发、生命周期超过 3 个月、会持续跨模块演进的正经生产系统**。  
> **互动版评审工具**：直接用浏览器打开 [`../tools/language-selector.html`](../tools/language-selector.html)（纯本地离线运行，可调权重、一键导出 ADR-001 立项评审纪要与定制版 `AGENTS.md`）。

---

## 一、四大主流语言 100 分量化评分基线

| 评估维度 | 权重 | Java 21/25 LTS | C# / .NET 8–10 | TypeScript (Node) | Python 3.11+ | 面向 AI 长周期迭代的核心观察 |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **1. 编译期幻觉拦截力** | 30 | **29** | **29** | 23 | 13 | 强编译语言改字段/签名 0.3 秒标红冷门分支；裸 Python 运行期才炸 |
| **2. 架构边界护栏成熟度** | 25 | **25** | **24** | 17 | 14 | ArchUnit / NetArchTest 直接在字节码层守死分层与循环依赖 |
| **3. AI 语料与范式稳定度** | 20 | **19** | 17 | 18 | **19** | 主流企业分层范式统一，AI 生成代码漂移极低 |
| **4. 团队协作与国内生态** | 15 | **15** | 11 | 13 | 13 | 国内后端招聘池、镜像基建与中台组件惯性 |
| **5. 原型与黑盒脚本效率** | 10 | 7 | 7 | 9 | **10** | 数据处理、隔离库黑盒验收与 AI 胶水脚本，Python 无可替代 |
| **加权总分** | **100** | **95（主业务首选）** | **88（.NET 团队首选）** | **80（前端/轻量全栈）** | **69（外围特种兵）** | **推荐组合：强类型主干 + Python 外围特种兵** |

---

## 二、开立项评审会必问的 5 个问题（直接照念）

在敲下第一行代码前，把下面 5 个问题在立项评审会上逐条签字确认，能直接避开 80% 的“第 3 周重构火葬场”：

1. **项目到底活多久？** 超过 3 个月且会多人/多模块迭代的核心业务，原则上禁止用无严格类型检查的裸 Python / 裸 JS 裸奔。
2. **第一道编译/类型门禁命令是什么？**（必须能写进 `pre-commit` 和 CI，例如 `javac` / `mvn test` / `dotnet build` / `tsc --noEmit` / `mypy --strict`）
3. **如何封死 AI 逃避类型检查的后门？**（TS 禁 `any` & `@ts-ignore`；Python 禁裸 `dict[str, Any]` & 滥用 `# type: ignore`；C# 禁关闭 `Nullable`）
4. **外围黑盒验收谁来做？** 强类型主干与独立黑盒验收脚本物理分离（推荐 Python 做黑盒冒烟），严禁让写代码的同一个 AI 单独当裁判。
5. **如果这是已有动态语言老项目，止血路线是什么？** 严禁冲动推翻重写——按「Day 1 锁 API 进出口 → Week 1 只对 `git diff` 增量文件卡严格类型 → 持续挂 `AGENTS.md` + 守卫钩子」三步渐进落地。

---

## 三、各语言对应的开箱起手护栏位置

- **TypeScript**：[`starters/typescript-strict/`](../starters/typescript-strict/)
- **Python（扛核心业务补护栏版）**：[`starters/python-guarded/`](../starters/python-guarded/)
- **C# / .NET 8–10**：[`starters/csharp-strict/`](../starters/csharp-strict/)
- **Java 21 LTS**：[`starters/java21-strict/`](../starters/java21-strict/) + [`examples/archunit-java/`](../examples/archunit-java/)
