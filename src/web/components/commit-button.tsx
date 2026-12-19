import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { GitCommitIcon } from "./icons";

interface CommitOutcome {
  committed: boolean;
  message: string | null;
  fileCount: number;
  error?: string;
}

interface CommitResult {
  ok: boolean;
  text: string;
  // 組み立てたコミットメッセージ。コミットしたときだけ添える
  detail?: string;
}

const RESULT_VISIBLE_MS = 6000;

/**
 * `.rrmap`配下の変更を`rrmap commit`と同じ手順でまとめてコミットする。
 * 組み立てたコミットメッセージを確認できるよう、結果は画面の下にトーストで数秒だけ出す。
 * ヘッダーは幅が狭いと折り返すので、結果の文をボタンの隣には置かない。
 */
export function CommitButton() {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<CommitResult | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const showResult = (next: CommitResult) => {
    setResult(next);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setResult(null), RESULT_VISIBLE_MS);
  };

  const handleClick = async () => {
    if (running) {
      return;
    }
    setRunning(true);
    setResult(null);
    try {
      const res = await fetch("/api/commit", { method: "POST" });
      const outcome = (await res.json()) as CommitOutcome;
      if (!res.ok) {
        showResult({ ok: false, text: outcome.error ?? "コミットに失敗しました" });
      } else if (!outcome.committed) {
        showResult({ ok: true, text: "コミットする変更はありません" });
      } else {
        showResult({
          ok: true,
          text: `${outcome.fileCount}件をコミットしました`,
          detail: outcome.message ?? undefined,
        });
      }
    } catch (error) {
      showResult({ ok: false, text: String(error) });
    } finally {
      setRunning(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={running}
        title=".rrmap配下の変更をまとめてコミットする"
        className="flex min-h-10 flex-none items-center gap-2 rounded-md bg-primary px-3.5 text-[13px] font-bold text-primary-foreground hover:bg-[#363c47] disabled:cursor-default disabled:opacity-70"
      >
        <GitCommitIcon size={15} />
        {running ? "コミット中..." : "コミット"}
      </button>
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center"
      >
        {result && (
          <div className="pointer-events-auto flex max-w-[640px] min-w-0 flex-1 items-center gap-2.5 rounded-lg bg-primary px-3.5 py-[11px] text-[13px] text-primary-foreground shadow-[0_10px_24px_rgb(29_33_41/0.22)] animate-[toast-in_160ms_ease-out]">
            <span
              aria-hidden="true"
              className={cn("flex-none font-bold", result.ok ? "text-[#8cc4ff]" : "text-[#ff9b94]")}
            >
              {result.ok ? "✓" : "!"}
            </span>
            <span className="flex-none">{result.text}</span>
            {result.detail && (
              <span title={result.detail} className="min-w-0 truncate text-[#bfc5cd]">
                {result.detail}
              </span>
            )}
          </div>
        )}
      </div>
    </>
  );
}
