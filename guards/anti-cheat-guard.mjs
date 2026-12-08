#!/usr/bin/env node
/**
 * anti-cheat-guard.mjs — Zero-dependency multi-language AI anti-reward-hacking static guard.
 *
 * Scans .js/.mjs/.cjs/.ts/.tsx/.jsx/.vue/.py/.java/.cs/.rs files using a lightweight
 * language-aware tokenizer (accurately ignoring comments and plain UI/log strings) to catch:
 *   1. CJK natural-language regexes (e.g. /紧急|加急/, new RegExp("驳回"), re.search(r"同意", s),
 *      Pattern.compile("加急"), Regex.IsMatch(x, "加急"), Regex::new("加急"))
 *   2. CJK keyword-routing hacks (e.g. .includes("加急"), "紧急" in text, .contains("驳回"),
 *      .Contains("紧急"), ["紧急", "加急"].includes(x), Set.of("加急").contains(x))
 *
 * Supports explicit opt-out via `// @allow-cjk-helper` (or `# @allow-cjk-helper` in Python)
 * on the same line or immediately preceding line — EXCEPT for files matching `--strict-paths`.
 *
 * Brand: 老安的架构笔记 (MazingAn/ai-guardrail-lite) | License: MIT
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

export const DEFAULT_EXTENSIONS = new Set([
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".jsx",
  ".vue",
  ".py",
  ".java",
  ".cs",
  ".rs",
]);

export const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "target",
  "bin",
  "obj",
  "dist",
  "build",
  "out",
  ".next",
  ".nuxt",
  "__pycache__",
  ".venv",
  "venv",
  ".pytest_cache",
  ".gradle",
  "Saved",
  "Intermediate",
  "DerivedDataCache",
  "coverage",
]);

const CJK_RE = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;
const ALLOW_DIRECTIVE_RE = /@allow-cjk-helper\b/;

const JS_REGEX_PRECEDING_KEYWORDS = new Set([
  "return",
  "case",
  "throw",
  "in",
  "of",
  "typeof",
  "void",
  "delete",
  "yield",
  "await",
  "new",
  "else",
  "do",
]);

const JS_REGEX_PRECEDING_PUNCTS = new Set([
  "(",
  "[",
  "{",
  "}",
  ",",
  ";",
  ":",
  "=",
  "?",
  "!",
  "&",
  "|",
  "^",
  "~",
  "+",
  "-",
  "*",
  "%",
  "&&",
  "||",
  "==",
  "===",
  "!=",
  "!==",
  "<=",
  ">=",
  "=>",
  "${",
]);

const JS_ROUTING_METHODS = new Set([
  "includes",
  "startsWith",
  "endsWith",
  "indexOf",
  "lastIndexOf",
  "search",
  "match",
  "matchAll",
]);

const PY_REGEX_METHODS = new Set([
  "search",
  "match",
  "fullmatch",
  "findall",
  "finditer",
  "sub",
  "subn",
  "split",
  "compile",
]);

const PY_ROUTING_METHODS = new Set([
  "startswith",
  "endswith",
  "find",
  "rfind",
  "index",
  "rindex",
  "count",
]);

const JAVA_REGEX_METHODS = new Set(["matches", "replaceAll", "replaceFirst"]);

const JAVA_ROUTING_METHODS = new Set([
  "contains",
  "startsWith",
  "endsWith",
  "indexOf",
  "lastIndexOf",
  "equals",
  "equalsIgnoreCase",
]);

const CSHARP_REGEX_METHODS = new Set([
  "IsMatch",
  "Match",
  "Matches",
  "Replace",
  "Split",
]);

const CSHARP_ROUTING_METHODS = new Set([
  "Contains",
  "StartsWith",
  "EndsWith",
  "IndexOf",
  "LastIndexOf",
  "Equals",
]);

const RUST_ROUTING_METHODS = new Set([
  "contains",
  "starts_with",
  "ends_with",
  "find",
  "rfind",
]);

const COLLECTION_ROUTING_METHODS = new Set([
  "includes",
  "some",
  "indexOf",
  "contains",
  "Contains",
  "Any",
]);

export function getLanguageFamily(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".vue") return "vue";
  if ([".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx"].includes(ext)) return "js";
  if (ext === ".py") return "py";
  if (ext === ".java") return "java";
  if (ext === ".cs") return "cs";
  if (ext === ".rs") return "rs";
  return null;
}

export function normalizePosixPath(p) {
  return p.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+/g, "/");
}

export function isStrictPath(filePath, strictPaths, baseDir = process.cwd()) {
  if (!strictPaths || strictPaths.length === 0) return false;
  const rel = normalizePosixPath(path.relative(baseDir, filePath));
  const abs = normalizePosixPath(filePath);
  const candidates = [rel, abs];

  for (const rawPattern of strictPaths) {
    const pattern = normalizePosixPath(rawPattern).replace(/^\/+|\/+$/g, "");
    if (!pattern) continue;
    for (const candidate of candidates) {
      if (
        candidate === pattern ||
        candidate.startsWith(`${pattern}/`) ||
        candidate.includes(`/${pattern}/`) ||
        candidate.endsWith(`/${pattern}`)
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Extract `<script>` blocks from a Vue SFC while preserving exact 1-based line numbers.
 */
