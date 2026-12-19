import { useState } from "react";
import { cn } from "@/lib/utils";
import { CopyCheckIcon, CopyIcon } from "./icons";

export function CopyIdButton({ id, className }: { id: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await navigator.clipboard.writeText(id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? "コピーしました" : "IDをコピー"}
      aria-label={`${id} をコピー`}
      className={cn(
        "inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground",
        className,
      )}
    >
      {copied ? <CopyCheckIcon size={14} /> : <CopyIcon size={14} />}
    </button>
  );
}
