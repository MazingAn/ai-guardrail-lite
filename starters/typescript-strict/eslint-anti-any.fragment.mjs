/**
 * Drop these rules into your eslint.config.mjs / .eslintrc to seal off
 * AI's favorite TypeScript escape hatches (`any`, `@ts-ignore`, `@ts-nocheck`).
 */
export const aiGuardrailTsRules = {
  // 禁止 AI 遇报错顺手甩 any 逃避类型检查
  "@typescript-eslint/no-explicit-any": "error",

  // 禁止 AI 偷偷加 // @ts-ignore 或 // @ts-nocheck 静默屏蔽红线
  "@typescript-eslint/ban-ts-comment": [
    "error",
    {
      "ts-ignore": true,
      "ts-nocheck": true,
      "ts-expect-error": "allow-with-description",
      minimumDescriptionLength: 12,
    },
  ],

  // 禁止无意义的类型强转与空 catch 吞异常
  "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "as" }],
  "no-empty": ["error", { allowEmptyCatch: false }],
};
