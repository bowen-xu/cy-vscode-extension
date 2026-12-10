export interface InlineValueDescriptor {
  readonly kind: 'variable' | 'evaluatable';
  readonly line: number;
  readonly startCharacter: number;
  readonly endCharacter: number;
  readonly expression: string;
}

const IGNORED_WORDS = new Set<string>([
  'as',
  'class',
  'def',
  'global',
  'lambda',
  'new',
  'nonlocal',
  'protocol',
  'break',
  'case',
  'continue',
  'del',
  'elif',
  'else',
  'except',
  'finally',
  'for',
  'from',
  'if',
  'import',
  'in',
  'match',
  'pass',
  'raise',
  'return',
  'try',
  'while',
  'and',
  'not',
  'or',
  'True',
  'False',
  'None',
  'self',
  'int',
  'int8',
  'int16',
  'int32',
  'int64',
  'uint',
  'uint8',
  'uint16',
  'uint32',
  'uint64',
  'float',
  'float32',
  'float64',
  'bool',
  'str',
  'byte',
  'list',
  'ilist',
  'dict',
  'set',
  'tuple',
  'array',
  'variant',
  'optional',
  'ref',
  'cref',
  'uref',
  'vref',
  'const',
  'callable',
  'type',
  'len',
  'print',
  'range',
  'isinstance',
  'hasattr'
]);

