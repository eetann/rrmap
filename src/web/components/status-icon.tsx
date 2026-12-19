import { TASK_STATUS_LABEL } from "@/lib/status";
import type { TaskStatus } from "../../task";

/**
 * タスクのステータスを形で表す。色はマイルストーンの識別に取っておくので、ここでは使わない。
 * 下書き=点線の円 / 精査済み=実線の円 / 進行中=半分塗り / 完了=塗りのチェック / 中止=斜線
 */
export function StatusIcon({ status, size = 16 }: { status: TaskStatus; size?: number }) {
  const label = TASK_STATUS_LABEL[status];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      role="img"
      aria-label={label}
      className="flex-shrink-0"
    >
      <title>{label}</title>
      {status === "draft" && (
        <circle
          cx="8"
          cy="8"
          r="6"
          fill="none"
          stroke="var(--muted-foreground)"
          strokeWidth="1.6"
          strokeDasharray="2.4 2.2"
        />
      )}
      {status === "refined" && (
        <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" />
      )}
      {status === "in_progress" && (
        <>
          <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M8 3.5 A4.5 4.5 0 0 1 8 12.5 Z" fill="currentColor" />
        </>
      )}
      {status === "done" && (
        <>
          <circle cx="8" cy="8" r="7" fill="currentColor" />
          <path
            d="M4.8 8.2 L7 10.3 L11.2 5.9"
            fill="none"
            stroke="var(--card)"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {status === "cancelled" && (
        <>
          <circle
            cx="8"
            cy="8"
            r="6"
            fill="none"
            stroke="var(--muted-foreground)"
            strokeWidth="1.6"
          />
          <path d="M4 12 L12 4" stroke="var(--muted-foreground)" strokeWidth="1.6" />
        </>
      )}
    </svg>
  );
}

/** マイルストーンの番号プレート。番号のない（非表示などの）ときは色だけの小さな札にする */
export function MilestonePlate({
  no,
  bg,
  fg,
  size = "md",
}: {
  no: string;
  bg: string;
  fg: string;
  size?: "sm" | "md";
}) {
  // 番号のないマイルストーン（非表示・アーカイブ）は、空の札を出しても意味がないので何も出さない
  if (no === "") {
    return null;
  }
  return (
    <span
      aria-hidden="true"
      className={
        size === "sm"
          ? "inline-flex h-5 min-w-6 flex-shrink-0 items-center justify-center rounded px-1 text-[11px] font-bold"
          : "inline-flex h-[26px] min-w-[30px] flex-shrink-0 items-center justify-center rounded-[5px] px-1 text-[13px] font-bold"
      }
      style={{ background: bg, color: fg }}
    >
      {no}
    </span>
  );
}
