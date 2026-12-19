import type { MilestoneLook } from "@/lib/milestone-look";
import type { ReorderControls } from "@/lib/reorder";
import { cn } from "@/lib/utils";
import type { Task } from "../../task";
import { CopyIdButton } from "./copy-id-button";
import { ArchiveIcon, EyeIcon, EyeOffIcon } from "./icons";
import { ReorderControlsGroup } from "./reorder-controls";
import { MilestonePlate, StatusIcon } from "./status-icon";

// 未分類はアーカイブへ移し、マイルストーン所属は所属を残したまま非表示にする
export type TaskVisibilityKind = "archive" | "hide" | "unhide";

const VISIBILITY_ACTION_META: Record<TaskVisibilityKind, { label: string; Icon: typeof EyeIcon }> =
  {
    archive: { label: "アーカイブへ移動", Icon: ArchiveIcon },
    hide: { label: "非表示にする", Icon: EyeOffIcon },
    unhide: { label: "再表示する", Icon: EyeIcon },
  };

export interface TaskRowVisibilityAction {
  kind: TaskVisibilityKind;
  onClick: () => void;
}

const actionButtonClass =
  "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground";

export function TaskRow({
  task,
  onClick,
  milestone,
  childColor,
  reorder,
  visibilityAction,
}: {
  task: Task;
  onClick: () => void;
  // すべてのタスクの一覧でだけ、所属先を行の中に出す
  milestone?: { look: MilestoneLook; title: string };
  // 子タスクのときだけ渡す。親の列の色でつなぎ線を描く
  childColor?: string;
  // 並び替えできない一覧（すべてのタスクなど）では渡さない
  reorder?: ReorderControls;
  visibilityAction?: TaskRowVisibilityAction;
}) {
  const visibilityMeta = visibilityAction ? VISIBILITY_ACTION_META[visibilityAction.kind] : null;
  const isChild = childColor !== undefined;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      {...reorder?.itemProps}
      className={cn(
        "group/task relative flex cursor-pointer items-start gap-2.5 border-b border-rule py-[11px] pr-2.5 pl-3 last:border-b-0 hover:bg-muted",
        isChild && "pl-[26px]",
        task.hidden && "opacity-55",
        reorder?.isDragging === true && "opacity-40",
        reorder?.isOver === true && "ring-2 ring-ring ring-inset",
      )}
    >
      {isChild && (
        <span
          aria-hidden="true"
          className="-ml-3.5 h-[11px] w-2.5 flex-shrink-0 border-b-2 border-l-2"
          style={{ borderColor: childColor }}
        />
      )}
      <span className="mt-[3px] flex">
        <StatusIcon status={task.status} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span
          className={cn(
            "text-sm leading-[1.6] break-words",
            task.status === "cancelled" && "text-muted-foreground line-through",
          )}
        >
          {task.title}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted-foreground">
          {task.id}
          {task.hidden && <span>非表示</span>}
          {milestone && (
            <span className="flex min-w-0 items-center gap-1.5">
              <MilestonePlate
                no={milestone.look.no}
                bg={milestone.look.plateBg}
                fg={milestone.look.plateFg}
                size="sm"
              />
              <span className="min-w-0 truncate">{milestone.title}</span>
            </span>
          )}
        </span>
      </span>
      {/* 列の幅が狭いので、操作は普段は隠して、ホバー・フォーカス中だけ行の右上に重ねる */}
      <span
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        className="absolute top-1.5 right-1.5 hidden items-center gap-0.5 rounded-md border border-border bg-card p-0.5 shadow-sm group-hover/task:flex group-focus-within/task:flex"
      >
        {reorder && <ReorderControlsGroup controls={reorder} direction="horizontal" />}
        {visibilityAction && visibilityMeta && (
          <button
            type="button"
            title={visibilityMeta.label}
            aria-label={visibilityMeta.label}
            onClick={visibilityAction.onClick}
            className={actionButtonClass}
          >
            <visibilityMeta.Icon size={14} />
          </button>
        )}
        <CopyIdButton id={task.id} className="h-7 w-7 rounded-md" />
      </span>
    </div>
  );
}
