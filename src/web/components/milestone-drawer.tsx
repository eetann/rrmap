import { lookOf, type MilestoneLook, UNASSIGNED_LOOK } from "@/lib/milestone-look";
import type { ReorderControls } from "@/lib/reorder";
import { cn } from "@/lib/utils";
import { isArchiveMilestoneId, type Milestone } from "../../milestone";
import type { Task } from "../../task";
import {
  ArchiveIcon,
  ChevronDownIcon,
  EyeOffIcon,
  ChevronUpIcon,
  GripIcon,
  PlusIcon,
  XIcon,
} from "./icons";
import { MilestonePlate } from "./status-icon";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "./ui/sheet";

const moveButtonClass =
  "flex h-[30px] w-9 items-center justify-center rounded-[5px] border border-input bg-card hover:bg-muted disabled:pointer-events-none disabled:opacity-30";

/** 列1本ぶんの行。milestoneがnullなら未分類の列 */
function ColumnRow({
  milestone,
  look,
  doneCount,
  totalCount,
  reorder,
  onJump,
}: {
  milestone: Milestone | null;
  look: MilestoneLook;
  doneCount: number;
  totalCount: number;
  reorder: ReorderControls;
  onJump: () => void;
}) {
  const title = milestone?.title ?? "未分類";
  return (
    <div
      {...reorder.itemProps}
      className={cn(
        "group/row flex items-center gap-1.5 border-b border-rule px-3 hover:bg-muted focus-within:bg-muted",
        reorder.isDragging && "opacity-40",
        reorder.isOver && "ring-2 ring-ring ring-inset",
      )}
    >
      <span
        {...reorder.handleProps}
        aria-hidden="true"
        title="ドラッグで並び替え"
        className="flex h-10 w-6 flex-none cursor-grab items-center justify-center text-muted-foreground active:cursor-grabbing"
      >
        <GripIcon size={14} />
      </span>
      <button
        type="button"
        onClick={onJump}
        className="flex min-w-0 flex-1 flex-col gap-2 px-1.5 py-3.5 text-left"
      >
        <span className="flex items-start gap-2.5">
          <MilestonePlate no={look.no} bg={look.plateBg} fg={look.plateFg} size="sm" />
          <span className="min-w-0 text-[15px] leading-[1.45] font-bold break-words">{title}</span>
        </span>
        {milestone === null ? (
          <span className="pl-[34px] text-xs text-[#4a515b]">{totalCount}件</span>
        ) : (
          <span className="flex items-center gap-2.5 pl-[34px] text-xs text-[#4a515b]">
            <span>{milestone.status}</span>
            <span className="flex h-[5px] max-w-[140px] flex-1 overflow-hidden rounded-full bg-border">
              <span
                style={{
                  width: totalCount === 0 ? 0 : `${(doneCount / totalCount) * 100}%`,
                  background: look.color,
                }}
              />
            </span>
            <span>
              {doneCount}/{totalCount}
            </span>
          </span>
        )}
      </button>
      {/* ドラッグできないときの代わり。ホバー中かフォーカスが行の中にあるときだけ出す */}
      <span className="hidden flex-col gap-0.5 group-hover/row:flex group-focus-within/row:flex">
        <button
          type="button"
          onClick={reorder.onMoveUp}
          disabled={!reorder.canMoveUp}
          aria-label={`${title}を上へ移動`}
          title="上へ移動"
          className={moveButtonClass}
        >
          <ChevronUpIcon size={12} />
        </button>
        <button
          type="button"
          onClick={reorder.onMoveDown}
          disabled={!reorder.canMoveDown}
          aria-label={`${title}を下へ移動`}
          title="下へ移動"
          className={moveButtonClass}
        >
          <ChevronDownIcon size={12} />
        </button>
      </span>
    </div>
  );
}

