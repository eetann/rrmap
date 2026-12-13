import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import {
  MILESTONE_STATUS_META,
  MILESTONE_STATUS_OPTIONS,
  TASK_STATUS_META,
  TASK_STATUS_OPTIONS,
} from "@/lib/status";
import {
  ARCHIVE_MILESTONE_ID,
  isArchiveMilestoneId,
  type Milestone,
  type MilestoneStatus,
} from "../../milestone";
import { isHideableTaskStatus, type Task, type TaskStatus } from "../../task";
import { clampRelatedHeight, useRelatedListHeight } from "../lib/related-list-height";
import { Combobox, type ComboboxOption } from "./combobox";
import { ConfirmDialog } from "./confirm-dialog";
import { CopyIdButton } from "./copy-id-button";
import { ArchiveIcon, ArrowUpRightIcon, EyeIcon, EyeOffIcon, TrashIcon, XIcon } from "./icons";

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
  tasks,
  milestones,
  onClose,
  onTaskChange,
  onTaskArchive,
  onTaskHiddenChange,
  onTaskDelete,
  onMilestoneChange,
  onOpenTask,
}: {
  target: SidePeekTarget;
  // 親タスクの選択肢と子タスクの一覧に使う
  tasks: Task[];
  milestones: Milestone[];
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
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const targetKey =
    target.type === "task" ? `task-${target.task.id}` : `milestone-${target.milestone.id}`;
  // 組み込みのアーカイブはファイルを持たないので、タイトル・ステータス・本文を編集できない
  const isBuiltinMilestone =
    target.type === "milestone" && isArchiveMilestoneId(target.milestone.id);
  const [isEditingBody, setIsEditingBody] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const isComposingTitleRef = useRef(false);
  const isComposingBodyRef = useRef(false);
  const isTitleFocusedRef = useRef(false);
  const isBodyFocusedRef = useRef(false);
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
    setIsEditingBody(false);
    isComposingTitleRef.current = false;
    isComposingBodyRef.current = false;
    isTitleFocusedRef.current = false;
    isBodyFocusedRef.current = false;
  }, [targetKey]);

  useEffect(() => {
    if (isEditingBody) {
      bodyRef.current?.focus();
    }
  }, [isEditingBody]);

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
  const statusMeta =
    target.type === "task"
      ? TASK_STATUS_META[target.task.status]
      : MILESTONE_STATUS_META[target.milestone.status];

  const statusOptions: ComboboxOption[] =
    target.type === "task"
      ? TASK_STATUS_OPTIONS.map((status) => ({
          value: status,
          label: TASK_STATUS_META[status].label,
        }))
      : MILESTONE_STATUS_OPTIONS.map((status) => ({
          value: status,
          label: MILESTONE_STATUS_META[status].label,
        }));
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
  const [bodyValue, setBodyValue] = useState(body);

  // 自動保存後のSSE再取得でpropsが更新された際、編集中に上書きすると
  // 未確定文字の確定や入力中の文字が巻き戻ってしまうため、
  // フォーカス中・IME変換中は同期しない（blur時にflushして追いつかせる）
  useEffect(() => {
    if (!isComposingTitleRef.current && !isTitleFocusedRef.current) {
      setTitleValue(title);
    }
  }, [title]);

  useEffect(() => {
    if (!isComposingBodyRef.current && !isBodyFocusedRef.current) {
      setBodyValue(body);
    }
  }, [body]);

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

  const handleBodyChange = (value: string) => {
    setBodyValue(value);
    commitBody(value, true);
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
    // 幅が狭いと一覧と並べる余裕がないので、全面に重ねて出す
    <div
      key={targetKey}
      className="fixed inset-0 z-40 flex flex-col bg-background xl:static xl:z-auto xl:h-full xl:w-[480px] xl:flex-shrink-0 xl:border-l xl:border-border"
      style={{ animation: "side-peek-slide-in 160ms ease-out" }}
    >
      <div className="flex flex-shrink-0 items-center justify-between border-b border-border px-4 py-3 xl:px-5 xl:py-4">
        <div className="flex items-center gap-1">
          <span className="text-xs text-muted-foreground tabular-nums">{idLabel}</span>
          <CopyIdButton id={idLabel} />
        </div>
        <div className="flex items-center gap-1">
          {/* 未分類はアーカイブで片付けるので、非表示はマイルストーン所属のタスクだけに出す */}
          {target.type === "task" &&
            target.task.milestone !== null &&
            target.task.milestone !== ARCHIVE_MILESTONE_ID &&
            (target.task.hidden || isHideableTaskStatus(target.task.status)) && (
              <button
                type="button"
                onClick={() => onTaskHiddenChange(target.task.id, !target.task.hidden)}
                title={target.task.hidden ? "一覧に再表示" : "一覧から非表示"}
                aria-pressed={target.task.hidden}
                className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {target.task.hidden ? <EyeIcon /> : <EyeOffIcon />}
              </button>
            )}
          {target.type === "task" && target.task.milestone !== ARCHIVE_MILESTONE_ID && (
            <button
              type="button"
              onClick={() => onTaskArchive(target.task.id)}
              title="アーカイブへ移動"
              className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ArchiveIcon />
            </button>
          )}
          {target.type === "task" && (
            <button
              type="button"
              onClick={() => setDeleteConfirmOpen(true)}
              title="タスクを削除"
              className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <TrashIcon />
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
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <XIcon />
          </button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-shrink-0 flex-col gap-4.5 px-4 pt-4 pb-4 xl:px-6 xl:pt-5.5">
          <textarea
            ref={titleRef}
            rows={1}
            readOnly={isBuiltinMilestone}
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
              setIsEditingBody(true);
            }}
            className="w-full resize-none overflow-hidden break-words border-b border-transparent bg-transparent py-1 text-[19px] font-bold leading-snug text-foreground outline-none focus:border-primary"
          />

          {!isBuiltinMilestone && (
            <div className="flex items-center gap-3 text-[13px]">
              <span className="w-[88px] flex-shrink-0 text-muted-foreground">ステータス</span>
              <Combobox
                value={target.type === "task" ? target.task.status : target.milestone.status}
                options={statusOptions}
                onChange={handleStatusChange}
                // 選択肢が少なく一覧で足りるので検索欄は出さない
                searchable={false}
                ariaLabel="ステータス"
                className="w-fit rounded-full py-1.5 pr-3 pl-3 text-[12.5px] font-semibold"
                style={{ background: statusMeta.bg, color: statusMeta.fg }}
                contentClassName="w-[170px] min-w-0"
              />
            </div>
          )}

          {target.type === "milestone" && !isBuiltinMilestone && (
            <div className="flex items-center gap-3 text-[13px]">
              <span className="w-[88px] flex-shrink-0 text-muted-foreground">タスク一覧</span>
              <label className="flex items-center gap-2 text-foreground">
                <input
                  type="checkbox"
                  checked={!target.milestone.hidden}
                  onChange={(e) =>
                    onMilestoneChange(target.milestone.id, { hidden: !e.target.checked })
                  }
                  className="h-4 w-4 rounded border-border"
                />
                表示する
              </label>
            </div>
          )}

          {target.type === "task" && (
            <div className="flex items-center gap-3 text-[13px]">
              <span className="w-[88px] flex-shrink-0 text-muted-foreground">マイルストーン</span>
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
                className="min-w-0 flex-1 rounded-md border border-border bg-background px-2.5 py-1.5 text-left text-[13px] text-foreground"
              />
            </div>
          )}

          {target.type === "task" && (
            <div className="flex items-center gap-3 text-[13px]">
              <span className="w-[88px] flex-shrink-0 text-muted-foreground">親タスク</span>
              {canHaveParent ? (
                <>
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
                    className="min-w-0 flex-1 rounded-md border border-border bg-background px-2.5 py-1.5 text-left text-[13px] text-foreground"
                  />
                  {parentTaskId !== null && (
                    <button
                      type="button"
                      onClick={() => onOpenTask(parentTaskId)}
                      title="親タスクを開く"
                      className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <ArrowUpRightIcon />
                    </button>
                  )}
                </>
              ) : (
                <span className="text-muted-foreground">子タスクがあるため設定できません</span>
              )}
            </div>
          )}

          <div className="h-px bg-border" />
        </div>

        <div
          ref={bodyAreaRef}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-4 pb-4 xl:px-6 xl:pb-5.5"
        >
          {isBuiltinMilestone ? (
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              {
                "rrmapが用意している組み込みのマイルストーン。片付けておきたいタスクの置き場で、タイトルや本文は編集できない。ここから別のマイルストーンへ移し直せる。"
              }
            </p>
          ) : isEditingBody ? (
            <textarea
              ref={bodyRef}
              value={bodyValue}
              onChange={(e) => handleBodyChange(e.target.value)}
              onCompositionStart={() => {
                isComposingBodyRef.current = true;
              }}
              onCompositionEnd={(e) => {
                isComposingBodyRef.current = false;
                handleBodyChange(e.currentTarget.value);
              }}
              onFocus={() => {
                isBodyFocusedRef.current = true;
              }}
              onBlur={(e) => {
                isBodyFocusedRef.current = false;
                setIsEditingBody(false);
                commitBody(e.currentTarget.value, false);
              }}
              placeholder={BODY_PLACEHOLDER}
              className="min-h-0 w-full flex-1 resize-none border-none bg-transparent text-[13.5px] font-mono leading-relaxed text-foreground outline-none placeholder:text-muted-foreground"
            />
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={() => setIsEditingBody(true)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  setIsEditingBody(true);
                }
              }}
              className="min-h-[170px] w-full grow cursor-text rounded-md"
            >
              {body.trim() === "" ? (
                <span className="text-[13.5px] font-mono text-muted-foreground">
                  {BODY_PLACEHOLDER}
                </span>
              ) : (
                <div className="prose prose-sm max-w-none text-[13.5px] font-mono leading-relaxed text-foreground prose-headings:text-foreground prose-strong:text-foreground prose-code:text-foreground prose-code:before:content-none prose-code:after:content-none prose-pre:border prose-pre:border-border prose-pre:bg-muted prose-pre:text-foreground [&>:first-child]:mt-0 [&>:last-child]:mb-0 dark:prose-invert">
                  <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>{body}</ReactMarkdown>
                </div>
              )}
            </div>
          )}
        </div>

        {relatedList && (
          <>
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
              className="group relative h-px flex-none cursor-row-resize touch-none bg-border outline-none"
            >
              {/* 1pxの線だけだと掴みにくいので、上下に当たり判定を広げる */}
              <div className="absolute inset-x-0 -top-1.5 -bottom-1.5" />
              <div className="pointer-events-none absolute inset-x-0 -top-px -bottom-px bg-primary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 group-active:opacity-100" />
            </div>
            <div
              ref={relatedListRef}
              // 未調整のときは本文を広く見せるため、一覧は控えめな高さに留める
              className={`flex-none overflow-y-auto px-4 pb-4 xl:px-6 ${relatedHeight === null ? "max-h-[30%]" : ""}`}
              // 調整後に画面が縮んでも本文が潰れないよう、割合の上限もかけておく
              style={
                relatedHeight === null ? undefined : { height: relatedHeight, maxHeight: "70%" }
              }
            >
              <RelatedTaskList
                label={relatedList.label}
                tasks={relatedList.tasks}
                onOpenTask={onOpenTask}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function RelatedTaskList({
  label,
  tasks,
  onOpenTask,
}: {
  label: string;
  tasks: Task[];
  onOpenTask: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="sticky top-0 z-10 bg-background pt-4 pb-1.5 text-[11px] tracking-wide text-muted-foreground uppercase">
        {label}
      </div>
      {tasks.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">タスクなし</p>
      ) : (
        tasks.map((t) => (
          <button
            type="button"
            key={t.id}
            onClick={() => onOpenTask(t.id)}
            className="break-words rounded-lg border border-border px-3 py-2 text-left text-[13px] hover:bg-muted"
          >
            {t.title}
          </button>
        ))
      )}
    </div>
  );
}
