# C# / .NET 8–10 严格防火墙起手包（30 秒生效）

## 它解决什么问题？
现代 C# 的编译器与 Roslyn 分析器极其强悍，但很多模板项目默认不把警告当报错，导致 AI 忽略一堆可空警告 (`CS8602`) 或未等待异步任务 (`CS4014`)，上线后照样炸 `NullReferenceException`。

## 怎么用（30 秒）
1. 将 `Directory.Build.props` 和 `.editorconfig` 复制到你的 `.sln` 解决方案根目录（不用挨个修改子 `.csproj`）；
2. 运行 `dotnet build` 验证，所有子项目立即生效；
3. 进阶分层边界推荐在测试工程引入 `NetArchTest.Rules` 或 `ArchUnitNET`，锁死 `Domain` 层零数据库/Web 框架侵入。
