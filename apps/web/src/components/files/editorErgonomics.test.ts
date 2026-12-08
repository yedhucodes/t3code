import type { EditorSelection } from "@pierre/diffs/edit";
import { describe, expect, it } from "vite-plus/test";

import {
  computeAutoIndentOnEnter,
  computeCursorStatus,
  computeFoldRanges,
  findAllOccurrences,
  findNextOccurrence,
  parseGoToLineInput,
} from "./editorErgonomics";

function caret(line: number, character: number): EditorSelection {
  return {
    start: { line, character },
    end: { line, character },
    direction: 0,
  };
}

describe("editorErgonomics", () => {
  it("preserves indentation and increases indent after block openers on Enter", () => {
    const text = "function demo() {\n  return 1;\n}";
    const result = computeAutoIndentOnEnter(text, [caret(0, 17)], 2);
    expect(result).not.toBeNull();
    expect(result!.edits).toEqual([
      {
        range: { start: { line: 0, character: 17 }, end: { line: 0, character: 17 } },
        newText: "\n  ",
      },
    ]);
    expect(result!.nextSelections).toEqual([
      { start: { line: 1, character: 2 }, end: { line: 1, character: 2 }, direction: "none" },
    ]);
  });

  it("splits matching bracket pairs onto an indented middle line", () => {
    const text = "  const obj = {}";
    const result = computeAutoIndentOnEnter(text, [caret(0, 15)], 2);
    expect(result).not.toBeNull();
    expect(result!.edits[0]!.newText).toBe("\n    \n  ");
    expect(result!.nextSelections[0]).toEqual({
      start: { line: 1, character: 4 },
      end: { line: 1, character: 4 },
      direction: "none",
    });
  });

  it("expands word under caret and selects next occurrences with wrap-around", () => {
    const text = "const foo = 1;\nconst bar = foo + foo;";
    const first = findNextOccurrence(text, [caret(0, 7)]);
    expect(first).toEqual([
      { start: { line: 0, character: 6 }, end: { line: 0, character: 9 }, direction: "forward" },
    ]);

    const second = findNextOccurrence(text, [
      { start: { line: 0, character: 6 }, end: { line: 0, character: 9 }, direction: 1 },
    ]);
    expect(second).toHaveLength(2);
    expect(second![1]).toEqual({
      start: { line: 1, character: 12 },
      end: { line: 1, character: 15 },
      direction: "forward",
    });
  });

  it("selects all occurrences for Cmd/Ctrl+Shift+L", () => {
    const text = "alpha beta alpha\nalpha";
    const all = findAllOccurrences(text, caret(0, 2));
    expect(all).toHaveLength(3);
    expect(all!.map((s) => s.start)).toEqual([
      { line: 0, character: 0 },
      { line: 0, character: 11 },
      { line: 1, character: 0 },
    ]);
  });

  it("computes cursor status, fold ranges, and Go-to-Line input", () => {
    const text = "export function a() {\n  if (ok) {\n    return 1;\n  }\n}";
    const status = computeCursorStatus(text, [
      { start: { line: 2, character: 4 }, end: { line: 2, character: 10 }, direction: 1 },
    ]);
    expect(status).toEqual({
      line: 3,
      column: 11,
      selectionCount: 1,
      selectedChars: 6,
      totalLines: 5,
    });

    const folds = computeFoldRanges(text);
    expect(folds).toEqual([
      { startLine: 1, endLine: 5, indent: 0, label: "export function a() {" },
      { startLine: 2, endLine: 4, indent: 2, label: "if (ok) {" },
    ]);

    expect(parseGoToLineInput("4:7", 5)).toEqual({ lineNumber: 4, character: 6 });
    expect(parseGoToLineInput("99", 5)).toEqual({ lineNumber: 5, character: 0 });
    expect(parseGoToLineInput("abc", 5)).toBeNull();
  });
});
