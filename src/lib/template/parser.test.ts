import { describe, expect, it } from "vitest";
import type { Counter } from "@/types/counter";
import { formatExtendedCounters, renderTemplate } from "./parser";

function makeCounter(
  order: number,
  name: string,
  value: number,
  id = `c-${order}`
): Counter {
  const ts = "2026-01-01T00:00:00.000Z";
  return { id, name, value, order, createdAt: ts, updatedAt: ts };
}

describe("renderTemplate - basic variables {1}, {2}, {-2}, {-1}", () => {
  it("substitutes numeric values for {1}, {2}, {-2}, {-1}, including 0 and negative numbers", () => {
    const counters = [
      makeCounter(0, "일반", 12),
      makeCounter(1, "VIP", -3),
      makeCounter(2, "단체", 0),
      makeCounter(3, "예약", 8),
    ];

    const result = renderTemplate(
      "일반 {1}명 / VIP {2}명 / 단체 {-2}명 / 예약 {-1}명",
      counters
    );

    expect(result.canCopy).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.output).toBe("일반 12명 / VIP -3명 / 단체 0명 / 예약 8명");
    expect(result.usedVariables).toEqual(["{1}", "{2}", "{-2}", "{-1}"]);
  });

  it("preserves whitespace, blank lines, and plain text", () => {
    const counters = [
      makeCounter(0, "A", 1),
      makeCounter(1, "B", 2),
      makeCounter(2, "C", 3),
      makeCounter(3, "D", 4),
    ];
    const template = "헤더\n\n  A: {1}  \nD: {-1}\n";

    const result = renderTemplate(template, counters);

    expect(result.canCopy).toBe(true);
    expect(result.output).toBe("헤더\n\n  A: 1  \nD: 4\n");
  });

  it("follows current display order rather than counter id", () => {
    const reordered = [
      makeCounter(0, "VIP", 5, "original-2"),
      makeCounter(1, "일반", 12, "original-1"),
      makeCounter(2, "예약", 8, "original-4"),
      makeCounter(3, "단체", 7, "original-3"),
    ];

    const result = renderTemplate("{1} / {2} / {-2} / {-1}", reordered);

    expect(result.canCopy).toBe(true);
    expect(result.output).toBe("5 / 12 / 8 / 7");
  });

  it("blocks copy when {-2} or {-1} would collide with {1}/{2} or is missing", () => {
    const threeCounters = [
      makeCounter(0, "일반", 10),
      makeCounter(1, "VIP", 2),
      makeCounter(2, "단체", 5),
    ];

    const result = renderTemplate("{1} {2} {-2} {-1}", threeCounters);

    expect(result.canCopy).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({
      code: "missing_counter",
      token: "{-2}",
      line: 1,
    });
    expect(result.output).toBe("10 2 {-2} 5");

    const twoCounters = threeCounters.slice(0, 2);
    const twoResult = renderTemplate("{1} {2} {-1}", twoCounters);
    expect(twoResult.canCopy).toBe(false);
    expect(twoResult.errors[0]).toMatchObject({
      code: "missing_counter",
      token: "{-1}",
    });
  });

  it("reports error for unsupported placeholders like {0}, {4}, {5}, {-3}", () => {
    const counters = [
      makeCounter(0, "A", 1),
      makeCounter(1, "B", 2),
      makeCounter(2, "C", 3),
      makeCounter(3, "D", 4),
    ];

    const result = renderTemplate("{0} {4} {5} {-3}", counters);

    expect(result.canCopy).toBe(false);
    expect(result.errors.map((e) => e.code)).toEqual([
      "unsupported_variable",
      "unsupported_variable",
      "unsupported_variable",
      "unsupported_variable",
    ]);
  });
});

