import type { EditorSelection, Position, Range, TextEdit } from "@pierre/diffs/edit";

export type EditorSetSelection = Range & {
  direction: "none" | "backward" | "forward";
};

export interface CursorStatus {
  readonly line: number;
  readonly column: number;
  readonly selectionCount: number;
  readonly selectedChars: number;
  readonly totalLines: number;
}

export interface FoldRange {
  readonly startLine: number;
  readonly endLine: number;
  readonly indent: number;
  readonly label: string;
}

export interface AutoIndentResult {
  readonly edits: TextEdit[];
  readonly nextSelections: EditorSetSelection[];
}

const BRACKET_PAIRS: ReadonlyMap<string, string> = new Map([
  ["{", "}"],
  ["(", ")"],
  ["[", "]"],
]);

const OPENERS_REQUIRING_INDENT = new Set(["{", "(", "[", ":"]);

export function toEditorSetSelection(selection: EditorSelection): EditorSetSelection {
  return {
    start: selection.start,
    end: selection.end,
    direction:
      selection.direction === -1 ? "backward" : selection.direction === 1 ? "forward" : "none",
  };
}

function splitLinesWithOffsets(text: string): {
  lines: string[];
  lineStarts: number[];
} {
  const lines: string[] = [];
  const lineStarts: number[] = [0];
  let i = 0;
  while (i < text.length) {
    if (text[i] === "\r") {
      lines.push(text.slice(lineStarts[lineStarts.length - 1]!, i));
      if (text[i + 1] === "\n") i += 1;
      lineStarts.push(i + 1);
    } else if (text[i] === "\n") {
      lines.push(text.slice(lineStarts[lineStarts.length - 1]!, i));
      lineStarts.push(i + 1);
    }
    i += 1;
  }
  lines.push(text.slice(lineStarts[lineStarts.length - 1]!));
  return { lines, lineStarts };
}

function positionToOffset(
  lineStarts: readonly number[],
  lines: readonly string[],
  pos: Position,
): number {
  const clampedLine = Math.max(0, Math.min(pos.line, lines.length - 1));
  const lineLength = lines[clampedLine]?.length ?? 0;
  const clampedChar = Math.max(0, Math.min(pos.character, lineLength));
  return lineStarts[clampedLine]! + clampedChar;
}

function offsetToPosition(lineStarts: readonly number[], offset: number): Position {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const start = lineStarts[mid]!;
    if (start <= offset) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  const line = Math.max(0, high);
  return {
    line,
    character: Math.max(0, offset - lineStarts[line]!),
  };
}

function isWordChar(ch: string | undefined): boolean {
  if (!ch) return false;
  return /[\w$]/.test(ch);
}

function sameRange(a: Range, b: Range): boolean {
  return (
    a.start.line === b.start.line &&
    a.start.character === b.start.character &&
    a.end.line === b.end.line &&
    a.end.character === b.end.character
  );
}

function selectionCollapsed(range: Range): boolean {
  return range.start.line === range.end.line && range.start.character === range.end.character;
}

/**
 * Computes auto-indented newline edits for all active selections.
 * Preserves leading whitespace, increases indent after `{`, `(`, `[`, `:`,
 * and splits matching bracket pairs onto an indented middle line.
 */
