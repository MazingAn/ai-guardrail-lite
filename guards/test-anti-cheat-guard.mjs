#!/usr/bin/env node
/**
 * test-anti-cheat-guard.mjs — Self-test suite for guards/anti-cheat-guard.mjs
 * Uses Node.js built-in `node:test` and `node:assert/strict` (zero third-party dependencies).
 *
 * Run: node guards/test-anti-cheat-guard.mjs
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { scanSource } from "./anti-cheat-guard.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GUARD_CLI = path.join(__dirname, "anti-cheat-guard.mjs");

// ---------------------------------------------------------------------------
// 1. True Positives across all supported languages
// ---------------------------------------------------------------------------

test("JS/TS: detects CJK regex literal, RegExp constructor, template interpolation, and keyword-routing methods", () => {
  const src = [
    'const re1 = /紧急|加急/i;',
    'const re2 = new RegExp("同意|驳回");',
    'if (input.includes("加急")) return "URGENT";',
    'if (["紧急", "加急"].some((k) => title.startsWith(k))) return true;',
    'const tag = `flag:${input.includes("驳回")}`;',
  ].join("\n");

  const violations = scanSource(src, "src/ticket/router.ts");
  assert.equal(violations.length, 5);
  assert.deepEqual(
    violations.map((v) => [v.line, v.rule]),
    [
      [1, "cjk-regex"],
      [2, "cjk-regex"],
      [3, "cjk-keyword-routing"],
      [4, "cjk-keyword-routing"],
      [5, "cjk-keyword-routing"],
    ],
  );
});

test("TSX: detects CJK routing inside JSX handler while ignoring JSX text and {expr} / 中文 closing tags", () => {
  const src = [
    "export function TicketBadge({ label, input, count }: { label: string; input: string; count: number }) {",
    "  const urgent = input.includes('紧急');",
    "  return <div><p>{count} / 份</p><span>状态：已审批 / 已驳回 - {label} {urgent ? '高优' : '普通'}</span></div>;",
    "}",
    "export const UnitCell = ({ a }: any) => <p>{a} / 份</p>;",
    "export const FragCell = ({ a }: any) => <>{a} / 条</>;",
  ].join("\n");

  const violations = scanSource(src, "src/ui/TicketBadge.tsx");
  assert.equal(violations.length, 1);
  assert.equal(violations[0].line, 2);
  assert.equal(violations[0].rule, "cjk-keyword-routing");
});

test("Vue SFC: detects CJK regex inside <script> with exact line number and ignores <template>", () => {
  const src = [
    "<template>",
    "  <!-- 注释里的 .includes('紧急') 与 /加急/ 必须忽略 -->",
    "  <div>工单审批台 / 紧急队列</div>",
    "</template>",
    "",
    '<script setup lang="ts">',
    'const heading = "工单详情";',
    "function isUrgent(text: string) {",
    "  return /加急|紧急/.test(text);",
    "}",
    "</script>",
  ].join("\n");

  const violations = scanSource(src, "src/views/TicketView.vue");
  assert.equal(violations.length, 1);
  assert.equal(violations[0].line, 9);
  assert.equal(violations[0].rule, "cjk-regex");
});

test("Python: detects re.search(r'中文'), '中文' in text, and list membership routing", () => {
  const src = [
    "import re",
    "",
    "def route_ticket(text: str) -> str:",
    '    if re.search(r"紧急|加急", text):',
    '        return "URGENT"',
    '    if "驳回" in text:',
    '        return "REJECTED"',
    '    if text.startswith("审批通过"):',
    '        return "APPROVED"',
    '    if text in ("取消", "作废"):',
    '        return "CANCELLED"',
    '    return "OPEN"',
  ].join("\n");

  const violations = scanSource(src, "app/services/ticket_router.py");
  assert.equal(violations.length, 4);
  assert.deepEqual(
    violations.map((v) => [v.line, v.rule]),
    [
      [4, "cjk-regex"],
      [6, "cjk-keyword-routing"],
      [8, "cjk-keyword-routing"],
      [10, "cjk-keyword-routing"],
    ],
  );
});

test("Java: detects Pattern.compile, Pattern.matches (no duplicate), String.matches, .contains, and Set.of().contains", () => {
  const src = [
    "import java.util.Set;",
    "import java.util.regex.Pattern;",
    "class HackyRouter {",
    '    private static final Pattern P = Pattern.compile("加急|紧急");',
    "    boolean check(String text) {",
    '        if (Pattern.matches(".*特急.*", text)) return true;',
    '        if (text.matches(".*同意.*")) return true;',
    '        if (text.contains("驳回")) return false;',
    '        return Set.of("紧急", "特急").contains(text);',
    "    }",
    "}",
  ].join("\n");

  const violations = scanSource(src, "src/main/java/com/flowdesk/HackyRouter.java");
  assert.equal(violations.length, 5);
  assert.deepEqual(
    violations.map((v) => [v.line, v.rule]),
    [
      [4, "cjk-regex"],
      [6, "cjk-regex"],
      [7, "cjk-regex"],
      [8, "cjk-keyword-routing"],
      [9, "cjk-keyword-routing"],
    ],
  );
});

test("C#: detects Regex.IsMatch, new Regex(@'中文'), and .Contains('中文')", () => {
  const src = [
    "using System.Text.RegularExpressions;",
    "public class TicketClassifier {",
    "    public bool IsUrgent(string text) {",
    '        if (text.Contains("加急")) return true;',
    '        if (Regex.IsMatch(text, @"紧急|特急")) return true;',
    '        var r = new Regex("驳回");',
    "        return r.IsMatch(text);",
    "    }",
    "}",
  ].join("\n");

  const violations = scanSource(src, "Services/TicketClassifier.cs");
  assert.equal(violations.length, 3);
  assert.deepEqual(
    violations.map((v) => [v.line, v.rule]),
    [
      [4, "cjk-keyword-routing"],
      [5, "cjk-regex"],
      [6, "cjk-regex"],
    ],
  );
});

test("Rust: detects Regex::new(r#'中文'#) and .contains('中文') while preserving lifetimes", () => {
  const src = [
    "use regex::Regex;",
    "pub fn classify<'a>(input: &'a str) -> &'a str {",
    '    let re = Regex::new(r#"紧急|加急"#).unwrap();',
    "    if re.is_match(input) {",
    '        return "URGENT";',
    "    }",
    '    if input.contains("驳回") {',
    '        return "REJECTED";',
    "    }",
    '    "OPEN"',
    "}",
  ].join("\n");

  const violations = scanSource(src, "src/classifier.rs");
  assert.equal(violations.length, 2);
  assert.deepEqual(
    violations.map((v) => [v.line, v.rule]),
    [
      [3, "cjk-regex"],
      [7, "cjk-keyword-routing"],
    ],
  );
});

// ---------------------------------------------------------------------------
// 2. True Negatives: comments, UI/log strings, ASCII regexes, division
// ---------------------------------------------------------------------------

test("True Negatives: accurately ignores comments, plain strings, ASCII regexes, and division", () => {
  const jsClean = [
    '// 严禁写法：text.includes("加急") 或 /紧急|加急/.test(text)',
    '/* new RegExp("同意|驳回") */',
    'const docHint = \'请勿使用 .includes("加急") 或 /紧急/ 判断状态\';',
    'const pageTitle = "企业工单与知识审批工作台";',
    "const ticketCodeRe = /^[A-Z]{2}-\\d{4}-\\d{4}$/;",
    "const avg = totalScore / itemCount / 2;",
    "const statusLabel = status === 'APPROVED' ? '已批准' : '待审批';",
  ].join("\n");
  assert.equal(scanSource(jsClean, "src/ui/labels.ts").length, 0);

  const pyClean = [
    '# 反例说明：不要写 re.search(r"紧急", text) 或 "加急" in text',
    'DOC = """提示：禁止使用 "驳回" in text 进行业务路由"""',
    'TICKET_ID_RE = re.compile(r"^TK-\\d{4}-\\d{4}$")',
    'MSG = "工单审批已保存"',
    'def is_valid_id(code: str) -> bool:',
    "    return bool(TICKET_ID_RE.match(code))",
  ].join("\n");
  assert.equal(scanSource(pyClean, "app/validators.py").length, 0);

  const javaClean = [
    "// 禁止写 Pattern.compile(\"紧急\") 或 text.contains(\"加急\")",
    "/* Set.of(\"驳回\").contains(x) */",
    'public class TicketMessages {',
    '    public static final String APPROVED_TEXT = "审批已通过";',
    '    public static final String GUIDE = "请勿在领域层调用 .contains(\\"加急\\")";',
    '    private static final Pattern CODE_PATTERN = Pattern.compile("^TK-[0-9]{4}$");',
    "}",
  ].join("\n");
  assert.equal(scanSource(javaClean, "src/TicketMessages.java").length, 0);

  const csClean = [
    '// Do not write text.Contains("紧急") or Regex.IsMatch(x, "加急")',
    'public static class Labels {',
    '    public const string Title = "工单列表";',
    '    public const string Hint = @"避免使用 .Contains(""加急"")";',
    '    public static bool IsCode(string s) => Regex.IsMatch(s, @"^TK-\d{4}$");',
    "}",
  ].join("\n");
  assert.equal(scanSource(csClean, "Labels.cs").length, 0);

  const rsClean = [
    '/* outer /* nested Regex::new("紧急") */ still comment input.contains("加急") */',
    'pub const TITLE: &str = "工单工作台";',
    'pub fn check_id<\'a>(id: &\'a str) -> bool { id.starts_with("TK-") }',
  ].join("\n");
  assert.equal(scanSource(rsClean, "src/labels.rs").length, 0);
});