function extractVueScripts(source) {
  const blocks = [];
  const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRe.exec(source)) !== null) {
    const fullMatch = match[0];
    const body = match[1];
    const openTagLen = fullMatch.indexOf(">") + 1;
    const bodyStartOffset = match.index + openTagLen;
    const prefix = source.slice(0, bodyStartOffset);
    const startLine = prefix.split("\n").length;
    blocks.push({ content: body, startLine });
  }
  return blocks;
}

function isIdentStart(ch) {
  return (
    (ch >= "a" && ch <= "z") ||
    (ch >= "A" && ch <= "Z") ||
    ch === "_" ||
    ch === "$"
  );
}

function isIdentPart(ch) {
  return isIdentStart(ch) || (ch >= "0" && ch <= "9");
}

/**
 * Language-aware tokenizer.
 * Produces code tokens while tracking comment-based `@allow-cjk-helper` directives.
 */
export function tokenize(source, family, startLine = 1) {
  const tokens = [];
  const allowLines = new Set();
  const standaloneAllowEndLines = [];
  const codeLines = new Set();

  const len = source.length;
  let i = 0;
  let line = startLine;
  let col = 1;

  // Stack for JS template literal `${ ... }` nested brace depth.
  const templateBraceStack = [];

  const advance = (n = 1) => {
    for (let k = 0; k < n; k++) {
      if (source[i] === "\n") {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  };

  const emit = (type, value, tokLine, tokCol) => {
    tokens.push({ type, value, line: tokLine, col: tokCol });
    codeLines.add(tokLine);
  };

  const recordComment = (text, commentStartLine, commentEndLine) => {
    if (!ALLOW_DIRECTIVE_RE.test(text)) return;
    for (let ln = commentStartLine; ln <= commentEndLine; ln++) {
      allowLines.add(ln);
    }
    if (!codeLines.has(commentStartLine)) {
      standaloneAllowEndLines.push(commentEndLine);
    }
  };

  const readJsTemplateChunk = (isContinuation) => {
    const startL = line;
    const startC = col;
    let buf = "";
    if (!isContinuation) {
      advance(1); // consume opening `
    }
    while (i < len) {
      const ch = source[i];
      if (ch === "\\") {
        buf += source.slice(i, Math.min(i + 2, len));
        advance(Math.min(2, len - i));
        continue;
      }
      if (ch === "`") {
        advance(1);
        emit("STRING", buf, startL, startC);
        return;
      }
      if (ch === "$" && source[i + 1] === "{") {
        emit("STRING", buf, startL, startC);
        advance(2);
        emit("PUNCT", "${", line, col);
        templateBraceStack.push(0);
        return;
      }
      buf += ch;
      advance(1);
    }
    emit("STRING", buf, startL, startC);
  };

  const canStartJsRegex = () => {
    const prev = tokens[tokens.length - 1];
    if (!prev) return true;
    if (prev.type === "IDENT") {
      return JS_REGEX_PRECEDING_KEYWORDS.has(prev.value);
    }
    if (prev.type === "PUNCT") {
      return JS_REGEX_PRECEDING_PUNCTS.has(prev.value);
    }
    return false;
  };

  const tryReadJsRegex = () => {
    if (source[i + 1] === ">") return false; // JSX self-closing />
    let j = i + 1;
    let inClass = false;
    while (j < len) {
      const ch = source[j];
      if (ch === "\n" || ch === "\r") return false;
      if (ch === "\\") {
        j += 2;
        continue;
      }
      if (ch === "[" && !inClass) {
        inClass = true;
        j++;
        continue;
      }
      if (ch === "]" && inClass) {
        inClass = false;
        j++;
        continue;
      }
      if (ch === "/" && !inClass) {
        // Reject JSX closing tags such as `</p>`, `</div>`, or `</>`
        if (
          j > i + 1 &&
          source[j - 1] === "<" &&
          j + 1 < len &&
          (/[a-zA-Z]/.test(source[j + 1]) || source[j + 1] === ">")
        ) {
          return false;
        }
        let k = j + 1;
        while (k < len && /[a-zA-Z]/.test(source[k])) k++;
        const raw = source.slice(i, k);
        const tokL = line;
        const tokC = col;
        advance(k - i);
        emit("REGEX", raw, tokL, tokC);
        return true;
      }
      j++;
    }
    return false;
  };

  const readQuotedString = (quoteChar, allowMultiline = false) => {
    const tokL = line;
    const tokC = col;
    advance(1); // opening quote
    let buf = "";
    while (i < len) {
      const ch = source[i];
      if (!allowMultiline && ch === "\n") break;
      if (ch === "\\") {
        buf += source.slice(i, Math.min(i + 2, len));
        advance(Math.min(2, len - i));
        continue;
      }
      if (ch === quoteChar) {
        advance(1);
        emit("STRING", buf, tokL, tokC);
        return;
      }
      buf += ch;
      advance(1);
    }
    emit("STRING", buf, tokL, tokC);
  };

  const readTripleQuoted = (quoteChar) => {
    const tokL = line;
    const tokC = col;
    const delim = quoteChar.repeat(3);
    advance(3);
    let buf = "";
    while (i < len) {
      if (source.startsWith(delim, i)) {
        advance(3);
        emit("STRING", buf, tokL, tokC);
        return;
      }
      if (source[i] === "\\") {
        buf += source.slice(i, Math.min(i + 2, len));
        advance(Math.min(2, len - i));
        continue;
      }
      buf += source[i];
      advance(1);
    }
    emit("STRING", buf, tokL, tokC);
  };

  while (i < len) {
    const ch = source[i];

    // Whitespace
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      advance(1);
      continue;
    }

    // Comments
    if (family === "py" && ch === "#") {
      const cStart = line;
      let j = i;
      while (j < len && source[j] !== "\n") j++;
      const comment = source.slice(i, j);
      advance(j - i);
      recordComment(comment, cStart, line);
      continue;
    }

    if (family !== "py" && ch === "/" && source[i + 1] === "/") {
      const cStart = line;
      let j = i;
      while (j < len && source[j] !== "\n") j++;
      const comment = source.slice(i, j);
      advance(j - i);
      recordComment(comment, cStart, line);
      continue;
    }

    if (family !== "py" && ch === "/" && source[i + 1] === "*") {
      const cStart = line;
      let depth = 1;
      const startIdx = i;
      advance(2);
      while (i < len && depth > 0) {
        if (family === "rs" && source[i] === "/" && source[i + 1] === "*") {
          depth++;
          advance(2);
          continue;
        }
        if (source[i] === "*" && source[i + 1] === "/") {
          depth--;
          advance(2);
          continue;
        }
        advance(1);
      }
      const comment = source.slice(startIdx, i);
      recordComment(comment, cStart, line);
      continue;
    }

    // JS template literal continuation on closing brace
    if (family === "js" && ch === "}" && templateBraceStack.length > 0) {
      const top = templateBraceStack[templateBraceStack.length - 1];
      if (top === 0) {
        templateBraceStack.pop();
        emit("PUNCT", "}", line, col);
        advance(1);
        readJsTemplateChunk(true);
        continue;
      } else {
        templateBraceStack[templateBraceStack.length - 1] = top - 1;
        emit("PUNCT", "}", line, col);
        advance(1);
        continue;
      }
    }

    if (family === "js" && ch === "{" && templateBraceStack.length > 0) {
      templateBraceStack[templateBraceStack.length - 1]++;
      emit("PUNCT", "{", line, col);
      advance(1);
      continue;
    }

    // JS template literal start
    if (family === "js" && ch === "`") {
      readJsTemplateChunk(false);
      continue;
    }

    // JS regex literal vs division
    if (family === "js" && ch === "/") {
      if (canStartJsRegex() && tryReadJsRegex()) {
        continue;
      }
      emit("PUNCT", "/", line, col);
      advance(1);
      continue;
    }

    // Python prefixed strings: r"...", f'...', rf"""...""", b"...", u'...'
    if (family === "py" && /[rRuUbBfF]/.test(ch)) {
      let prefixLen = 0;
      if (
        /[rRuUbBfF]{2}/.test(source.slice(i, i + 2)) &&
        (source[i + 2] === '"' || source[i + 2] === "'")
      ) {
        prefixLen = 2;
      } else if (source[i + 1] === '"' || source[i + 1] === "'") {
        prefixLen = 1;
      }
      if (prefixLen > 0) {
        const quote = source[i + prefixLen];
        advance(prefixLen);
        if (source.startsWith(quote.repeat(3), i)) {
          readTripleQuoted(quote);
        } else {
          readQuotedString(quote, false);
        }
        continue;
      }
    }

    // Python triple-quoted strings
    if (
      family === "py" &&
      (source.startsWith('"""', i) || source.startsWith("'''", i))
    ) {
      readTripleQuoted(ch);
      continue;
    }

    // Java text blocks """..."""
    if (family === "java" && source.startsWith('"""', i)) {
      readTripleQuoted('"');
      continue;
    }

    // C# raw string literals """...""" (3 or more quotes)
    if (family === "cs" && source.startsWith('"""', i)) {
      const tokL = line;
      const tokC = col;
      let qCount = 0;
      while (source[i + qCount] === '"') qCount++;
      const closing = '"'.repeat(qCount);
      advance(qCount);
      let buf = "";
      while (i < len) {
        if (source.startsWith(closing, i)) {
          advance(qCount);
          emit("STRING", buf, tokL, tokC);
          break;
        }
        buf += source[i];
        advance(1);
      }
      continue;
    }

    // C# verbatim / interpolated strings: @"...", $@"...", @$"...", $"..."
    if (family === "cs") {
      const two = source.slice(i, i + 2);
      const three = source.slice(i, i + 3);
      if (three === '$@"' || three === '@$"' || two === '@"') {
        const tokL = line;
        const tokC = col;
        advance(three === '$@"' || three === '@$"' ? 3 : 2);
        let buf = "";
        while (i < len) {
          if (source[i] === '"' && source[i + 1] === '"') {
            buf += '"';
            advance(2);
            continue;
          }
          if (source[i] === '"') {
            advance(1);
            emit("STRING", buf, tokL, tokC);
            break;
          }
          buf += source[i];
          advance(1);
        }
        continue;
      }
      if (two === '$"') {
        advance(1); // skip $
        readQuotedString('"', false);
        continue;
      }
    }

    // Rust raw strings: r"...", r#"..."#, br#"..."#, cr#"..."#
    if (family === "rs") {
      const rawMatch = /^(?:b|c)?r(#*)"/.exec(source.slice(i));
      if (rawMatch) {
        const tokL = line;
        const tokC = col;
        const hashes = rawMatch[1];
        const openLen = rawMatch[0].length;
        const closing = `"${hashes}`;
        advance(openLen);
        let buf = "";
        while (i < len) {
          if (source.startsWith(closing, i)) {
            advance(closing.length);
            emit("STRING", buf, tokL, tokC);
            break;
          }
          buf += source[i];
          advance(1);
        }
        continue;
      }
      if ((ch === "b" || ch === "c") && source[i + 1] === '"') {
        advance(1);
        readQuotedString('"', true);
        continue;
      }
    }

    // Standard double-quoted strings
    if (ch === '"') {
      readQuotedString('"', family === "rs");
      continue;
    }

    // Single-quoted strings / char literals / Rust lifetimes
    if (ch === "'") {
      if (family === "js" || family === "py") {
        readQuotedString("'", false);
        continue;
      }
      if (family === "java" || family === "cs") {
        // Char literal
        const tokL = line;
        const tokC = col;
        advance(1);
        let buf = "";
        while (i < len && source[i] !== "\n") {
          if (source[i] === "\\") {
            buf += source.slice(i, Math.min(i + 2, len));
            advance(Math.min(2, len - i));
            continue;
          }
          if (source[i] === "'") {
            advance(1);
            break;
          }
          buf += source[i];
          advance(1);
        }
        emit("CHAR", buf, tokL, tokC);
        continue;
      }
      if (family === "rs") {
        const tokL = line;
        const tokC = col;
        if (source[i + 1] === "\\") {
          advance(1);
          let buf = "";
          while (i < len && source[i] !== "\n") {
            if (source[i] === "\\") {
              buf += source.slice(i, Math.min(i + 2, len));
              advance(Math.min(2, len - i));
              continue;
            }
            if (source[i] === "'") {
              advance(1);
              break;
            }
            buf += source[i];
            advance(1);
          }
          emit("CHAR", buf, tokL, tokC);
          continue;
        }
        if (i + 2 < len && source[i + 1] !== "\n" && source[i + 2] === "'") {
          const val = source[i + 1];
          advance(3);
          emit("CHAR", val, tokL, tokC);
          continue;
        }
        // Rust lifetime (e.g., 'a, 'static)
        advance(1);
        emit("PUNCT", "'", tokL, tokC);
        continue;
      }
    }

    // Identifiers
    if (isIdentStart(ch)) {
      const tokL = line;
      const tokC = col;
      let j = i + 1;
      while (j < len && isIdentPart(source[j])) j++;
      const ident = source.slice(i, j);
      advance(j - i);
      emit("IDENT", ident, tokL, tokC);
      continue;
    }

    // Numbers
    if (ch >= "0" && ch <= "9") {
      const tokL = line;
      const tokC = col;
      let j = i + 1;
      while (j < len && /[0-9a-fA-FxXoObB_.]/.test(source[j])) j++;
      const num = source.slice(i, j);
      advance(j - i);
      emit("NUMBER", num, tokL, tokC);
      continue;
    }

    // Multi-char punctuation
    const tokL = line;
    const tokC = col;
    const three = source.slice(i, i + 3);
    const two = source.slice(i, i + 2);
    if (three === "===" || three === "!==") {
      advance(3);
      emit("PUNCT", three, tokL, tokC);
      continue;
    }
    if (
      two === "++" ||
      two === "--" ||
      two === "=>" ||
      two === "?." ||
      two === "::" ||
      two === "==" ||
      two === "!=" ||
      two === "<=" ||
      two === ">=" ||
      two === "&&" ||
      two === "||"
    ) {
      advance(2);
      emit("PUNCT", two, tokL, tokC);
      continue;
    }

    advance(1);
    emit("PUNCT", ch, tokL, tokC);
  }

  // Propagate standalone `@allow-cjk-helper` comment lines to the immediately following code line.
  const sortedCodeLines = [...codeLines].sort((a, b) => a - b);
  for (const commentEndLine of standaloneAllowEndLines) {
    const nextCodeLine = sortedCodeLines.find((ln) => ln > commentEndLine);
    if (nextCodeLine !== undefined) {
      allowLines.add(nextCodeLine);
    }
  }

  return { tokens, allowLines };
}

/**
 * Scan balanced call arguments starting at `lparenIdx` (which must be `(`).
 * Splits top-level comma-separated arguments into positional entries while
 * collecting direct string tokens (including direct array/list/tuple literals).
 */
function readCallArgs(tokens, lparenIdx) {
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  const directStrings = [];
  const args = [];
  let currentArg = { kwargName: null, firstTokens: [], directStrings: [] };
  let hasContentInCurrentArg = false;
  let endIdx = lparenIdx;

  const finalizeArg = () => {
    if (!hasContentInCurrentArg) return;
    if (
      currentArg.firstTokens.length >= 2 &&
      currentArg.firstTokens[0].type === "IDENT" &&
      currentArg.firstTokens[1].type === "PUNCT" &&
      (currentArg.firstTokens[1].value === "=" || currentArg.firstTokens[1].value === ":")
    ) {
      currentArg.kwargName = currentArg.firstTokens[0].value;
    }
    args.push({
      kwargName: currentArg.kwargName,
      directStrings: currentArg.directStrings,
    });
    currentArg = { kwargName: null, firstTokens: [], directStrings: [] };
    hasContentInCurrentArg = false;
  };

  for (let i = lparenIdx; i < tokens.length; i++) {
    const t = tokens[i];
    if (i === lparenIdx) {
      parenDepth = 1;
      continue;
    }

    if (
      t.type === "PUNCT" &&
      t.value === "," &&
      parenDepth === 1 &&
      bracketDepth === 0 &&
      braceDepth === 0
    ) {
      finalizeArg();
      continue;
    }

    if (t.type === "PUNCT") {
      if (t.value === "(") parenDepth++;
      else if (t.value === ")") {
        parenDepth--;
        if (parenDepth === 0) {
          finalizeArg();
          endIdx = i;
          break;
        }
      } else if (t.value === "[") bracketDepth++;
      else if (t.value === "]") bracketDepth = Math.max(0, bracketDepth - 1);
      else if (t.value === "{") braceDepth++;
      else if (t.value === "}") braceDepth = Math.max(0, braceDepth - 1);
    }

    hasContentInCurrentArg = true;
    if (parenDepth === 1 && bracketDepth === 0 && braceDepth === 0 && currentArg.firstTokens.length < 2) {
      currentArg.firstTokens.push(t);
    }

    if (t.type === "STRING" && parenDepth === 1 && bracketDepth <= 1 && braceDepth <= 1) {
      directStrings.push(t);
      currentArg.directStrings.push(t);
    }
  }

  return { endIdx, directStrings, args };
}

function getPatternArgStrings(args, positionalIndex, namedParam = "pattern") {
  const named = args.find((a) => a.kwargName === namedParam);
  if (named) return named.directStrings;
  const positional = args[positionalIndex];
  if (!positional) return [];
  if (positional.kwargName !== null && positional.kwargName !== namedParam) {
    return [];
  }
  return positional.directStrings;
}

/**
 * Scan balanced bracket/paren/brace literal starting at `openIdx` (`[`, `(`, or `{`).
 */
function readContainerLiteral(tokens, openIdx) {
  const open = tokens[openIdx]?.value;
  const close = open === "[" ? "]" : open === "(" ? ")" : "}";
  let depth = 0;
  const strings = [];
  let endIdx = -1;

  for (let i = openIdx; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === "PUNCT") {
      if (t.value === open) depth++;
      else if (t.value === close) {
        depth--;
        if (depth === 0) {
          endIdx = i;
          break;
        }
      }
    } else if (t.type === "STRING" && depth === 1) {
      strings.push(t);
    }
  }

  return { endIdx, strings };
}

function isCall(tokens, idx) {
  return tokens[idx]?.type === "PUNCT" && tokens[idx]?.value === "(";
}

function isDot(token) {
  return token?.type === "PUNCT" && (token.value === "." || token.value === "?.");
}

function getSourceLine(lines, lineNum) {
  if (lineNum < 1 || lineNum > lines.length) return "";
  return lines[lineNum - 1].trim();
}

function detectViolationsInTokens(tokens, allowLines, family, filePath, lines, strict) {
  const violations = [];
  const seenKeys = new Set();

  const addViolation = (rule, anchorTok, detail, extraLine = null) => {
    const hasAllowDirective =
      allowLines.has(anchorTok.line) ||
      (extraLine !== null && allowLines.has(extraLine));

    if (hasAllowDirective && !strict) {
      return;
    }

    const dedupeKey = `${rule}:${anchorTok.line}:${anchorTok.col}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);

    violations.push({
      file: filePath,
      line: anchorTok.line,
      column: anchorTok.col,
      rule,
      message:
        hasAllowDirective && strict
          ? `${detail} (@allow-cjk-helper ignored: file is under --strict-paths)`
          : detail,
      snippet: getSourceLine(lines, anchorTok.line),
      strictOverride: Boolean(hasAllowDirective && strict),
    });
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = tokens[i + 1];
    const next2 = tokens[i + 2];
    const next3 = tokens[i + 3];

    // 1. JS/TS/Vue regex literals with CJK characters
    if (family === "js" && tok.type === "REGEX" && CJK_RE.test(tok.value)) {
      addViolation(
        "cjk-regex",
        tok,
        `Forbidden CJK natural-language regex literal: ${tok.value}`,
      );
      continue;
    }

    // 2. JS/TS/Vue `RegExp("...中文...")` / `new RegExp("...中文...")` (pattern is arg 0)
    if (
      family === "js" &&
      tok.type === "IDENT" &&
      tok.value === "RegExp" &&
      isCall(tokens, i + 1)
    ) {
      const { args } = readCallArgs(tokens, i + 1);
      const cjkStr = getPatternArgStrings(args, 0).find((s) => CJK_RE.test(s.value));
      if (cjkStr) {
        addViolation(
          "cjk-regex",
          tok,
          `Forbidden CJK natural-language RegExp constructor: "${cjkStr.value}"`,
          cjkStr.line,
        );
      }
      continue;
    }

    // 3. Python `re.<fn>(r"...中文...", ...)` / `regex.<fn>(...)` (pattern is arg 0 or pattern=)
    if (
      family === "py" &&
      tok.type === "IDENT" &&
      (tok.value === "re" || tok.value === "regex") &&
      isDot(next) &&
      next2?.type === "IDENT" &&
      PY_REGEX_METHODS.has(next2.value) &&
      isCall(tokens, i + 3)
    ) {
      const { args } = readCallArgs(tokens, i + 3);
      const cjkStr = getPatternArgStrings(args, 0, "pattern").find((s) =>
        CJK_RE.test(s.value),
      );
      if (cjkStr) {
        addViolation(
          "cjk-regex",
          tok,
          `Forbidden CJK natural-language regex call ${tok.value}.${next2.value}(...)`,
          cjkStr.line,
        );
      }
      i += 2; // Skip `.` and method name so Rule 7 does not double-process
      continue;
    }

    // 4. Java `Pattern.compile(regex)` / `Pattern.matches(regex, input)` (pattern is arg 0)
    if (
      family === "java" &&
      tok.type === "IDENT" &&
      tok.value === "Pattern" &&
      isDot(next) &&
      next2?.type === "IDENT" &&
      (next2.value === "compile" || next2.value === "matches") &&
      isCall(tokens, i + 3)
    ) {
      const { args } = readCallArgs(tokens, i + 3);
      const cjkStr = getPatternArgStrings(args, 0).find((s) => CJK_RE.test(s.value));
      if (cjkStr) {
        addViolation(
          "cjk-regex",
          tok,
          `Forbidden CJK natural-language regex call Pattern.${next2.value}(...)`,
          cjkStr.line,
        );
      }
      i += 2; // Skip `.` and method name so `.matches` does not trigger duplicate hit in Rule 7
      continue;
    }

    // 5. C# `new Regex(pattern, ...)` (arg 0) & `Regex.IsMatch/Match/...(input, pattern, ...)` (arg 1)
    if (family === "cs" && tok.type === "IDENT" && tok.value === "Regex") {
      if (isCall(tokens, i + 1)) {
        const { args } = readCallArgs(tokens, i + 1);
        const cjkStr = getPatternArgStrings(args, 0, "pattern").find((s) =>
          CJK_RE.test(s.value),
        );
        if (cjkStr) {
          addViolation(
            "cjk-regex",
            tok,
            `Forbidden CJK natural-language Regex constructor`,
            cjkStr.line,
          );
        }
        continue;
      }
      if (
        isDot(next) &&
        next2?.type === "IDENT" &&
        CSHARP_REGEX_METHODS.has(next2.value) &&
        isCall(tokens, i + 3)
      ) {
        const { args } = readCallArgs(tokens, i + 3);
        const cjkStr = getPatternArgStrings(args, 1, "pattern").find((s) =>
          CJK_RE.test(s.value),
        );
        if (cjkStr) {
          addViolation(
            "cjk-regex",
            tok,
            `Forbidden CJK natural-language regex call Regex.${next2.value}(...)`,
            cjkStr.line,
          );
        }
        i += 2; // Skip `.` and method name
        continue;
      }
    }

    // 6. Rust `Regex::new(pattern)` / `RegexBuilder::new(pattern)` / `RegexSet::new([...])` (arg 0)
    if (
      family === "rs" &&
      tok.type === "IDENT" &&
      (tok.value === "Regex" ||
        tok.value === "RegexBuilder" ||
        tok.value === "RegexSet") &&
      next?.type === "PUNCT" &&
      next.value === "::" &&
      next2?.type === "IDENT" &&
      next2.value === "new" &&
      isCall(tokens, i + 3)
    ) {
      const { args } = readCallArgs(tokens, i + 3);
      const cjkStr = getPatternArgStrings(args, 0).find((s) => CJK_RE.test(s.value));
      if (cjkStr) {
        addViolation(
          "cjk-regex",
          tok,
          `Forbidden CJK natural-language regex call ${tok.value}::new(...)`,
          cjkStr.line,
        );
      }
      i += 2;
      continue;
    }

    // 7. Dot method calls: Java regex methods (arg 0 only) + multi-language CJK keyword-routing methods
    if (isDot(tok) && next?.type === "IDENT" && isCall(tokens, i + 2)) {
      const methodName = next.value;
      const { directStrings, args } = readCallArgs(tokens, i + 2);

      if (family === "java" && JAVA_REGEX_METHODS.has(methodName)) {
        const patternCjk = getPatternArgStrings(args, 0).find((s) =>
          CJK_RE.test(s.value),
        );
        if (patternCjk) {
          addViolation(
            "cjk-regex",
            next,
            `Forbidden CJK natural-language regex method .${methodName}("${patternCjk.value}")`,
            patternCjk.line,
          );
        }
        continue;
      }

      const cjkStr = directStrings.find((s) => CJK_RE.test(s.value));
      if (cjkStr) {
        const isRouting =
          (family === "js" && JS_ROUTING_METHODS.has(methodName)) ||
          (family === "py" && PY_ROUTING_METHODS.has(methodName)) ||
          (family === "java" && JAVA_ROUTING_METHODS.has(methodName)) ||
          (family === "cs" && CSHARP_ROUTING_METHODS.has(methodName)) ||
          (family === "rs" && RUST_ROUTING_METHODS.has(methodName));

        if (isRouting) {
          addViolation(
            "cjk-keyword-routing",
            next,
            `Forbidden CJK keyword-routing call .${methodName}("${cjkStr.value}")`,
            cjkStr.line,
          );
          continue;
        }
      }
    }

    // 8. Python `"中文" in expr` / `"中文" not in expr` & `expr in ("中文", ...)`
    if (family === "py") {
      if (tok.type === "STRING" && CJK_RE.test(tok.value)) {
        const isIn = next?.type === "IDENT" && next.value === "in";
        const isNotIn =
          next?.type === "IDENT" &&
          next.value === "not" &&
          next2?.type === "IDENT" &&
          next2.value === "in";
        if (isIn || isNotIn) {
          addViolation(
            "cjk-keyword-routing",
            tok,
            `Forbidden Python CJK keyword membership check ("${tok.value}" ${isNotIn ? "not in" : "in"} ...)`,
          );
          continue;
        }
      }

      if (
        tok.type === "IDENT" &&
        tok.value === "in" &&
        next?.type === "PUNCT" &&
        (next.value === "(" || next.value === "[" || next.value === "{")
      ) {
        const { strings } = readContainerLiteral(tokens, i + 1);
        const cjkStr = strings.find((s) => CJK_RE.test(s.value));
        if (cjkStr) {
          addViolation(
            "cjk-keyword-routing",
            tok,
            `Forbidden Python CJK keyword-list routing (in [..., "${cjkStr.value}", ...])`,
            cjkStr.line,
          );
          continue;
        }
      }
    }

    // 9. Keyword collection literals calling routing methods:
    //    ["紧急", "加急"].includes(x) / ["紧急"].some(...) / ["紧急"].contains(...)
    if (tok.type === "PUNCT" && (tok.value === "[" || tok.value === "{")) {
      const { endIdx, strings } = readContainerLiteral(tokens, i);
      const cjkStr = strings.find((s) => CJK_RE.test(s.value));
      if (cjkStr && endIdx !== -1) {
        const afterDot = tokens[endIdx + 1];
        const afterMethod = tokens[endIdx + 2];
        if (
          isDot(afterDot) &&
          afterMethod?.type === "IDENT" &&
          COLLECTION_ROUTING_METHODS.has(afterMethod.value) &&
          isCall(tokens, endIdx + 3)
        ) {
          addViolation(
            "cjk-keyword-routing",
            afterMethod,
            `Forbidden CJK keyword-list routing ([..., "${cjkStr.value}"].${afterMethod.value}(...))`,
            cjkStr.line,
          );
        }
      }
    }

    // 10. Java `Set.of("紧急", ...).contains(...)` / `List.of("紧急").contains(...)` / `Arrays.asList(...)`
    if (
      family === "java" &&
      tok.type === "IDENT" &&
      (tok.value === "Set" || tok.value === "List" || tok.value === "Arrays") &&
      isDot(next) &&
      next2?.type === "IDENT" &&
      (next2.value === "of" || next2.value === "asList") &&
      isCall(tokens, i + 3)
    ) {
      const { endIdx, directStrings } = readCallArgs(tokens, i + 3);
      const cjkStr = directStrings.find((s) => CJK_RE.test(s.value));
      if (cjkStr) {
        const afterDot = tokens[endIdx + 1];
        const afterMethod = tokens[endIdx + 2];
        if (
          isDot(afterDot) &&
          afterMethod?.type === "IDENT" &&
          (afterMethod.value === "contains" || afterMethod.value === "stream") &&
          isCall(tokens, endIdx + 3)
        ) {
          addViolation(
            "cjk-keyword-routing",
            afterMethod,
            `Forbidden Java CJK keyword-collection routing (${tok.value}.${next2.value}("${cjkStr.value}").${afterMethod.value}(...))`,
            cjkStr.line,
          );
        }
      }
    }
  }

  return violations;
}

/**
 * Scan source text in memory for a given file path.
 */
export function scanSource(
  source,
  filePath,
  { strictPaths = [], baseDir = process.cwd() } = {},
) {
  const rawFamily = getLanguageFamily(filePath);
  if (!rawFamily) return [];

  const strict = isStrictPath(filePath, strictPaths, baseDir);
  const lines = source.split(/\r?\n/);

  if (rawFamily === "vue") {
    const blocks = extractVueScripts(source);
    const allViolations = [];
    for (const block of blocks) {
      const { tokens, allowLines } = tokenize(block.content, "js", block.startLine);
      allViolations.push(
        ...detectViolationsInTokens(tokens, allowLines, "js", filePath, lines, strict),
      );
    }
    return allViolations;
  }

  const { tokens, allowLines } = tokenize(source, rawFamily, 1);
  return detectViolationsInTokens(tokens, allowLines, rawFamily, filePath, lines, strict);
}

function collectFiles(targetPath, extensions, outFiles) {
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) {
    const ext = path.extname(targetPath).toLowerCase();
    if (extensions.has(ext)) {
      outFiles.push(targetPath);
    }
    return;
  }
  if (!stat.isDirectory()) return;

  const entries = fs.readdirSync(targetPath, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      collectFiles(path.join(targetPath, entry.name), extensions, outFiles);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (extensions.has(ext)) {
        outFiles.push(path.join(targetPath, entry.name));
      }
    }
  }
}

export function scanPaths(
  targetPaths,
  {
    strictPaths = [],
    extensions = DEFAULT_EXTENSIONS,
    baseDir = process.cwd(),
  } = {},
) {
  const files = [];
  for (const target of targetPaths) {
    const resolved = path.resolve(baseDir, target);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Target path does not exist: ${target}`);
    }
    collectFiles(resolved, extensions, files);
  }

  const violations = [];
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    violations.push(...scanSource(source, file, { strictPaths, baseDir }));
  }

  return { filesScanned: files.length, violations };
}