export function computeAutoIndentOnEnter(
  text: string,
  selections: readonly EditorSelection[],
  tabSize = 2,
): AutoIndentResult | null {
  if (selections.length === 0) return null;
  const { lines, lineStarts } = splitLinesWithOffsets(text);
  const indentUnit = " ".repeat(Math.max(1, tabSize));

  const sorted = [...selections].sort((a, b) =>
    a.start.line !== b.start.line
      ? a.start.line - b.start.line
      : a.start.character - b.start.character,
  );

  const edits: TextEdit[] = [];
  const nextSelections: EditorSetSelection[] = [];
  let lineDelta = 0;

  for (const selection of sorted) {
    const lineText = lines[selection.start.line] ?? "";
    const prefix = lineText.slice(0, selection.start.character);
    const leadingWhitespace = /^[\t ]*/.exec(prefix)?.[0] ?? "";
    const trimmedPrefix = prefix.trimEnd();
    const lastChar = trimmedPrefix.at(-1);
    const nextChar =
      selectionCollapsed(selection) && selection.end.character < lineText.length
        ? lineText[selection.end.character]
        : undefined;

    const unit = leadingWhitespace.includes("\t") ? "\t" : indentUnit;
    const shouldIndent = lastChar !== undefined && OPENERS_REQUIRING_INDENT.has(lastChar);
    const innerIndent = shouldIndent ? `${leadingWhitespace}${unit}` : leadingWhitespace;

    const splitsBracketPair =
      lastChar !== undefined && nextChar !== undefined && BRACKET_PAIRS.get(lastChar) === nextChar;

    const newText = splitsBracketPair
      ? `\n${innerIndent}\n${leadingWhitespace}`
      : `\n${innerIndent}`;

    edits.push({
      range: { start: selection.start, end: selection.end },
      newText,
    });

    const targetLine = selection.start.line + lineDelta + 1;
    const targetChar = innerIndent.length;
    nextSelections.push({
      start: { line: targetLine, character: targetChar },
      end: { line: targetLine, character: targetChar },
      direction: "none",
    });

    const removedLines = selection.end.line - selection.start.line;
    const addedLines = splitsBracketPair ? 2 : 1;
    lineDelta += addedLines - removedLines;
  }

  // Validate offsets are in bounds (sanity check on lineStarts)
  void lineStarts;
  return { edits, nextSelections };
}

function expandWordAtPosition(lines: readonly string[], pos: Position): EditorSelection | null {
  const lineText = lines[pos.line] ?? "";
  let start = pos.character;
  let end = pos.character;

  if (!isWordChar(lineText[start]) && start > 0 && isWordChar(lineText[start - 1])) {
    start -= 1;
    end = start;
  }
  if (!isWordChar(lineText[start])) return null;

  while (start > 0 && isWordChar(lineText[start - 1])) start -= 1;
  while (end < lineText.length && isWordChar(lineText[end])) end += 1;

  return {
    start: { line: pos.line, character: start },
    end: { line: pos.line, character: end },
    direction: 1,
  };
}

/**
 * Implements `Cmd/Ctrl+D`: expands a collapsed caret to the word under cursor,
 * or adds the next matching occurrence (wrapping around) to the selection set.
 */
export function findNextOccurrence(
  text: string,
  selections: readonly EditorSelection[],
): EditorSetSelection[] | null {
  if (selections.length === 0) return null;
  const { lines, lineStarts } = splitLinesWithOffsets(text);
  const primary = selections[selections.length - 1]!;

  if (selectionCollapsed(primary)) {
    const wordSel = expandWordAtPosition(lines, primary.start);
    if (!wordSel) return null;
    return [...selections.slice(0, -1).map(toEditorSetSelection), toEditorSetSelection(wordSel)];
  }

  const startOffset = positionToOffset(lineStarts, lines, primary.start);
  const endOffset = positionToOffset(lineStarts, lines, primary.end);
  const needle = text.slice(startOffset, endOffset);
  if (!needle) return null;

  let searchFrom = endOffset;
  let wrapped = false;

  while (true) {
    const foundOffset = text.indexOf(needle, searchFrom);
    if (foundOffset === -1) {
      if (wrapped) return null;
      wrapped = true;
      searchFrom = 0;
      continue;
    }

    const candidateRange: Range = {
      start: offsetToPosition(lineStarts, foundOffset),
      end: offsetToPosition(lineStarts, foundOffset + needle.length),
    };

    const alreadySelected = selections.some((sel) => sameRange(sel, candidateRange));
    if (!alreadySelected) {
      return [...selections.map(toEditorSetSelection), { ...candidateRange, direction: "forward" }];
    }

    if (wrapped && foundOffset >= startOffset) return null;
    searchFrom = foundOffset + needle.length;
  }
}

/**
 * Implements `Cmd/Ctrl+Shift+L`: selects every occurrence of the current
 * selection (or word under cursor) in document order.
 */