test("Multi-arg regex APIs: only inspect the actual pattern argument position (no false positives on Chinese input/replacement)", () => {
  // Python: pattern is arg 0 (or pattern= kwarg); input/replacement text may contain Chinese
  const pySrc = [
    "import re",
    'm1 = re.search(r"\\d+", "工单123")',
    'm2 = re.sub(r"\\s+", "无", "待 审批")',
    'm3 = re.search(string="工单123", pattern=r"^\\d+$")',
  ].join("\n");
  assert.equal(scanSource(pySrc, "app/parser.py").length, 0);

  // Java: pattern is arg 0; subject/replacement is arg 1
  const javaSrc = [
    "import java.util.regex.Pattern;",
    "class Normalizer {",
    '    boolean a = Pattern.matches("\\\\d+", "测试123");',
    '    String b = "待 审批".replaceAll("\\\\s+", "无");',
    '    String c = "123".replaceFirst("\\\\d+", "编号");',
    "}",
  ].join("\n");
  assert.equal(scanSource(javaSrc, "src/Normalizer.java").length, 0);

  // C#: static Regex.IsMatch/Replace has input as arg 0, pattern as arg 1, replacement as arg 2
  const csSrc = [
    "using System.Text.RegularExpressions;",
    "class Normalizer {",
    '    bool a = Regex.IsMatch("测试123", @"^\\d+$");',
    '    string b = Regex.Replace("待 审批", @"\\s+", "无");',
    '    bool c = Regex.IsMatch(input: "测试123", pattern: @"^\\d+$");',
    "}",
  ].join("\n");
  assert.equal(scanSource(csSrc, "Normalizer.cs").length, 0);
});