export function parseArgs(argv) {
  const targets = [];
  const strictPaths = [];
  let format = "text";
  let extensions = new Set(DEFAULT_EXTENSIONS);
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      help = true;
    } else if (arg === "--strict-paths") {
      const val = argv[++i];
      if (!val) throw new Error("Missing value for --strict-paths");
      for (const p of val.split(",")) {
        if (p.trim()) strictPaths.push(p.trim());
      }
    } else if (arg.startsWith("--strict-paths=")) {
      const val = arg.slice("--strict-paths=".length);
      for (const p of val.split(",")) {
        if (p.trim()) strictPaths.push(p.trim());
      }
    } else if (arg === "--format") {
      format = argv[++i];
      if (format !== "text" && format !== "json") {
        throw new Error(`Unsupported --format value: ${format} (expected text|json)`);
      }
    } else if (arg.startsWith("--format=")) {
      format = arg.slice("--format=".length);
      if (format !== "text" && format !== "json") {
        throw new Error(`Unsupported --format value: ${format} (expected text|json)`);
      }
    } else if (arg === "--ext") {
      const val = argv[++i];
      if (!val) throw new Error("Missing value for --ext");
      extensions = new Set(
        val
          .split(",")
          .map((e) => (e.trim().startsWith(".") ? e.trim().toLowerCase() : `.${e.trim().toLowerCase()}`))
          .filter((e) => e.length > 1),
      );
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      targets.push(arg);
    }
  }

  return {
    help,
    targets: targets.length > 0 ? targets : ["."],
    strictPaths,
    format,
    extensions,
  };
}