const DEF_HEADER_RE = /^(\s*)def\s+[A-Za-z_][A-Za-z0-9_]*\s*(?:\[|\()/;
const DECL_HEADER_RE = /^\s*(?:def|class|protocol|import|from)\b/;

/**
 * Masks string literals and `#` comments with spaces while preserving exact character columns.
 */
export function maskStringsAndComments(lineText: string): string {
  const chars = [...lineText];
  let idx = 0;
  while (idx < chars.length) {
    const ch = chars[idx];
    if (ch === '#') {
      for (let rest = idx; rest < chars.length; rest += 1) {
        chars[rest] = ' ';
      }
      break;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const isTriple = chars[idx + 1] === quote && chars[idx + 2] === quote;
      if (isTriple) {
        chars[idx] = ' ';
        chars[idx + 1] = ' ';
        chars[idx + 2] = ' ';
        idx += 3;
        while (idx < chars.length) {
          if (chars[idx] === '\\' && idx + 1 < chars.length) {
            chars[idx] = ' ';
            chars[idx + 1] = ' ';
            idx += 2;
            continue;
          }
          if (
            chars[idx] === quote &&
            chars[idx + 1] === quote &&
            chars[idx + 2] === quote
          ) {
            chars[idx] = ' ';
            chars[idx + 1] = ' ';
            chars[idx + 2] = ' ';
            idx += 3;
            break;
          }
          chars[idx] = ' ';
          idx += 1;
        }
        continue;
      }
      chars[idx] = ' ';
      idx += 1;
      while (idx < chars.length) {
        if (chars[idx] === '\\' && idx + 1 < chars.length) {
          chars[idx] = ' ';
          chars[idx + 1] = ' ';
          idx += 2;
          continue;
        }
        const cur = chars[idx];
        chars[idx] = ' ';
        idx += 1;
        if (cur === quote) {
          break;
        }
      }
      continue;
    }
    idx += 1;
  }
  return chars.join('');
}

export function findEnclosingFunctionStartLine(
  lines: readonly string[],
  stoppedLine: number
): number {
  const clampedStop = Math.min(Math.max(0, stoppedLine), Math.max(0, lines.length - 1));
  for (let lineIdx = clampedStop; lineIdx >= 0; lineIdx -= 1) {
    const match = DEF_HEADER_RE.exec(lines[lineIdx] ?? '');
    if (!match) {
      continue;
    }
    const defIndent = match[1]?.length ?? 0;
    if (lineIdx === clampedStop) {
      return lineIdx;
    }
    // Verify no non-empty line between lineIdx + 1 and clampedStop dedented past defIndent.
    let insideBody = true;
    for (let check = lineIdx + 1; check <= clampedStop; check += 1) {
      const raw = lines[check] ?? '';
      const masked = maskStringsAndComments(raw);
      if (masked.trim().length === 0) {
        continue;
      }
      const indent = raw.length - raw.trimStart().length;
      if (indent <= defIndent) {
        insideBody = false;
        break;
      }
    }
    if (insideBody) {
      return lineIdx;
    }
  }
  return 0;
}

export function extractInlineValuesForViewport(
  lines: readonly string[],
  viewportStartLine: number,
  viewportEndLine: number,
  stoppedLine: number
): InlineValueDescriptor[] {
  if (lines.length === 0 || stoppedLine < 0) {
    return [];
  }
  const fnStart = findEnclosingFunctionStartLine(lines, stoppedLine);
  const startLine = Math.max(0, viewportStartLine, fnStart);
  const endLine = Math.min(lines.length - 1, viewportEndLine, stoppedLine);
  if (startLine > endLine) {
    return [];
  }

  const results: InlineValueDescriptor[] = [];
  const selfAttrRe = /\bself\.([A-Za-z_][A-Za-z0-9_]*)\b/g;
  const identRe = /\b([A-Za-z_][A-Za-z0-9_]*)\b/g;

  for (let lineNum = startLine; lineNum <= endLine; lineNum += 1) {
    const rawLine = lines[lineNum] ?? '';
    const masked = maskStringsAndComments(rawLine);
    if (masked.trim().length === 0) {
      continue;
    }
    if (DECL_HEADER_RE.test(masked) && !DEF_HEADER_RE.test(masked)) {
      continue;
    }

    const seenOnLine = new Set<string>();
    const coveredSpans: Array<[number, number]> = [];
    const isDefHeader = DEF_HEADER_RE.test(masked);
    const defParenIdx = isDefHeader ? masked.indexOf('(') : -1;

    selfAttrRe.lastIndex = 0;
    let selfMatch: RegExpExecArray | null = null;
    while ((selfMatch = selfAttrRe.exec(masked)) !== null) {
      const startCol = selfMatch.index;
      const fullExpr = selfMatch[0];
      const endCol = startCol + fullExpr.length;
      const afterText = masked.slice(endCol).trimStart();
      if (afterText.startsWith('(')) {
        continue;
      }
      coveredSpans.push([startCol, endCol]);
      if (!seenOnLine.has(fullExpr)) {
        seenOnLine.add(fullExpr);
        results.push({
          kind: 'evaluatable',
          line: lineNum,
          startCharacter: startCol,
          endCharacter: endCol,
          expression: fullExpr
        });
      }
    }

    identRe.lastIndex = 0;
    let idMatch: RegExpExecArray | null = null;
    while ((idMatch = identRe.exec(masked)) !== null) {
      const name = idMatch[1] ?? '';
      const startCol = idMatch.index;
      const endCol = startCol + name.length;
      if (!name || IGNORED_WORDS.has(name) || name.startsWith('__')) {
        continue;
      }
      if (isDefHeader && defParenIdx >= 0 && startCol < defParenIdx) {
        continue;
      }
      if (
        coveredSpans.some(([cStart, cEnd]) => startCol >= cStart && endCol <= cEnd)
      ) {
        continue;
      }
      const prevChar = startCol > 0 ? masked[startCol - 1] : '';
      if (prevChar === '.') {
        continue;
      }
      const trailing = masked.slice(endCol).trimStart();
      if (trailing.startsWith('(')) {
        continue;
      }
      if (!seenOnLine.has(name)) {
        seenOnLine.add(name);
        results.push({
          kind: 'variable',
          line: lineNum,
          startCharacter: startCol,
          endCharacter: endCol,
          expression: name
        });
      }
    }
  }
  return results;
}
