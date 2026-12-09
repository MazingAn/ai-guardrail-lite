# TypeScript 严格防火墙起手包（30 秒接入）

## 它解决什么问题？
AI 写 TypeScript 时最常见的两个翻车点：
1. 默认 `tsconfig` 没开 `strict` 或 `noUncheckedIndexedAccess`，数组越界、字段为 `undefined` 上线才炸；
2. AI 一遇到类型报错，就偷懒塞一个 `: any`、`as any` 或 `// @ts-ignore` 糊弄通过。

## 怎么用（30 秒）
1. 将 `tsconfig.strict.json` 复制为项目根目录 `tsconfig.json`（或用 `"extends"` 继承）；
2. 将 `eslint-anti-any.fragment.mjs` 里的规则并入你的 ESLint 配置；
3. 在 `package.json` 加一条门禁脚本，并在每次 AI 改完代码后运行：
   ```json
   {
     "scripts": {
       "guard": "tsc --noEmit && eslint src/ && node guards/ai-readiness-audit.mjs ."
     }
   }
   ```