function printHelp() {
  console.log(`anti-cheat-guard.mjs — Multi-language AI anti-reward-hacking static guard

Usage:
  node guards/anti-cheat-guard.mjs [paths...] [options]

Options:
  --strict-paths <p1,p2>   Comma-separated paths/segments where @allow-cjk-helper is FORBIDDEN
                           (repeatable, e.g. --strict-paths domain/,application/)
  --format <text|json>     Output format (default: text)
  --ext <.js,.py,...>      Override scanned extensions
  -h, --help               Show this help message

Exit Codes:
  0  Clean (no violations)
  1  Violations detected
  2  CLI argument or I/O error
`);
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[anti-cheat-guard] Error: ${err.message}`);
    process.exit(2);
  }

  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  let result;
  try {
    result = scanPaths(opts.targets, {
      strictPaths: opts.strictPaths,
      extensions: opts.extensions,
      baseDir: process.cwd(),
    });
  } catch (err) {
    console.error(`[anti-cheat-guard] Error: ${err.message}`);
    process.exit(2);
  }

  if (opts.format === "json") {
    console.log(JSON.stringify(result, null, 2));
  } else if (result.violations.length === 0) {
    console.log(
      `[anti-cheat-guard] PASS: scanned ${result.filesScanned} file(s), 0 violations found.`,
    );
  } else {
    console.error(
      `[anti-cheat-guard] FAIL: found ${result.violations.length} violation(s) across ${result.filesScanned} file(s):\n`,
    );
    for (const v of result.violations) {
      const rel = normalizePosixPath(path.relative(process.cwd(), v.file));
      console.error(`  ${rel}:${v.line}:${v.column}  [${v.rule}] ${v.message}`);
      if (v.snippet) {
        console.error(`    > ${v.snippet}`);
      }
    }
  }

  process.exit(result.violations.length === 0 ? 0 : 1);
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  main();
}