describe("renderTemplate - extended variable {3} ({3}~{-3})", () => {
  it("formats non-zero counters from 3rd through 3rd-from-last in display order", () => {
    const counters = [
      makeCounter(0, "일반", 12),
      makeCounter(1, "VIP", 5),
      makeCounter(2, "추가1", 2),
      makeCounter(3, "추가2", 0),
      makeCounter(4, "기타", 8),
      makeCounter(5, "현장", 3),
      makeCounter(6, "단체", 4),
      makeCounter(7, "예약", 9),
    ];

    const result = renderTemplate(
      "기본: {1}, {2} / 하단: {-2}, {-1}\n{3}",
      counters
    );

    expect(result.canCopy).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.output).toBe(
      "기본: 12, 5 / 하단: 4, 9\n(추가1 2, 기타 8, 현장 3)"
    );
  });

  it("includes negative values in {3} and excludes only 0", () => {
    const counters = [
      makeCounter(0, "A", 1),
      makeCounter(1, "B", 2),
      makeCounter(2, "취소", -2),
      makeCounter(3, "무료", 0),
      makeCounter(4, "추가", 5),
      makeCounter(5, "단체", 0),
      makeCounter(6, "예약", 1),
    ];

    expect(formatExtendedCounters(counters)).toBe("(취소 -2, 추가 5)");
  });

  it("outputs empty parentheses () when there are only 4 counters or all middle counters are 0", () => {
    const fourCounters = [
      makeCounter(0, "A", 1),
      makeCounter(1, "B", 2),
      makeCounter(2, "C", 3),
      makeCounter(3, "D", 4),
    ];
    expect(renderTemplate("상단\n{3}\n하단", fourCounters).output).toBe(
      "상단\n()\n하단"
    );

    const allZeroMiddle = [
      makeCounter(0, "A", 1),
      makeCounter(1, "B", 2),
      makeCounter(2, "중간1", 0),
      makeCounter(3, "중간2", 0),
      makeCounter(4, "C", 3),
      makeCounter(5, "D", 4),
    ];
    expect(renderTemplate("{3}", allZeroMiddle).output).toBe("()");
  });

  it("allows surrounding spaces on a standalone {3} line and outputs single line", () => {
    const counters = [
      makeCounter(0, "A", 1),
      makeCounter(1, "B", 2),
      makeCounter(2, "현장\n문의", 3),
      makeCounter(3, "C", 4),
      makeCounter(4, "D", 5),
    ];

    const result = renderTemplate("  {3}  ", counters);

    expect(result.canCopy).toBe(true);
    expect(result.output).toBe("(현장 문의 3)");
    expect(result.output).not.toContain("\n");
  });

  it("rejects {3} combined with other text on the same line", () => {
    const counters = [
      makeCounter(0, "A", 1),
      makeCounter(1, "B", 2),
      makeCounter(2, "M", 5),
      makeCounter(3, "C", 3),
      makeCounter(4, "D", 4),
    ];

    const result = renderTemplate("기타: {3}", counters);

    expect(result.canCopy).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({
      code: "invalid_extended_inline",
      token: "{3}",
      line: 1,
    });
  });

  it("rejects duplicate {3} lines in the same template", () => {
    const counters = [
      makeCounter(0, "A", 1),
      makeCounter(1, "B", 2),
      makeCounter(2, "M", 5),
      makeCounter(3, "C", 3),
      makeCounter(4, "D", 4),
    ];

    const result = renderTemplate("{3}\n중간\n{3}", counters);

    expect(result.canCopy).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({
      code: "duplicate_extended",
      token: "{3}",
      line: 3,
    });
  });

  it("does not emit extended output when {3} is not in the template", () => {
    const counters = [
      makeCounter(0, "A", 1),
      makeCounter(1, "B", 2),
      makeCounter(2, "M", 99),
      makeCounter(3, "C", 3),
      makeCounter(4, "D", 4),
    ];

    const result = renderTemplate("합계 {1}, 마지막 {-1}", counters);

    expect(result.canCopy).toBe(true);
    expect(result.output).toBe("합계 1, 마지막 4");
  });
});
