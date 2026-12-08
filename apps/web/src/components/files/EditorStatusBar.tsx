import { getFiletypeFromFileName } from "@pierre/diffs";
import { useGT } from "gt-react";
import { BracesIcon, CheckIcon, ChevronDownIcon, Loader2Icon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { cn } from "~/lib/utils";
import type { CursorStatus, FoldRange } from "./editorErgonomics";

interface EditorStatusBarProps {
  readonly fileName: string;
  readonly cursorStatus: CursorStatus;
  readonly pendingSave: boolean;
  readonly readOnly?: boolean;
  readonly foldRanges: readonly FoldRange[];
  readonly onOpenGoToLine: () => void;
  readonly onJumpToLine: (lineNumber: number, character?: number) => void;
}

export function EditorStatusBar({
  fileName,
  cursorStatus,
  pendingSave,
  readOnly = false,
  foldRanges,
  onOpenGoToLine,
  onJumpToLine,
}: EditorStatusBarProps) {
  const gt = useGT();
  const [outlineOpen, setOutlineOpen] = useState(false);
  const outlineRef = useRef<HTMLDivElement>(null);
  const filetype = getFiletypeFromFileName(fileName);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- closes the code-block outline menu on outside mousedown
  useEffect(() => {
    if (!outlineOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!outlineRef.current?.contains(event.target as Node)) {
        setOutlineOpen(false);
      }
    };
    window.addEventListener("mousedown", handlePointerDown);
    return () => window.removeEventListener("mousedown", handlePointerDown);
  }, [outlineOpen]);

  return (
    <div
      data-testid="editor-status-bar"
      className="relative flex h-6 shrink-0 items-center justify-between gap-2 border-t bg-muted/30 px-2.5 text-2xs text-muted-foreground select-none"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="inline-flex items-center gap-1">
          {pendingSave ? (
            <>
              <Loader2Icon className="size-3 animate-spin text-warning-foreground" />
              <span>{readOnly ? gt`Unsaved` : gt`Saving…`}</span>
            </>
          ) : (
            <>
              <CheckIcon className="size-3 text-diff-addition" />
              <span>{readOnly ? gt`Read-only` : gt`Saved`}</span>
            </>
          )}
        </span>

        <SharedTooltipTrigger
          render={
            <button
              type="button"
              onClick={onOpenGoToLine}
              className="rounded px-1 py-0.5 font-mono transition-colors hover:bg-accent hover:text-foreground"
            />
          }
          label={gt`Go to line (Ctrl/Cmd+G)`}
        >
          {cursorStatus.selectionCount > 1
            ? gt`${cursorStatus.selectionCount} cursors · Ln ${cursorStatus.line}, Col ${cursorStatus.column}`
            : cursorStatus.selectedChars > 0
              ? gt`Ln ${cursorStatus.line}, Col ${cursorStatus.column} (${cursorStatus.selectedChars} selected)`
              : gt`Ln ${cursorStatus.line}, Col ${cursorStatus.column}`}
        </SharedTooltipTrigger>

        {foldRanges.length > 0 ? (
          <div ref={outlineRef} className="relative">
            <SharedTooltipTrigger
              render={
                <button
                  type="button"
                  onClick={() => setOutlineOpen((open) => !open)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded px-1 py-0.5 transition-colors hover:bg-accent hover:text-foreground",
                    outlineOpen && "bg-accent text-foreground",
                  )}
                />
              }
              label={gt`Code blocks & outline`}
            >
              <BracesIcon className="size-3" />
              <span>{gt`${foldRanges.length} blocks`}</span>
              <ChevronDownIcon className="size-3" />
            </SharedTooltipTrigger>
            {outlineOpen ? (
              <div
                role="menu"
                aria-label={gt`Code blocks`}
                className="absolute bottom-full left-0 z-30 mb-1 max-h-60 w-72 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
              >
                {foldRanges.map((range) => (
                  <button
                    key={`${range.startLine}:${range.endLine}`}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOutlineOpen(false);
                      onJumpToLine(range.startLine, 0);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-xs hover:bg-accent hover:text-accent-foreground"
                    style={{ paddingLeft: `${Math.min(range.indent * 4, 24) + 8}px` }}
                  >
                    <span className="truncate font-mono">{range.label}</span>
                    <span className="shrink-0 font-mono text-2xs text-muted-foreground">
                      L{range.startLine}–{range.endLine}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-3 font-mono">
        <span>{gt`Spaces: 2`}</span>
        <span className="uppercase">{filetype || "text"}</span>
      </div>
    </div>
  );
}