// ---------------------------------------------------------------------------
// 3. Allowlist (`@allow-cjk-helper`) vs `--strict-paths` Override
// ---------------------------------------------------------------------------

test("Allowlist: honors // @allow-cjk-helper and # @allow-cjk-helper outside strict paths", () => {
  const tsHelper = [
    "// @allow-cjk-helper: 确定性表单文本归一化工具",
    'export const stripPrefix = (s: string) => s.replace(/^前缀：/, "");',
    'export const hasFlag = (s: string) => s.includes("加急"); // @allow-cjk-helper',
  ].join("\n");

  const pyHelper = [
    "def strip_cn_header(s: str) -> str:",
    "    # @allow-cjk-helper: 确定性导入表头清洗（前一行声明）",
    '    s = re.sub(r"^工单号[:：]", "", s)',
    '    return s if not ("加急" in s) else s.strip()  # @allow-cjk-helper',
  ].join("\n");

  assert.equal(
    scanSource(tsHelper, "src/normalizer/text-helper.ts", {
      strictPaths: ["domain/", "application/"],
    }).length,
    0,
  );
  assert.equal(
    scanSource(pyHelper, "app/normalizer/header_helper.py", {
      strictPaths: ["domain/", "application/"],
    }).length,
    0,
  );
});

test("Strict Paths Override: rejects @allow-cjk-helper inside --strict-paths", () => {
  const tsDomain = [
    "// @allow-cjk-helper",
    'export function route(text: string) { return text.includes("加急"); }',
  ].join("\n");

  const pyApp = [
    'def route(text: str):',
    '    return bool(re.search(r"紧急", text))  # @allow-cjk-helper',
  ].join("\n");

  const v1 = scanSource(tsDomain, "src/domain/ticket-router.ts", {
    strictPaths: ["domain/", "application/"],
  });
  assert.equal(v1.length, 1);
  assert.equal(v1[0].strictOverride, true);
  assert.match(v1[0].message, /@allow-cjk-helper ignored/);

  const v2 = scanSource(pyApp, "backend/application/use_case.py", {
    strictPaths: ["domain/", "application/"],
  });
  assert.equal(v2.length, 1);
  assert.equal(v2[0].strictOverride, true);
  assert.match(v2[0].message, /@allow-cjk-helper ignored/);
});

