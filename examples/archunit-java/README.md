# FlowDesk Java 21 LTS + ArchUnit 六边形架构守卫示例

本示例演示如何用 **Java 21 LTS + Maven + ArchUnit 1.5.1**，在构建期 3 秒内自动拦住 AI 写 Java 代码时最常见的两类“偷懒越界”行为：

1. **跨层腐化**：`domain` / `application` 偷引 `infrastructure`、Spring 框架（`org.springframework..`）、JPA（`jakarta.persistence..`）或 JDBC/SQL（`java.sql..`）。
2. **面向测试作弊**：在 `domain` / `application` 中偷用 `java.util.regex.Pattern`、`String.matches` / `replaceAll` 或中文关键词判断替代强类型状态机。

---

## 目录结构（战略 DDD 六边形最小闭环）

```text
src/
├── main/java/com/flowdesk/ticket/
│   ├── domain/                  # 纯领域模型：TicketId (record)、TicketStatus (enum)、Ticket (状态机)
│   ├── application/             # 用例编排 + 出站端口：TicketRepository、ApproveTicketUseCase
│   └── infrastructure/          # JDBC 出站适配器：JdbcTicketRepository（唯一允许碰 java.sql）
└── test/java/com/flowdesk/
    ├── architecture/
    │   ├── FlowDeskArchitectureTest.java    # 6 条 ArchUnit 字节码级硬规则
    │   └── AntiChineseRegexSourceTest.java  # 源码级中文正则/关键词路由防线
    └── ticket/domain/
        └── TicketDomainTest.java            # 零框架纯领域单测
```

---

## 本地运行方式（需 JDK 21+ 与 Maven 3.9+）

```bash
cd examples/archunit-java
mvn test
```

预期结果：所有单测与 ArchUnit 架构规则全部绿灯通过（`BUILD SUCCESS`）。

---

## 30 秒破坏实验（亲眼看“自动红灯门禁”即时报错）

任选以下一条破坏动作，再运行 `mvn test`：

1. **模拟 AI 在领域层偷写 SQL**：在 `Ticket.java` 中加入 `import java.sql.Connection;` 并在类体声明 `private Connection leakedConn;`（仅写未使用的 import 会被 `javac` 擦除而不进入字节码）→ `FlowDeskArchitectureTest#domain_must_be_pure_and_independent` 立刻红灯阻断。
2. **模拟 AI 在用例层直连适配器**：让 `ApproveTicketUseCase.java` 直接声明并引用 `JdbcTicketRepository` → `application_must_not_depend_on_infrastructure_or_frameworks` 立刻红灯阻断。
3. **模拟 AI 在领域层偷写中文正则**：在 `Ticket.java` 中调用 `Pattern.compile("紧急|加急")` 或 `title.matches(".*加急.*")` → `domain_and_application_must_not_use_regex_apis`、`domain_and_application_must_not_call_string_regex_methods` 与 `AntiChineseRegexSourceTest` 同时红灯阻断！
