# ARCHITECTURE-DESIGN.md — 战略 DDD 限界上下文与六边形边界契约

> 核心思想：**AI 天性趋向最短路径（直接在 Controller 写 SQL、到处跨模块引用）。架构文档不是画给人看的 PPT，而是要翻译成编译期与构建期自动拦截的“自动红灯门禁”。**

---

## 1. 战略 DDD：限界上下文地图（Bounded Context Map）

将系统拆分为高内聚、低耦合的限界上下文，明确「平台共享层」与「独立业务域」的单向关系：

```text
+-------------------------------------------------------------------+
|                      bootstrap / entrypoints                      |
|      (HTTP Controllers, CLI, Scheduled Jobs, DI Wiring)           |
+-----------------------+---------------------------+---------------+
                        |                           |
                        v                           v
        +-------------------------------+   +-------------------------------+
        |     business.ticket (工单域)    |   |   business.knowledge (知识域)  |
        |  api / domain / app / adapter |   |  api / domain / app / adapter |
        +---------------+---------------+   +---------------+---------------+
                        |  (仅允许跨模块依赖对方公开 api)     |
                        +-----------------+-----------------+
                                          v
                        +-----------------------------------+
                        |     platform (跨领域公共底座)       |
                        |  identity / audit / storage / id  |
                        |  (严禁反向依赖任何 business.*)      |
                        +-----------------------------------+
```

### 上下文职责边界表
| 上下文 | 核心职责（Owns） | 严禁越权做的事（Must NOT） | 唯一对外契约 |
| --- | --- | --- | --- |
| `ticket` | 工单生命周期、审批状态机、乐观锁版本 | 直接查写知识库表、直接拼装 HTTP 响应 | `ticket.api`（DTO / Facade） |
| `knowledge` | 知识条目、版本发布、检索索引维护 | 直接修改工单状态、绕过工单 API 查表 | `knowledge.api`（DTO / Facade） |
| `platform` | 身份上下文、不可变审计、内容寻址原件 | `import` 任何业务域类型或业务规则 | `platform.*` 稳定基础接口 |

---

## 2. 战术六边形分层：端口与适配器契约（Ports & Adapters）

每个业务限界上下文内部统一采用四层目录，依赖箭头**永远指向核心**：

```text
<context>/
├── api/            # 对外公开契约（不可变 DTO / Command / Query / Facade 接口）
├── domain/         # 纯领域模型（实体、值对象、枚举、状态机、领域异常）——零框架！
├── application/    # 用例编排（UseCase）与出站端口接口（Repository / Gateway Port）
└── infrastructure/ # 适配器实现（JDBC/SQL、外部 HTTP、MQ、文件存储）——实现 Port
```

### 层级依赖铁律矩阵（可逐条落地为 ArchUnit / NetArchTest / import-linter）

| 源层级 | 允许依赖 | 严禁依赖（构建直接失败） |
| --- | --- | --- |
| `..domain..` | 标准语言基础库（如 `java.lang`/`java.time`） | `..application..`, `..infrastructure..`, `..bootstrap..`, Spring/ORM/SQL/HTTP/JSON/Regex |
| `..application..` | `..domain..`, 本模块 `..api..`, `platform.*` | `..infrastructure..`, `..bootstrap..`, Spring Web/JPA/JDBC/SQL/Regex |
| `..api..` | 标准基础类型、值对象 | `..domain..` 内部实体、`..infrastructure..`、Web/DB 框架类 |
| `..infrastructure..` | `..application..`（实现端口）, `..domain..`, 基础设施驱动 | 其他业务域的 `domain`/`infrastructure` |
| `..bootstrap..` | 各模块 `api` / `application` / `infrastructure`（仅做装配） | 在 Controller 中直接写 SQL 或绕过用例调用 Repository |

---

## 3. 端口契约规范（Port Contract）

1. **端口由 `application` 定义，由 `infrastructure` 实现**：
   - 例：`application.TicketRepository` 声明 `Optional<Ticket> findById(TicketId id)` 与 `void save(Ticket ticket)`。
   - `infrastructure.JdbcTicketRepository` 实现该接口，负责 SQL、事务与字段映射。
2. **禁止泄露持久化细节到领域层**：
   - 领域实体禁止挂 `@Entity`、`@Table`、`@Column` 或直接持有 `Connection` / `Session` / `DbContext`。
3. **显式处理并发与幂等**：
   - 所有状态写操作必须在端口契约中显式体现乐观锁版本（`expectedVersion`）或幂等键（`idempotencyKey`）。
4. **领域层禁止自然语言正则与关键词猜测**：
   - 业务分支一律走强类型 `enum` / 值对象，禁止 `java.util.regex.Pattern`、`String.matches`、`re.search`、`.includes("中文")` 等脆弱判断。

---

## 4. 持久化、存储与演进契约

- **数据库迁移**：所有 DDL 变更必须通过顺序迁移脚本（如 `001_init.sql`, `002_add_tickets.sql`）管理，严禁依赖框架自动 `ddl-auto: update` 破坏生产表结构。
- **附件与大文件存储**：大文件采用流式上传 + SHA-256 内容寻址去重 + 同卷原子改名，严禁把大二进制存进 Git 仓库或塞进关系表 BLOB 字段。
- **跨语言适配映射表**：
  | 语言栈 | 推荐架构适应度测试工具 | 对应本仓库护栏 |
  | --- | --- | --- |
  | Java 21 LTS | ArchUnit (`archunit-junit5`) | `examples/archunit-java/` + `guards/anti-cheat-guard.mjs` |
  | C# / .NET 8+ | NetArchTest.Rules / ArchUnitNET | `guards/anti-cheat-guard.mjs` + `guards/git-hygiene-check.py` |
  | Python 3.11+ | `import-linter` + `mypy --strict` | `guards/anti-cheat-guard.mjs` + `guards/git-hygiene-check.py` |
  | JS / TS / Vue | ESLint boundary rules + `tsc --noEmit` | `guards/anti-cheat-guard.mjs` + `guards/git-hygiene-check.py` |
  | Rust | Cargo workspace crates 物理可见性隔离 | `guards/anti-cheat-guard.mjs` + `guards/git-hygiene-check.py` |

---

## 5. 架构变更评审清单（ADR 检查点）

当 AI 或开发者提出新增模块、跨层调用或引入新依赖时，必须回答以下 4 问：
1. 该依赖是否违反单向箭头（核心不能指向外层）？
2. 是否可以通过新增一个 `application` 端口接口而非直接依赖具体框架来解决？
3. 是否引入了跨限界上下文的循环依赖？
4. 新增的架构规则是否已经补写进自动化测试，防止后续 AI 改坏？