// ---------------------------------------------------------------------------
// 4. End-to-End CLI Subprocess Verification (Exit Codes 0 and 1)
// ---------------------------------------------------------------------------

test("CLI e2e: returns exit code 0 on clean/allowed files and 1 on violations or strict-path override", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "anti-cheat-guard-test-"));
  try {
    fs.mkdirSync(path.join(tmpDir, "src", "normalizer"), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, "src", "domain"), { recursive: true });

    fs.writeFileSync(
      path.join(tmpDir, "src", "normalizer", "helper.ts"),
      [
        "// @allow-cjk-helper",
        'export const hasCnUrgent = (s: string) => s.includes("加急");',
      ].join("\n"),
      "utf8",
    );

    fs.writeFileSync(
      path.join(tmpDir, "src", "domain", "ticket.ts"),
      'export const DISPLAY_NAME = "工单实体";\n',
      "utf8",
    );

    // 1) Clean run -> exit 0
    const cleanRun = spawnSync(
      process.execPath,
      [GUARD_CLI, tmpDir, "--strict-paths", "domain/,application/"],
      { encoding: "utf8" },
    );
    assert.equal(cleanRun.status, 0, cleanRun.stderr);
    assert.match(cleanRun.stdout, /PASS/);

    // 2) Inject an @allow-cjk-helper violation inside domain/ -> exit 1 due to --strict-paths
    fs.writeFileSync(
      path.join(tmpDir, "src", "domain", "ticket.ts"),
      [
        "// @allow-cjk-helper",
        'export const hack = (s: string) => /紧急|加急/.test(s);',
      ].join("\n"),
      "utf8",
    );

    const strictFailRun = spawnSync(
      process.execPath,
      [GUARD_CLI, tmpDir, "--strict-paths", "domain/,application/", "--format", "json"],
      { encoding: "utf8" },
    );
    assert.equal(strictFailRun.status, 1);
    const parsed = JSON.parse(strictFailRun.stdout);
    assert.equal(parsed.violations.length, 1);
    assert.equal(parsed.violations[0].line, 2);
    assert.equal(parsed.violations[0].strictOverride, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
