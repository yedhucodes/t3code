import { useGT } from "gt-react";
import { CornerDownLeftIcon } from "lucide-react";
import { useState } from "react";

import { parseGoToLineInput } from "./editorErgonomics";

interface GoToLineDialogProps {
  readonly totalLines: number;
  readonly currentLine: number;
  readonly onSubmit: (lineNumber: number, character: number) => void;
  readonly onClose: () => void;
}

export function GoToLineDialog({
  totalLines,
  currentLine,
  onSubmit,
  onClose,
}: GoToLineDialogProps) {
  const gt = useGT();
  const [value, setValue] = useState(String(currentLine));

  const parsed = parseGoToLineInput(value, totalLines);

  return (
    <form
      data-testid="go-to-line-dialog"
      onSubmit={(event) => {
        event.preventDefault();
        if (!parsed) return;
        onSubmit(parsed.lineNumber, parsed.character);
      }}
      className="absolute top-2 left-1/2 z-30 flex w-72 -translate-x-1/2 items-center gap-1.5 rounded-md border bg-popover px-2.5 py-1.5 text-popover-foreground shadow-lg"
    >
      <input
        type="text"
        autoFocus
        value={value}
        aria-label={gt`Go to line`}
        placeholder={gt`Line[:Col] (1–${totalLines})`}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
        }}
        onBlur={(event) => {
          if (!event.currentTarget.form?.contains(event.relatedTarget as Node | null)) {
            onClose();
          }
        }}
        className="min-w-0 flex-1 bg-transparent font-mono text-xs outline-none placeholder:text-muted-foreground"
      />
      <button
        type="submit"
        disabled={!parsed}
        aria-label={gt`Jump to line`}
        className="inline-flex items-center gap-1 rounded bg-accent px-1.5 py-0.5 text-2xs font-medium text-accent-foreground disabled:opacity-40"
      >
        <CornerDownLeftIcon className="size-3" />
      </button>
    </form>
  );
}
