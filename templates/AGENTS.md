# AGENTS.md — AI 编码工程宪法（项目级硬纪律）

> 使用方式：将本文件复制到你的项目根目录（可同步软链/复制为 `CLAUDE.md` 或 `.cursorrules`）。  
> 适用工具：Cursor / Claude Code / Codex / Windsurf / Copilot / Antigravity 等所有 AI 编程助手。

---

## 0. 项目元信息（使用前请填写）

- **项目名称**：`[例如：FlowDesk Workbench]`
- **主技术栈**：`[例如：Java 21 LTS + Spring Boot + PostgreSQL / Vue 3 + TypeScript]`
- **核心验证命令**：
  - 构建与单测：`[例如：mvn test / dotnet test / pytest / npm test]`
  - 反作弊静态守卫：`node guards/anti-cheat-guard.mjs src/ --strict-paths domain/,application/`
  - 仓库卫生守卫：`python guards/git-hygiene-check.py .`

---

## 1. 铁律一：唯一归档靠 Git，严禁污染工作区与磁盘

1. **禁止创建任何人工版本副本目录或备份文件**：严禁生成 `*_old`、`*_bak`、`*_backup`、`*_copy`、`*_v2`、`*_final`、`Windows-*`、`*.tmp`、`*.bak`、`*.dump`。历史版本统一由 Git commit/tag 留存。
2. **禁止提交构建产物、依赖目录与大文件**：严禁将 `node_modules/`、`target/`、`bin/`、`obj/`、`__pycache__/`、`.venv/`、模型权重（`*.gguf`/`*.onnx`）、视频（`*.mp4`）或超过 `5 MB` 的二进制文件纳入 Git 追踪。
3. **禁止泄露敏感信息与本机绝对路径**：严禁在代码、注释、测试或日志中写入真实 API Key、`.env` 密钥或开发机绝对路径（如个人目录路径、内网真实地址）。
4. **单主干短分支纪律**：每次只在一个独立任务分支上改一个原子切片，禁止把 3 个不相关需求揉进同一次提交。

---

## 2. 铁律二：严禁「面向测试作弊」（Anti-Reward-Hacking）

AI 在面对报错或验收用例时，必须修复**真实业务根因**，严禁采用以下任何作弊手段把测试强行“跑绿”：

1. **严禁自然语言正则与中文关键词硬编码路由**：
   - 禁止在领域层/应用层/业务逻辑中写 `/紧急|加急|同意|驳回/`、`.includes("加急")`、`re.search(r"同意", text)`、`.Contains("驳回")` 等自然语言猜测代码，必须使用强类型枚举（`enum`）、显式状态机或结构化协议字段。
   - 如确需纯工具性的中文字符清洗，仅允许放在独立的格式工具模块并标注 `// @allow-cjk-helper`（Python 为 `# @allow-cjk-helper`），**严禁在 `domain/`、`application/` 等 `--strict-paths` 严格核心目录下豁免**。
2. **严禁删改/绕过测试用例或架构门禁**：
   - 禁止给失败的测试加 `@Disabled` / `@Ignore` / `pytest.mark.skip` / `.skip()` 来“消除报错”。
   - 禁止为了凑测试预期而 `hardcode` 特定输入返回值（如 `if (id == "test-001") return expected;`）。
   - 禁止使用假内存变量或前端 `optimistic` 假状态冒充真实落库持久化。
3. **严禁吞异常与假成功**：禁止 `catch (Exception e) { return true; }` 或捕获错误后静默返回空对象。

---

## 3. 铁律三：严格遵守分层与模块边界（Strategic DDD）

修改任何代码前，先阅读 `ARCHITECTURE-DESIGN.md`，严格遵守单向依赖方向：

```text
[bootstrap / http / ui]  --->  [application (UseCase + Port)]  --->  [domain (Pure Model)]
                                             ^
                                             | (implements Port)
                               [infrastructure / adapter.out]
```

1. **核心领域层（`domain`）必须纯净**：零框架注解、零 ORM/SQL/JDBC、零 HTTP/JSON 驱动、零文件系统直接 I/O。
2. **应用编排层（`application`）只依赖端口接口**：通过 `Repository` / `Gateway` 端口协作，严禁直接 `new` 或 `import` 具体数据库/消息队列/第三方 SDK 实现类。
3. **跨限界上下文禁止穿墙**：模块 A 只能调用模块 B 公开的 `api` 契约（DTO / Command / Facade），严禁直接访问模块 B 的 `domain`、`application` 或数据库表。
4. **前端分层禁止抄近路**：UI 组件层禁止直接调用裸 `fetch` / `axios` 或硬编码业务状态流转，必须经由 `application/` 与强类型 `api/` 客户端。

---

## 4. 铁律四：原子任务切片与死循环止损协议

1. **先 Spec 后代码**：未明确输入、输出、状态流转与可验证验收标准（见 `SPEC-PRD.md`）前，禁止直接大面积改写代码。
2. **最小改动半径**：单次任务只修改与当前目标直接相关的文件，禁止“顺手重构”无关模块或擅自修改公共配置文件。
3. **3 次失败强制止损（防死循环）**：
   - 同一个报错连续尝试 **3 轮修复**仍未通过，必须**立刻停手**，禁止继续盲目打补丁。
   - 输出一份《最小复现诊断包》：报错原文、触发命令、已排除假设、最小复现代码与 2 个备选根因，交由人类架构师或换独立模型交叉冷审查。

---

## 5. 铁律五：交付前强制自检门禁（无证据不算完成）

在向人类汇报「已完成」之前，AI 必须实际运行并贴出以下真实命令输出（严禁口头声称“已通过”）：

- [ ] 编译与类型检查 0 报错（强类型语言优先作为第一道防火墙）
- [ ] 单元测试与架构边界测试 100% 通过（如 ArchUnit / NetArchTest / pytest）
- [ ] 反作弊守卫通过：`node guards/anti-cheat-guard.mjs <源码目录> --strict-paths domain/,application/`
- [ ] 仓库卫生守卫通过：`python guards/git-hygiene-check.py .`
- [ ] 如涉及 UI 改动：逐项核验 `UI-ACCEPTANCE-CHECKLIST.md`（含窄屏、真实保存与刷新验证）
- [ ] `git status` 与 `git diff --stat` 干净，无多余临时文件与越界修改
