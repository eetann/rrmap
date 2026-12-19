import { DropdownMenu } from "radix-ui";
import { Fragment, useState } from "react";
import type { MilestoneLook } from "@/lib/milestone-look";
import { type ReorderControls, useDragReorder } from "@/lib/reorder";
import { buildTaskTree } from "@/lib/task-tree";
import type { Milestone } from "../../milestone";
import { UNASSIGNED_ORDER_ID } from "../../milestone-order";
import { isHideableTaskStatus, type Task } from "../../task";
import { AddTaskRow } from "./add-task-row";
import { ConfirmDialog } from "./confirm-dialog";
import {
  ArchiveIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  MoreHorizontalIcon,
} from "./icons";
import { MilestonePlate } from "./status-icon";
import { TaskRow, type TaskRowVisibilityAction } from "./task-row";

type GetVisibilityAction = (task: Task) => TaskRowVisibilityAction | undefined;

/**
 * 同じ親を持つタスクだけで並び替えるので、子タスクの一覧は別のフックを持たせる。
 * 並び順そのものはマイルストーンをまたいだ1本の配列なので、
 * 親でも子でも「並べ替えた一覧のid」をそのまま送れば足りる。
 */
function ChildTaskRows({
  tasks,
  color,
  onOpenTask,
  onReorderTasks,
  getVisibilityAction,
}: {
  tasks: Task[];
  color: string;
  onOpenTask: (id: string) => void;
  onReorderTasks: (ids: string[]) => void;
  getVisibilityAction: GetVisibilityAction;
}) {
  const { getControls } = useDragReorder(
    tasks.map((task) => task.id),
    onReorderTasks,
  );

  return (
    <>
      {tasks.map((task) => (
        <TaskRow
          key={task.id}
          task={task}
          onClick={() => onOpenTask(task.id)}
          reorder={getControls(task.id)}
          visibilityAction={getVisibilityAction(task)}
          childColor={color}
        />
      ))}
    </>
  );
}

function TaskRows({
  tasks,
  color,
  onOpenTask,
  onReorderTasks,
  getVisibilityAction,
}: {
  tasks: Task[];
  color: string;
  onOpenTask: (id: string) => void;
  onReorderTasks: (ids: string[]) => void;
  getVisibilityAction: GetVisibilityAction;
}) {
  const nodes = buildTaskTree(tasks);
  // 子タスクは親についていくので、並び替えの対象はトップレベルのタスクだけ
  const { getControls } = useDragReorder(
    nodes.map((node) => node.task.id),
    onReorderTasks,
  );

  return (
    <>
      {nodes.map((node) => (
        <Fragment key={node.task.id}>
          <TaskRow
            task={node.task}
            onClick={() => onOpenTask(node.task.id)}
            reorder={getControls(node.task.id)}
            visibilityAction={getVisibilityAction(node.task)}
          />
          {node.children.length > 0 && (
            <ChildTaskRows
              tasks={node.children}
              color={color}
              onOpenTask={onOpenTask}
              onReorderTasks={onReorderTasks}
              getVisibilityAction={getVisibilityAction}
            />
          )}
        </Fragment>
      ))}
    </>
  );
}

type MenuAction = {
  label: string;
  icon: React.ReactNode;
  onSelect: () => void;
  disabled?: boolean;
};

const menuItemClass =
  "flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-[13px] outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-muted";

