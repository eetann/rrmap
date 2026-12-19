import { useEffect, useRef, useState } from "react";
import { lookOf, type MilestoneLook } from "@/lib/milestone-look";
import { MILESTONE_STATUS_STEPS, TASK_STATUS_LABEL, TASK_STATUS_STEPS } from "@/lib/status";
import {
  ARCHIVE_MILESTONE_ID,
  isArchiveMilestoneId,
  type Milestone,
  type MilestoneStatus,
} from "../../milestone";
import { isHideableTaskStatus, type Task, type TaskStatus } from "../../task";
import { clampRelatedHeight, useRelatedListHeight } from "../lib/related-list-height";
import { BodyEditor, type BodyEditorHandle } from "./body-editor";
import { Combobox, type ComboboxOption } from "./combobox";
import { ConfirmDialog } from "./confirm-dialog";
import { CopyIdButton } from "./copy-id-button";
import { ArchiveIcon, ArrowUpRightIcon, EyeIcon, EyeOffIcon, TrashIcon, XIcon } from "./icons";
import { MilestonePlate, StatusIcon } from "./status-icon";
import { StatusStepper } from "./status-stepper";

const headerButtonClass =
  "flex h-10 w-10 items-center justify-center rounded-md text-foreground hover:bg-muted";
const fieldClass =
  "min-h-10 min-w-0 flex-1 rounded-md border border-input bg-card px-2.5 text-left text-[13.5px] text-foreground hover:border-foreground";

const BODY_PLACEHOLDER = "メモを書く（方針・意思決定など）";
// マイルストーン未設定(null)をComboboxの値として扱うための番兵。IDは MS-xxxx 形式なので衝突しない
const NO_MILESTONE = "__none__";
// 親タスクなし(null)をComboboxの値として扱うための番兵。IDは TASK-xxxx 形式なので衝突しない
const NO_PARENT = "__no_parent__";
// キーボードで一覧の高さを変えるときの1回あたりの量
const RESIZE_KEY_STEP = 24;

export type SidePeekTarget =
  | { type: "task"; task: Task }
  | { type: "milestone"; milestone: Milestone; relatedTasks: Task[] };

