import type { Counter } from "@/types/counter";

export type TemplateErrorCode =
  | "missing_counter"
  | "invalid_extended_inline"
  | "duplicate_extended"
  | "unsupported_variable";

export interface TemplateError {
  code: TemplateErrorCode;
  token: string;
  line: number; // 1-based line number
  message: string;
}

export interface TemplateRenderResult {
  /** Final rendered output string. Identical between preview and copy. */
  output: string;
  /** Validation errors found in the template. When non-empty, copy must be blocked. */
  errors: TemplateError[];
  /** Convenience flag: true iff errors.length === 0. */
  canCopy: boolean;
  /** Unique placeholder tokens referenced in the template (e.g. "{1}", "{-2}"). */
  usedVariables: string[];
}

const TOKEN_REGEX = /\{(-?\d+)\}/g;

/**
 * Formats the extended `{3}` output from the 3rd counter through the 3rd-from-last counter
 * (i.e. indices `2` through `length - 3` inclusive).
 * - Includes counter name and current value separated by a single space.
 * - Excludes counters whose value is 0 (negative values are included).
 * - Preserves display order.
 * - Joins items with ", " and wraps in parentheses.
 * - Always single-line; outputs "()" when there are no qualifying items.
 */
export function formatExtendedCounters(sortedCounters: Counter[]): string {
  const items: string[] = [];
  const endExclusive = Math.max(2, sortedCounters.length - 2);

  for (let i = 2; i < endExclusive; i++) {
    const counter = sortedCounters[i];
    if (counter.value !== 0) {
      const safeName = counter.name.replace(/\r?\n/g, " ").trim();
      items.push(`${safeName} ${counter.value}`);
    }
  }

  return `(${items.join(", ")})`;
}

/**
 * Resolves a single-value counter placeholder (`{1}`, `{2}`, `{-2}`, `{-1}`)
 * against the display-ordered counter list.
 * `{-2}` and `{-1}` must stay at index >= 2 so they never collide with `{1}` or `{2}`.
 */
export function resolveCounterIndex(
  variable: number,
  counterCount: number
): number | null {
  if (variable === 1) return counterCount >= 1 ? 0 : null;
  if (variable === 2) return counterCount >= 2 ? 1 : null;
  if (variable === -2) {
    const idx = counterCount - 2;
    return idx >= 2 ? idx : null;
  }
  if (variable === -1) {
    const idx = counterCount - 1;
    return idx >= 2 ? idx : null;
  }
  return null;
}

/**
 * Parses and renders a Multi Counter template using counters ordered by display `order`.
 *
 * Rules:
 * - `{1}`, `{2}`: output only the numeric value at 1st and 2nd display positions.
 * - `{-2}`, `{-1}`: output only the numeric value at 2nd-from-last and last positions.
 *   (Requires enough counters so they never overlap with `{1}`/`{2}`.)
 * - `{3}`: allowed only on a line by itself (leading/trailing whitespace permitted),
 *   and at most once per template. Expands to `(name1 val1, name2 val2)` for all
 *   counters from 3rd through 3rd-from-last (`{3}~{-3}`) whose value !== 0, or `()` if none.
 * - Any other `{N}` token produces an `unsupported_variable` error.
 */
export function renderTemplate(
  template: string,
  countersInDisplayOrder: Counter[]
): TemplateRenderResult {
  const errors: TemplateError[] = [];
  const usedSet = new Set<string>();
  const lines = template.replace(/\r\n/g, "\n").split("\n");
  const renderedLines: string[] = [];

  let extendedSeen = false;
  const extendedOutput = formatExtendedCounters(countersInDisplayOrder);

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const lineNumber = lineIndex + 1;
    const rawLine = lines[lineIndex];
    const trimmed = rawLine.trim();

    if (trimmed === "{3}") {
      usedSet.add("{3}");
      if (extendedSeen) {
        errors.push({
          code: "duplicate_extended",
          token: "{3}",
          line: lineNumber,
          message: `${lineNumber}번째 줄: {3} 확장 변수는 템플릿에서 한 번만 사용할 수 있습니다.`,
        });
        renderedLines.push(rawLine);
        continue;
      }

      extendedSeen = true;
      renderedLines.push(extendedOutput);
      continue;
    }

    const renderedLine = rawLine.replace(TOKEN_REGEX, (match, numStr: string) => {
      const variable = Number.parseInt(numStr, 10);
      usedSet.add(match);

      if (variable === 3) {
        errors.push({
          code: "invalid_extended_inline",
          token: match,
          line: lineNumber,
          message: `${lineNumber}번째 줄: {3} 변수는 단독으로 작성된 한 줄에만 사용할 수 있습니다.`,
        });
        return match;
      }

      if (
        variable !== 1 &&
        variable !== 2 &&
        variable !== -2 &&
        variable !== -1
      ) {
        errors.push({
          code: "unsupported_variable",
          token: match,
          line: lineNumber,
          message: `${lineNumber}번째 줄: ${match} 변수는 지원하지 않습니다. {1}, {2}, {-2}, {-1} 또는 단독 줄 {3}만 사용할 수 있습니다.`,
        });
        return match;
      }

      const targetIndex = resolveCounterIndex(
        variable,
        countersInDisplayOrder.length
      );
      if (targetIndex === null || !countersInDisplayOrder[targetIndex]) {
        const label =
          variable === -1
            ? "마지막({-1})"
            : variable === -2
            ? "뒤에서 2번째({-2})"
            : `${variable}번({${variable}})`;
        errors.push({
          code: "missing_counter",
          token: match,
          line: lineNumber,
          message: `${lineNumber}번째 줄: ${label} 카운터가 존재하지 않거나 앞쪽 번호와 겹칩니다. (현재 ${countersInDisplayOrder.length}개)`,
        });
        return match;
      }

      return String(countersInDisplayOrder[targetIndex].value);
    });

    renderedLines.push(renderedLine);
  }

  return {
    output: renderedLines.join("\n"),
    errors,
    canCopy: errors.length === 0,
    usedVariables: Array.from(usedSet),
  };
}