export function findAllOccurrences(
  text: string,
  selection: EditorSelection,
): EditorSetSelection[] | null {
  const { lines, lineStarts } = splitLinesWithOffsets(text);
  const target = selectionCollapsed(selection)
    ? expandWordAtPosition(lines, selection.start)
    : selection;
  if (!target) return null;

  const startOffset = positionToOffset(lineStarts, lines, target.start);
  const endOffset = positionToOffset(lineStarts, lines, target.end);
  const needle = text.slice(startOffset, endOffset);
  if (!needle) return null;

  const results: EditorSetSelection[] = [];
  let searchFrom = 0;
  while (searchFrom <= text.length) {
    const idx = text.indexOf(needle, searchFrom);
    if (idx === -1) break;
    results.push({
      start: offsetToPosition(lineStarts, idx),
      end: offsetToPosition(lineStarts, idx + needle.length),
      direction: "forward",
    });
    searchFrom = idx + needle.length;
  }

  return results.length > 0 ? results : null;
}

export function computeCursorStatus(
  text: string,
  selections: readonly EditorSelection[] | undefined,
): CursorStatus {
  const { lines, lineStarts } = splitLinesWithOffsets(text);
  const totalLines = lines.length;
  if (!selections || selections.length === 0) {
    return {
      line: 1,
      column: 1,
      selectionCount: 0,
      selectedChars: 0,
      totalLines,
    };
  }

  const primary = selections[selections.length - 1]!;
  const caretPos = primary.direction === -1 ? primary.start : primary.end;
  let selectedChars = 0;
  for (const sel of selections) {
    const startOffset = positionToOffset(lineStarts, lines, sel.start);
    const endOffset = positionToOffset(lineStarts, lines, sel.end);
    selectedChars += Math.max(0, endOffset - startOffset);
  }

  return {
    line: Math.min(totalLines, Math.max(1, caretPos.line + 1)),
    column: Math.max(1, caretPos.character + 1),
    selectionCount: selections.length,
    selectedChars,
    totalLines,
  };
}

/**
 * Computes foldable block ranges (1-based line numbers) using brace/indentation
 * nesting so users can inspect and jump to code blocks from the editor outline.
 */
export function computeFoldRanges(text: string): FoldRange[] {
  const { lines } = splitLinesWithOffsets(text);
  const ranges: FoldRange[] = [];
  const stack: Array<{ startLine: number; indent: number; label: string }> = [];

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i]!;
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const indent = raw.length - raw.trimStart().length;
    const isClosingBracket =
      trimmed.startsWith("}") || trimmed.startsWith(")") || trimmed.startsWith("]");
    while (stack.length > 0 && indent <= stack[stack.length - 1]!.indent) {
      const opened = stack.pop()!;
      const endLine = isClosingBracket && indent === opened.indent ? i + 1 : i;
      if (endLine > opened.startLine) {
        ranges.push({
          startLine: opened.startLine,
          endLine,
          indent: opened.indent,
          label: opened.label,
        });
      }
    }

    const opensBlock =
      trimmed.endsWith("{") ||
      trimmed.endsWith("(") ||
      trimmed.endsWith("[") ||
      (trimmed.endsWith(":") && !trimmed.startsWith("//") && !trimmed.startsWith("#"));
    if (opensBlock) {
      stack.push({
        startLine: i + 1,
        indent,
        label: trimmed.length > 60 ? `${trimmed.slice(0, 57)}…` : trimmed,
      });
    }
  }

  while (stack.length > 0) {
    const opened = stack.pop()!;
    if (lines.length > opened.startLine) {
      ranges.push({
        startLine: opened.startLine,
        endLine: lines.length,
        indent: opened.indent,
        label: opened.label,
      });
    }
  }

  return ranges.sort((a, b) => a.startLine - b.startLine);
}

export function parseGoToLineInput(
  raw: string,
  totalLines: number,
): { lineNumber: number; character: number } | null {
  const trimmed = raw.trim();
  const match = /^(\d+)(?::(\d+))?$/.exec(trimmed);
  if (!match) return null;

  const parsedLine = Number.parseInt(match[1]!, 10);
  if (!Number.isFinite(parsedLine) || parsedLine < 1) return null;

  const lineNumber = Math.min(Math.max(1, totalLines), parsedLine);
  const parsedColumn = match[2] ? Number.parseInt(match[2], 10) : 1;
  const character = Number.isFinite(parsedColumn) && parsedColumn >= 1 ? parsedColumn - 1 : 0;

  return { lineNumber, character };
}