export function SidePeek({
  target,
  accentColor,
  tasks,
  milestones,
  looks,
  onClose,
  onTaskChange,
  onTaskArchive,
  onTaskHiddenChange,
  onTaskDelete,
  onMilestoneChange,
  onOpenTask,
}: {
  target: SidePeekTarget;
  // どのマイルストーンのものか一目で分かるよう、シートの上端をその色で塗る
  accentColor: string;
  // 親タスクの選択肢と子タスクの一覧に使う
  tasks: Task[];
  milestones: Milestone[];
  looks: Map<string, MilestoneLook>;
  onClose: () => void;
  onTaskChange: (
    id: string,
    patch: Partial<Pick<Task, "title" | "status" | "milestone" | "parent" | "body">>,
    debounce?: boolean,
  ) => void;
  onTaskArchive: (id: string) => void;
  onTaskHiddenChange: (id: string, hidden: boolean) => void;
  onTaskDelete: (id: string) => void;
  onMilestoneChange: (
    id: string,
    patch: Partial<Pick<Milestone, "title" | "status" | "hidden" | "body">>,
    debounce?: boolean,
  ) => void;
  onOpenTask: (id: string) => void;
}) {
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const bodyRef = useRef<BodyEditorHandle>(null);
  const targetKey =
    target.type === "task" ? `task-${target.task.id}` : `milestone-${target.milestone.id}`;
  // 組み込みのアーカイブはファイルを持たないので、タイトル・ステータス・本文を編集できない
  const isBuiltinMilestone =
    target.type === "milestone" && isArchiveMilestoneId(target.milestone.id);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const isComposingTitleRef = useRef(false);
  const isTitleFocusedRef = useRef(false);
  const bodyAreaRef = useRef<HTMLDivElement>(null);
  const relatedListRef = useRef<HTMLDivElement>(null);
  const { height: relatedHeight, setHeight: setRelatedHeight } = useRelatedListHeight();

  useEffect(() => {
    // 編集できないタイトルを選択状態にすると書き換えられそうに見えてしまう
    if (isBuiltinMilestone) {
      return;
    }
    titleRef.current?.focus();
    titleRef.current?.select();
  }, [isBuiltinMilestone]);

  useEffect(() => {
    isComposingTitleRef.current = false;
    isTitleFocusedRef.current = false;
  }, [targetKey]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // ドロップダウンを開いている間のEscapeは、ドロップダウン側が握り潰すのでここでは閉じない
      if (e.key === "Escape" && !e.defaultPrevented) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const idLabel = target.type === "task" ? target.task.id : target.milestone.id;
  const title = target.type === "task" ? target.task.title : target.milestone.title;
  const body = target.type === "task" ? target.task.body : target.milestone.body;
  const currentMilestoneLook = target.type === "task" ? lookOf(looks, target.task.milestone) : null;
  const milestoneOptions: ComboboxOption[] = [
    { value: NO_MILESTONE, label: "未分類" },
    ...milestones.map((m) => ({ value: m.id, label: m.title })),
  ];
  const parentTaskId = target.type === "task" ? target.task.parent : null;
  const childTasks = target.type === "task" ? tasks.filter((t) => t.parent === target.task.id) : [];
  // 親子関係は1階層のみなので、子を持つタスクは子になれず、子タスクは親になれない
  const canHaveParent = target.type === "task" && childTasks.length === 0;
  const parentOptions: ComboboxOption[] =
    target.type === "task"
      ? [
          { value: NO_PARENT, label: "なし" },
          ...tasks
            .filter((t) => t.id !== target.task.id && t.parent === null)
            .map((t) => ({ value: t.id, label: t.title })),
        ]
      : [];

  const [titleValue, setTitleValue] = useState(title);

  // 自動保存後のSSE再取得でpropsが更新された際、編集中に上書きすると
  // 未確定文字の確定や入力中の文字が巻き戻ってしまうため、
  // フォーカス中・IME変換中は同期しない（blur時にflushして追いつかせる）
  useEffect(() => {
    if (!isComposingTitleRef.current && !isTitleFocusedRef.current) {
      setTitleValue(title);
    }
  }, [title]);

  useEffect(() => {
    const el = titleRef.current;
    if (!el) {
      return;
    }
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [titleValue]);

  // 値が変わっていないのにPATCHを投げると、中身が同じでもファイルが書き直され、
  // frontmatterの正規化（hidden: false の追記など）で余計な差分が出てしまう。
  // ピークを開くとタイトルにフォーカスが当たるので、開いて閉じただけでもblurが走る
  const commitTitle = (value: string, debounce: boolean) => {
    if (value === title) {
      return;
    }
    if (target.type === "task") {
      onTaskChange(target.task.id, { title: value }, debounce);
    } else {
      onMilestoneChange(target.milestone.id, { title: value }, debounce);
    }
  };

  const commitBody = (value: string, debounce: boolean) => {
    if (value === body) {
      return;
    }
    if (target.type === "task") {
      onTaskChange(target.task.id, { body: value }, debounce);
    } else {
      onMilestoneChange(target.milestone.id, { body: value }, debounce);
    }
  };

  const handleTitleChange = (value: string) => {
    setTitleValue(value);
    commitTitle(value, true);
  };

  const handleStatusChange = (value: string) => {
    if (target.type === "task") {
      if (value === target.task.status) {
        return;
      }
      onTaskChange(target.task.id, { status: value as TaskStatus });
    } else {
      if (value === target.milestone.status) {
        return;
      }
      onMilestoneChange(target.milestone.id, { status: value as MilestoneStatus });
    }
  };

  // 本文と一覧で分け合える高さ。区切り線の分は誤差として無視する
  const getAvailableHeight = () => {
    const bodyArea = bodyAreaRef.current;
    const list = relatedListRef.current;
    if (!bodyArea || !list) {
      return 0;
    }
    return list.getBoundingClientRect().bottom - bodyArea.getBoundingClientRect().top;
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const list = relatedListRef.current;
    if (!list || e.button !== 0) {
      return;
    }
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const startY = e.clientY;
    const startHeight = list.getBoundingClientRect().height;
    const available = getAvailableHeight();
    let latest = clampRelatedHeight(startHeight, available);
    const handleMove = (ev: PointerEvent) => {
      // 区切り線を上へ動かすほど一覧が高くなる
      latest = clampRelatedHeight(startHeight - (ev.clientY - startY), available);
      setRelatedHeight(latest, false);
    };
    const handleUp = () => {
      handle.removeEventListener("pointermove", handleMove);
      handle.removeEventListener("pointerup", handleUp);
      handle.removeEventListener("pointercancel", handleUp);
      setRelatedHeight(latest);
    };
    handle.addEventListener("pointermove", handleMove);
    handle.addEventListener("pointerup", handleUp);
    handle.addEventListener("pointercancel", handleUp);
  };

  const handleResizeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const list = relatedListRef.current;
    if (!list) {
      return;
    }
    let delta = 0;
    if (e.key === "ArrowUp") {
      delta = RESIZE_KEY_STEP;
    } else if (e.key === "ArrowDown") {
      delta = -RESIZE_KEY_STEP;
    } else {
      return;
    }
    e.preventDefault();
    const current = list.getBoundingClientRect().height;
    setRelatedHeight(clampRelatedHeight(current + delta, getAvailableHeight()));
  };

  // 本文が長くても押し下げられないよう、関連タスクは本文とは別のスクロール領域へ分ける
  let relatedList: { label: string; tasks: Task[] } | null = null;
  if (target.type === "milestone") {
    relatedList = { label: "このマイルストーンのタスク", tasks: target.relatedTasks };
  } else if (childTasks.length > 0) {
    relatedList = { label: "子タスク", tasks: childTasks };
  }

  return (
    // 幅が狭いと一覧と並べる余裕がないので、左に56pxだけ残して一覧に重ねる。広い画面では横に並べる
    <aside
      key={targetKey}
      aria-label={target.type === "task" ? "タスクの詳細" : "マイルストーンの詳細"}
      className="fixed inset-y-0 right-0 z-40 flex w-[calc(100%-56px)] max-w-[640px] flex-col bg-card shadow-[-16px_0_40px_rgb(29_33_41/0.25)] animate-[sheet-in-right_160ms_ease-out] xl:static xl:z-auto xl:h-full xl:w-[520px] xl:flex-none xl:border-l xl:border-border xl:shadow-none"
    >
      <div aria-hidden="true" className="h-1.5 flex-none" style={{ background: accentColor }} />
      <div className="flex flex-none items-center gap-1 border-b border-rule py-2.5 pr-3 pl-[22px]">
        <span className="text-[13px] text-[#4a515b]">{idLabel}</span>
        <CopyIdButton id={idLabel} className="h-9 w-9" />
        <span className="flex-1" />
        {/* 未分類はアーカイブで片付けるので、非表示はマイルストーン所属のタスクだけに出す */}
        {target.type === "task" &&
          target.task.milestone !== null &&
          target.task.milestone !== ARCHIVE_MILESTONE_ID &&
          (target.task.hidden || isHideableTaskStatus(target.task.status)) && (
            <button
              type="button"
              onClick={() => onTaskHiddenChange(target.task.id, !target.task.hidden)}
              title={target.task.hidden ? "一覧に再表示" : "一覧から非表示"}
              aria-label={target.task.hidden ? "一覧に再表示" : "一覧から非表示"}
              aria-pressed={target.task.hidden}
              className={headerButtonClass}
            >
              {target.task.hidden ? <EyeIcon size={17} /> : <EyeOffIcon size={17} />}
            </button>
          )}
        {target.type === "task" && target.task.milestone !== ARCHIVE_MILESTONE_ID && (
          <button
            type="button"
            onClick={() => onTaskArchive(target.task.id)}
            title="アーカイブへ移動"
            aria-label="アーカイブへ移動"
            className={headerButtonClass}
          >
            <ArchiveIcon size={17} />
          </button>
        )}
        {target.type === "task" && (
          <button
            type="button"
            onClick={() => setDeleteConfirmOpen(true)}
            title="タスクを削除"
            aria-label="タスクを削除"
            className="flex h-10 w-10 items-center justify-center rounded-md text-destructive hover:bg-destructive/10"
          >
            <TrashIcon size={17} />
          </button>
        )}
        {target.type === "task" && (
          <ConfirmDialog
            open={deleteConfirmOpen}
            onOpenChange={setDeleteConfirmOpen}
            title={`「${target.task.title}」を削除しますか？`}
            description="この操作は取り消せません。"
            confirmLabel="削除"
            destructive
            onConfirm={() => onTaskDelete(target.task.id)}
          />
        )}
        <button
          type="button"
          onClick={onClose}
          title="閉じる"
          aria-label="閉じる"
          className={headerButtonClass}
        >
          <XIcon size={17} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-none flex-col gap-5 px-6 pt-5">
          <textarea
            ref={titleRef}
            rows={1}
            readOnly={isBuiltinMilestone}
            aria-label="タイトル"
            value={titleValue}
            onChange={(e) => handleTitleChange(e.target.value)}
            onCompositionStart={() => {
              isComposingTitleRef.current = true;
            }}
            onCompositionEnd={(e) => {
              isComposingTitleRef.current = false;
              handleTitleChange(e.currentTarget.value);
            }}
            onFocus={() => {
              isTitleFocusedRef.current = true;
            }}
            onBlur={(e) => {
              isTitleFocusedRef.current = false;
              commitTitle(e.currentTarget.value, false);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter") {
                return;
              }
              // タイトルは1行なので改行は入れさせない
              e.preventDefault();
              // IMEの変換を確定するEnterまで拾うと、入力の途中で本文へ飛んでしまう。
              // Safariではcompositionendがkeydownより先に来てisComposingがfalseになるため、
              // IME処理中を示すkeyCode 229も見る
              if (e.nativeEvent.isComposing || e.keyCode === 229) {
                return;
              }
              // 本文へフォーカスが移るとタイトルがblurされ、そこでタイトルが確定する
              bodyRef.current?.focus();
            }}
            className="w-full resize-none overflow-hidden border-b-2 border-transparent bg-transparent py-0.5 text-[22px] leading-[1.45] font-bold break-words text-foreground outline-none focus:border-ring focus-visible:outline-none"
          />

          {target.type === "task" && (
            <StatusStepper
              value={target.task.status}
              steps={TASK_STATUS_STEPS.map((status) => ({
                value: status,
                label: TASK_STATUS_LABEL[status],
              }))}
              extra={{ value: "cancelled", label: TASK_STATUS_LABEL.cancelled }}
              onChange={handleStatusChange}
            />
          )}
          {target.type === "milestone" && !isBuiltinMilestone && (
            <StatusStepper
              value={target.milestone.status}
              steps={MILESTONE_STATUS_STEPS.map((status) => ({ value: status, label: status }))}
              onChange={handleStatusChange}
            />
          )}

          <div className="grid grid-cols-[100px_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 text-[13.5px]">
            {target.type === "milestone" && !isBuiltinMilestone && (
              <>
                <span className="text-muted-foreground">一覧</span>
                <label className="flex min-h-10 cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={!target.milestone.hidden}
                    onChange={(e) =>
                      onMilestoneChange(target.milestone.id, { hidden: !e.target.checked })
                    }
                    className="h-[18px] w-[18px] accent-foreground"
                  />
                  ロードマップに表示する
                </label>
              </>
            )}

            {target.type === "task" && currentMilestoneLook && (
              <>
                <span className="text-muted-foreground">マイルストーン</span>
                <div className="flex min-w-0 items-center gap-2">
                  <MilestonePlate
                    no={currentMilestoneLook.no}
                    bg={currentMilestoneLook.plateBg}
                    fg={currentMilestoneLook.plateFg}
                    size="sm"
                  />
                  <Combobox
                    value={target.task.milestone ?? NO_MILESTONE}
                    options={milestoneOptions}
                    onChange={(value) => {
                      const milestone = value === NO_MILESTONE ? null : value;
                      if (milestone === target.task.milestone) {
                        return;
                      }
                      onTaskChange(target.task.id, { milestone });
                    }}
                    ariaLabel="マイルストーン"
                    placeholder="未分類"
                    searchPlaceholder="マイルストーンを検索"
                    emptyText="マイルストーンが見つかりません"
                    className={fieldClass}
                  />
                </div>
              </>
            )}

            {target.type === "task" && (
              <>
                <span className="text-muted-foreground">親タスク</span>
                {canHaveParent ? (
                  <div className="flex min-w-0 items-center gap-1">
                    <Combobox
                      value={target.task.parent ?? NO_PARENT}
                      options={parentOptions}
                      onChange={(value) => {
                        const parent = value === NO_PARENT ? null : value;
                        if (parent === target.task.parent) {
                          return;
                        }
                        onTaskChange(target.task.id, { parent });
                      }}
                      ariaLabel="親タスク"
                      placeholder="なし"
                      searchPlaceholder="タスクを検索"
                      emptyText="タスクが見つかりません"
                      className={fieldClass}
                    />
                    {parentTaskId !== null && (
                      <button
                        type="button"
                        onClick={() => onOpenTask(parentTaskId)}
                        title="親タスクを開く"
                        aria-label="親タスクを開く"
                        className={headerButtonClass}
                      >
                        <ArrowUpRightIcon size={15} />
                      </button>
                    )}
                  </div>
                ) : (
                  <span className="text-muted-foreground">子タスクがあるため設定できません</span>
                )}
              </>
            )}
          </div>
        </div>

        <div
          ref={bodyAreaRef}
          className="mt-5 flex min-h-0 flex-1 flex-col overflow-y-auto border-t border-rule px-6 pt-4.5 pb-5"
        >
          {isBuiltinMilestone ? (
            <p className="text-[13.5px] leading-relaxed text-muted-foreground">
              {
                "rrmapが用意している組み込みのマイルストーン。片付けておきたいタスクの置き場で、タイトルや本文は編集できない。ここから別のマイルストーンへ移し直せる。"
              }
            </p>
          ) : (
            <BodyEditor
              key={targetKey}
              ref={bodyRef}
              value={body}
              placeholder={BODY_PLACEHOLDER}
              onChange={commitBody}
            />
          )}
        </div>

        {relatedList && (
          <div className="flex min-h-0 flex-none flex-col border-t border-border bg-sunken">
            {/* ドラッグで一覧の高さを変える。ダブルクリックで既定の高さに戻す */}
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="一覧の高さを調整"
              tabIndex={0}
              onPointerDown={handleResizePointerDown}
              onKeyDown={handleResizeKeyDown}
              onDoubleClick={() => setRelatedHeight(null)}
              title="ドラッグで高さを調整（ダブルクリックで元に戻す）"
              className="group flex h-4 flex-none cursor-row-resize touch-none justify-center pt-1.5"
            >
              <span className="h-1 w-10 rounded-full bg-[#c3c8cf] group-hover:bg-foreground group-active:bg-foreground" />
            </div>
            <div
              ref={relatedListRef}
              // 未調整のときは本文を広く見せるため、一覧は控えめな高さに留める
              className={`flex-none overflow-y-auto px-6 pb-6 ${relatedHeight === null ? "max-h-[30vh]" : ""}`}
              // 調整後に画面が縮んでも本文が潰れないよう、割合の上限もかけておく
              style={
                relatedHeight === null ? undefined : { height: relatedHeight, maxHeight: "70vh" }
              }
            >
              <RelatedTaskList
                label={relatedList.label}
                tasks={relatedList.tasks}
                color={accentColor}
                onOpenTask={onOpenTask}
              />
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

function RelatedTaskList({
  label,
  tasks,
  color,
  onOpenTask,
}: {
  label: string;
  tasks: Task[];
  color: string;
  onOpenTask: (id: string) => void;
}) {
  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-10 bg-sunken pt-2 pb-1.5 text-[12.5px] text-muted-foreground">
        {label}
      </div>
      {tasks.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">タスクなし</p>
      ) : (
        <div className="border-l-[3px] pl-2.5" style={{ borderColor: color }}>
          {tasks.map((t) => (
            <button
              type="button"
              key={t.id}
              onClick={() => onOpenTask(t.id)}
              className="flex min-h-11 w-full items-start gap-2.5 rounded-md px-1 py-2.5 text-left text-sm leading-normal hover:bg-card"
            >
              <span className="mt-0.5 flex">
                <StatusIcon status={t.status} size={15} />
              </span>
              <span
                className={`min-w-0 flex-1 break-words ${t.status === "cancelled" ? "text-muted-foreground line-through" : ""}`}
              >
                {t.title}
              </span>
              <span className="text-xs text-muted-foreground">{t.id}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
