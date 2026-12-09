# Python 强类型护栏起手包（拒绝裸跑扛大业务）

## 它解决什么问题？
裸 Python 在 AI 协作里最致命的隐患：改了一个字段类型，主路径单测全绿，但某个冷门分支（例如跨月退票）在运行期才炸 `TypeError`。

## 怎么用（1 分钟）
1. 将 `pyproject.strict.toml` 的 `[tool.mypy]` / `[tool.pyright]` / `[tool.ruff]` 段落并入你的 `pyproject.toml`；
2. 核心接口入参与领域值对象参考 `order_amount_pydantic.py`，用 Pydantic v2 `strict=True, extra="forbid"` 取代裸 `dict[str, Any]`；
3. **老项目切记别一次性全量扫描劝退团队**！只对本次 `git diff` 新增或修改的文件卡严格门禁：
   ```bash
   # 新项目全量检查
   mypy .

   # 老项目增量止血（只拦 AI 新写/改过的代码）
   git diff --cached --name-only -- "*.py" | xargs -r mypy --strict
   ```