/** 列の見出しの操作メニュー。列の幅が狭いので、操作はここへまとめる */
function ColumnMenu({
  title,
  progressLabel,
  groups,
}: {
  title: string;
  progressLabel: string | null;
  groups: MenuAction[][];
}) {
  const nonEmpty = groups.filter((group) => group.length > 0);
  if (nonEmpty.length === 0) {
    return null;
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={`${title}の操作`}
          title="操作"
          className="inline-flex h-[34px] w-[34px] flex-shrink-0 items-center justify-center rounded-md text-foreground hover:bg-card data-[state=open]:bg-card"
        >
          <MoreHorizontalIcon size={16} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-50 min-w-56 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
        >
          {progressLabel !== null && (
            <DropdownMenu.Label className="px-2.5 py-1.5 text-xs text-muted-foreground">
              {progressLabel}
            </DropdownMenu.Label>
          )}
          {nonEmpty.map((group, i) => (
            <Fragment key={group[0]?.label ?? i}>
              {i > 0 && <DropdownMenu.Separator className="my-1 h-px bg-rule" />}
              {group.map((action) => (
                <DropdownMenu.Item
                  key={action.label}
                  onSelect={action.onSelect}
                  disabled={action.disabled}
                  className={menuItemClass}
                >
                  {action.icon}
                  {action.label}
                </DropdownMenu.Item>
              ))}
            </Fragment>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function MilestoneSection({
  milestone,
  look,
  tasks,
  onOpenTask,
  onOpenMilestone,
  onAddTask,
  onHideTasks,
  onUnhideTask,
  onReorderTasks,
  reorder,
}: {
  milestone: Milestone | null;
  look: MilestoneLook;
  // 非表示のタスクも含めて渡す。進捗の数には非表示のタスクも数える
  tasks: Task[];
  onOpenTask: (id: string) => void;
  onOpenMilestone: (id: string) => void;
  onAddTask: (title: string) => Promise<void>;
  // 片付いたタスクを一覧から外す。未分類ではアーカイブへ移し、マイルストーン所属では非表示にする
  onHideTasks: (ids: string[]) => void;
  onUnhideTask: (id: string) => void;
  onReorderTasks: (ids: string[]) => void;
  reorder?: ReorderControls;
}) {
  const [showHidden, setShowHidden] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const doneCount = tasks.filter((t) => t.status === "done").length;
  // 未分類はマイルストーンという入れ物がないので、所属ごとアーカイブへ移して片付ける
  const isArchiveMode = milestone === null;
  const hiddenCount = tasks.filter((t) => t.hidden).length;
  const displayedTasks = showHidden ? tasks : tasks.filter((t) => !t.hidden);
  const hideableTasks = tasks.filter((t) => !t.hidden && isHideableTaskStatus(t.status));
  const title = milestone?.title ?? "未分類";

  const getVisibilityAction: GetVisibilityAction = (task) => {
    if (task.hidden) {
      return { kind: "unhide", onClick: () => onUnhideTask(task.id) };
    }
    if (!isHideableTaskStatus(task.status)) {
      return undefined;
    }
    return { kind: isArchiveMode ? "archive" : "hide", onClick: () => onHideTasks([task.id]) };
  };

  const hideAll = () => {
    // アーカイブは所属が変わるので確認する。非表示はすぐ戻せるので確認しない
    if (isArchiveMode) {
      setArchiveConfirmOpen(true);
      return;
    }
    onHideTasks(hideableTasks.map((t) => t.id));
  };

  const tidyActions: MenuAction[] =
    hideableTasks.length > 0
      ? [
          {
            label: `完了・中止 ${hideableTasks.length} 件を${isArchiveMode ? "アーカイブ" : "非表示"}`,
            icon: isArchiveMode ? <ArchiveIcon size={14} /> : <EyeOffIcon size={14} />,
            onSelect: hideAll,
          },
        ]
      : [];
  const moveActions: MenuAction[] = reorder
    ? [
        {
          label: "左へ移動",
          icon: <ChevronUpIcon size={14} className="-rotate-90" />,
          onSelect: reorder.onMoveUp,
          disabled: !reorder.canMoveUp,
        },
        {
          label: "右へ移動",
          icon: <ChevronDownIcon size={14} className="-rotate-90" />,
          onSelect: reorder.onMoveDown,
          disabled: !reorder.canMoveDown,
        },
      ]
    : [];
  const idActions: MenuAction[] = milestone
    ? [
        {
          label: `${milestone.id} をコピー`,
          icon: <CopyIcon size={14} />,
          onSelect: () => void navigator.clipboard.writeText(milestone.id),
        },
      ]
    : [];

  return (
    <>
      <section
        data-milestone-column={milestone?.id ?? UNASSIGNED_ORDER_ID}
        aria-label={title}
        className="flex w-[320px] flex-none scroll-ml-4 flex-col"
      >
        <div
          className="flex flex-col gap-2 px-0.5 pb-2.5"
          style={{ borderBottom: `4px ${look.dashed ? "dashed" : "solid"} ${look.color}` }}
        >
          <div className="flex items-start gap-2.5">
            <MilestonePlate no={look.no} bg={look.plateBg} fg={look.plateFg} />
            {milestone ? (
              <button
                type="button"
                onClick={() => onOpenMilestone(milestone.id)}
                className="min-w-0 flex-1 rounded-sm pt-[3px] text-left text-base leading-[1.45] font-bold break-words hover:underline hover:underline-offset-4"
              >
                {milestone.title}
              </button>
            ) : (
              <span className="min-w-0 flex-1 pt-[3px] text-base leading-[1.45] font-bold">
                未分類
              </span>
            )}
            <ColumnMenu
              title={title}
              progressLabel={milestone ? `${doneCount} / ${tasks.length} 完了` : null}
              groups={[tidyActions, moveActions, idActions]}
            />
          </div>
          {milestone && (
            <div className="flex items-center gap-2.5 pl-10 text-xs text-[#4a515b]">
              <span>{milestone.status}</span>
              <span
                role="progressbar"
                aria-label="完了したタスクの割合"
                aria-valuemin={0}
                aria-valuemax={tasks.length}
                aria-valuenow={doneCount}
                className="flex h-[5px] flex-1 overflow-hidden rounded-full bg-border"
              >
                <span
                  style={{
                    width: tasks.length === 0 ? 0 : `${(doneCount / tasks.length) * 100}%`,
                    background: look.color,
                  }}
                />
              </span>
              <span>
                {doneCount}/{tasks.length}
              </span>
            </div>
          )}
        </div>

        <div className="rounded-b-lg border border-t-0 border-border bg-card">
          <TaskRows
            tasks={displayedTasks}
            color={look.color}
            onOpenTask={onOpenTask}
            onReorderTasks={onReorderTasks}
            getVisibilityAction={getVisibilityAction}
          />
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setShowHidden((prev) => !prev)}
              aria-pressed={showHidden}
              className="flex min-h-10 w-full items-center gap-2 border-b border-rule px-3 text-left text-[12.5px] text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {showHidden ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}
              非表示 {hiddenCount} 件を{showHidden ? "隠す" : "表示"}
            </button>
          )}
          <AddTaskRow onAdd={onAddTask} />
        </div>
      </section>
      {/* ポータルでもReactのイベントは親へ伝わるので、列の外に置く */}
      <ConfirmDialog
        open={archiveConfirmOpen}
        onOpenChange={setArchiveConfirmOpen}
        title={`完了・中止の${hideableTasks.length}件をアーカイブへ移動しますか？`}
        description="アーカイブからは戻せます。"
        confirmLabel="アーカイブへ移動"
        onConfirm={() => onHideTasks(hideableTasks.map((t) => t.id))}
      />
    </>
  );
}
