# Java 21 LTS 严格编译 + ArchUnit 架构自动红灯起手包

## 它解决什么问题？
1. 用 Java 21 `record` 替代裸 `int`/`String` 和可变 DTO，字段重构时编译器 0.3 秒精准标红全部引用；
2. 用 `pom-strict-compiler.fragment.xml` 开启 `-Xlint:all` + `-Werror`，防止 AI 留下泛型未检查警告；
3. 配合 [`../../examples/archunit-java/`](../../examples/archunit-java/) 里的 **ArchUnit 架构边界测试**，在 `mvn test` 阶段自动拦死跨层调用与自然语言正则作弊。

## 怎么用
1. 将 `pom-strict-compiler.fragment.xml` 中的 `maven-compiler-plugin` 配置片段并入你的 `pom.xml`；
2. 进入 `examples/archunit-java/` 运行 `mvn test`，30 秒亲手体验跨层红灯拦截。
