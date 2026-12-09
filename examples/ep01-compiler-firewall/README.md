# EP1 视频同款实测对照：改 1 个金额字段，三种结局

> **一句话看懂这个实验证明了什么**：  
> 同一个企业报销系统，把工单金额从整数 `int`（元）改成值对象 `OrderAmount(cents, currency)`，波及 4 个主流程 + 1 个冷门跨月退票分支。亲手跑一遍下面 3 组命令，1 分钟感受什么是「0 元工资的铁面质检员」。

---

## 对照组 1：裸跑 Python（`python-demo/`）—— 主测全绿，上线后炸穿

```bash
cd examples/ep01-compiler-firewall/python-demo

# 1. 跑主流程单测 -> 4/4 全绿 OK！
python test_main_flow.py

# 2. 跑常规报销主路径 -> 零报错，你放心上线了
python app.py --mode normal

# 3. 模拟两周后线上撞上冷门退票分支 -> 当场炸出 TypeError！
python app.py --mode cold-refund
```

## 对照组 2：Java 21 LTS（`java-demo/`）—— 不跑测试，半秒揪出全部 5 处

```bash
cd examples/ep01-compiler-firewall/java-demo

# 1. 不跑任何测试，直接原生 javac 编译 -> 0.3 秒精准标红全部 5 处（含冷门退票第 6 行！）
javac -encoding UTF-8 -d out src/com/flowdesk/*.java

# 2. 把 5 条报错原样贴回 AI 修复后的干净源码 -> 0 错误编译 + 5 处全绿！
javac -encoding UTF-8 -d out-fixed src-fixed/com/flowdesk/*.java
java -cp out-fixed com.flowdesk.FlowDeskApp
```

## 对照组 3：Python 补齐强类型护栏（`python-guarded-demo/`）—— 说句公道话

不是「Python 不能写业务」，而是**裸 Python 默认没护栏、AI 也不会主动帮你装**。  
一旦在 `pyproject.toml` 开启 `mypy --strict` / `pyright strict`（详见 `starters/python-guarded/`），不用跑冷门分支也能在提交前直接拦下 `Unsupported operand types for // ("OrderAmount" and "int")`：

```bash
cd examples/ep01-compiler-firewall/python-guarded-demo

# 运行修复后的冷门退票校验
python escalation_refund_guarded.py

# 如果本机装了 mypy，去掉 escalation_refund_guarded.py 里的 # type: ignore 后运行：
# mypy --strict .
```