export function MilestoneDrawer({
  open,
  onOpenChange,
  columns,
  hiddenMilestones,
  tasks,
  looks,
  onJumpToMilestone,
  onOpenMilestone,
  onAddMilestone,
  getReorderControls,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // ロードマップの列と同じ並び。未分類の列はmilestoneがnull
  columns: { id: string; milestone: Milestone | null }[];
  hiddenMilestones: Milestone[];
  tasks: Task[];
  looks: Map<string, MilestoneLook>;
  // 表示中のマイルストーンは列へ移動する。非表示のものは列がないので詳細を開く
  onJumpToMilestone: (id: string) => void;
  onOpenMilestone: (id: string) => void;
  onAddMilestone: () => void;
  getReorderControls: (id: string) => ReorderControls;
}) {
  const countOf = (id: string) => {
    const msTasks = tasks.filter((t) => t.milestone === id);
    return { done: msTasks.filter((t) => t.status === "done").length, total: msTasks.length };
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" aria-describedby="milestone-drawer-description">
        <div className="flex flex-none items-center gap-2.5 pt-[18px] pr-4 pl-6">
          <SheetTitle className="mr-auto text-lg font-bold">マイルストーン</SheetTitle>
          <button
            type="button"
            onClick={onAddMilestone}
            aria-label="マイルストーンを追加"
            title="マイルストーンを追加"
            className="flex h-10 w-10 items-center justify-center rounded-md border border-input bg-card hover:bg-muted"
          >
            <PlusIcon size={16} />
          </button>
          <SheetClose
            aria-label="閉じる"
            className="flex h-10 w-10 items-center justify-center rounded-md hover:bg-muted"
          >
            <XIcon size={17} />
          </SheetClose>
        </div>
        <SheetDescription
          id="milestone-drawer-description"
          className="mx-6 mt-1.5 mb-3.5 text-[12.5px] leading-relaxed text-muted-foreground"
        >
          押すとその列まで移動します。並べた順に左から表示されます。
        </SheetDescription>

        <div className="min-h-0 flex-1 overflow-y-auto pb-7">
          <div className="flex flex-col border-t border-rule">
            {columns.map(({ id, milestone }) => {
              const { done, total } = milestone
                ? countOf(milestone.id)
                : { done: 0, total: tasks.filter((t) => t.milestone === null).length };
              return (
                <ColumnRow
                  key={id}
                  milestone={milestone}
                  look={milestone ? lookOf(looks, milestone.id) : UNASSIGNED_LOOK}
                  doneCount={done}
                  totalCount={total}
                  reorder={getReorderControls(id)}
                  onJump={() => onJumpToMilestone(id)}
                />
              );
            })}
            {columns.length <= 1 && (
              <p className="px-6 py-4 text-[13px] text-muted-foreground">
                マイルストーンはまだありません。＋から追加できます。
              </p>
            )}
          </div>

          {hiddenMilestones.length > 0 && (
            <div className="mx-6 mt-6 flex flex-col gap-0.5">
              <span className="mb-1.5 text-[12.5px] text-muted-foreground">
                非表示のマイルストーン
              </span>
              {hiddenMilestones.map((milestone) => {
                const { done, total } = countOf(milestone.id);
                const isArchive = isArchiveMilestoneId(milestone.id);
                return (
                  <button
                    key={milestone.id}
                    type="button"
                    onClick={() => onOpenMilestone(milestone.id)}
                    className="-mx-2 flex min-h-11 items-center gap-2.5 rounded-md px-2 text-left text-sm hover:bg-muted"
                  >
                    {isArchive ? (
                      <span className="flex w-6 justify-center text-[#4a515b]">
                        <ArchiveIcon size={16} />
                      </span>
                    ) : (
                      <span className="flex w-6 justify-center text-[#4a515b]">
                        <EyeOffIcon size={16} />
                      </span>
                    )}
                    <span className="min-w-0 flex-1 break-words">{milestone.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {isArchive ? `${total}件` : `${done}/${total}`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
