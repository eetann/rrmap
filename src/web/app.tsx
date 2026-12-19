import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDragReorder } from "@/lib/reorder";
import { type TaskView, useRoute } from "@/lib/route";
import { buildVisibleColumns } from "@/lib/columns";
import { buildMilestoneLooks, lookOf, UNASSIGNED_LOOK } from "@/lib/milestone-look";
import { ARCHIVE_MILESTONE_ID, type Milestone } from "../milestone";
import { sortMilestonesByOrder, UNASSIGNED_ORDER_ID } from "../milestone-order";
import { applyPartialOrder } from "../order";
import { isHideableTaskStatus, type Task } from "../task";
import { sortTasksByOrder } from "../task-order";
import { AddMilestoneRow } from "./components/add-milestone-row";
import { AllTasksList } from "./components/all-tasks-list";
import { CommitButton } from "./components/commit-button";
import { MenuIcon, SearchIcon } from "./components/icons";
import { MilestoneDrawer } from "./components/milestone-drawer";
import { MilestoneSection } from "./components/milestone-section";
import { SidePeek, type SidePeekTarget } from "./components/side-peek";

export function App() {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [milestones, setMilestones] = useState<Milestone[] | null>(null);
  // 未分類の列の位置も含めた並び。order.jsonの中身をサーバーで整えたもの
  const [columnOrder, setColumnOrder] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [projectName, setProjectName] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  // ドロワーの＋から、ロードマップ側の入力欄を開かせるための合図
  const [addMilestoneRequested, setAddMilestoneRequested] = useState(false);
  const { route, navigate } = useRoute();
  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const refresh = useCallback(() => {
    Promise.all([
      fetch("/api/tasks").then((res) => res.json() as Promise<Task[]>),
      fetch("/api/milestones").then((res) => res.json() as Promise<Milestone[]>),
      fetch("/api/milestones/order").then((res) => res.json() as Promise<{ ids: string[] }>),
    ])
      .then(([fetchedTasks, fetchedMilestones, fetchedOrder]) => {
        setTasks(fetchedTasks);
        setMilestones(fetchedMilestones);
        setColumnOrder(fetchedOrder.ids);
      })
      .catch((err) => setError(String(err)));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    fetch("/api/project")
      .then((res) => res.json() as Promise<{ name: string }>)
      .then(({ name }) => {
        setProjectName(name);
        document.title = `${name} | rrmap`;
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const source = new EventSource("/api/events");
    source.addEventListener("changed", () => refresh());
    return () => source.close();
  }, [refresh]);

  const changeView = useCallback(
    (view: TaskView) => navigate({ view, panel: route.panel }),
    [navigate, route.panel],
  );

  const openTask = useCallback(
    (id: string) => navigate({ view: route.view, panel: { type: "task", id } }),
    [navigate, route.view],
  );

  const openMilestone = useCallback(
    (id: string) => navigate({ view: route.view, panel: { type: "milestone", id } }),
    [navigate, route.view],
  );

  const closePanel = useCallback(
    () => navigate({ view: route.view, panel: null }),
    [navigate, route.view],
  );

  const schedulePatch = useCallback(
    (url: string, key: string, body: Record<string, unknown>, debounce: boolean) => {
      const timers = debounceTimers.current;
      const existing = timers[key];
      if (existing !== undefined) {
        clearTimeout(existing);
      }
      const send = () => {
        delete timers[key];
        fetch(url, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }).catch(() => {});
      };
      if (debounce) {
        timers[key] = setTimeout(send, 500);
      } else {
        send();
      }
    },
    [],
  );

  const updateTask = useCallback(
    (
      id: string,
      patch: Partial<Pick<Task, "title" | "status" | "milestone" | "parent" | "hidden" | "body">>,
      debounce = false,
    ) => {
      // サーバー側でも、隠せないステータスへ戻したタスクは表示に戻している。見た目をそれに揃える
      const localPatch =
        patch.status !== undefined && !isHideableTaskStatus(patch.status)
          ? { ...patch, hidden: false }
          : patch;
      setTasks((prev) => prev?.map((t) => (t.id === id ? { ...t, ...localPatch } : t)) ?? prev);
      const field = Object.keys(patch)[0] ?? "misc";
      schedulePatch(`/api/tasks/${id}`, `task-${id}-${field}`, patch, debounce);
    },
    [schedulePatch],
  );

  const archiveTasks = useCallback(
    (ids: string[]) => {
      for (const id of ids) {
        updateTask(id, { milestone: ARCHIVE_MILESTONE_ID });
      }
    },
    [updateTask],
  );

  const archiveTask = useCallback((id: string) => archiveTasks([id]), [archiveTasks]);

  const hideTasks = useCallback(
    (ids: string[]) => {
      for (const id of ids) {
        updateTask(id, { hidden: true });
      }
    },
    [updateTask],
  );

  const setTaskHidden = useCallback(
    (id: string, hidden: boolean) => updateTask(id, { hidden }),
    [updateTask],
  );

  const unhideTask = useCallback((id: string) => setTaskHidden(id, false), [setTaskHidden]);

  const updateMilestone = useCallback(
    (
      id: string,
      patch: Partial<Pick<Milestone, "title" | "status" | "hidden" | "body">>,
      debounce = false,
    ) => {
      setMilestones((prev) => prev?.map((m) => (m.id === id ? { ...m, ...patch } : m)) ?? prev);
      const field = Object.keys(patch)[0] ?? "misc";
      schedulePatch(`/api/milestones/${id}`, `milestone-${id}-${field}`, patch, debounce);
    },
    [schedulePatch],
  );

  // 未分類の列もUNASSIGNED_ORDER_IDとして混ぜて並べ替える
  const reorderMilestones = useCallback(
    (reorderedIds: string[]) => {
      const nextOrder = applyPartialOrder(columnOrder, reorderedIds);
      setColumnOrder(nextOrder);
      setMilestones((prev) => (prev ? sortMilestonesByOrder(prev, nextOrder) : prev));
      fetch("/api/milestones/order", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: reorderedIds }),
      }).catch(() => {});
    },
    [columnOrder],
  );

  const reorderTasks = useCallback((reorderedIds: string[]) => {
    setTasks((prev) =>
      prev
        ? sortTasksByOrder(
            prev,
            applyPartialOrder(
              prev.map((t) => t.id),
              reorderedIds,
            ),
          )
        : prev,
    );
    fetch("/api/tasks/order", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: reorderedIds }),
    }).catch(() => {});
  }, []);

  // 列とドロワーで同じ並びを共有するので、フックも1つで済ませる
  const visibleColumnIds = useMemo(
    () => buildVisibleColumns(columnOrder, milestones ?? []),
    [columnOrder, milestones],
  );
  const { getControls } = useDragReorder(visibleColumnIds, reorderMilestones);

  const addTask = useCallback(async (milestoneId: string | null, title: string) => {
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, milestone: milestoneId }),
    });
    if (!res.ok) {
      return;
    }
    const created = (await res.json()) as Task;
    setTasks((prev) => (prev ? [...prev, created] : prev));
  }, []);

  const addMilestone = useCallback(
    async (title: string) => {
      const res = await fetch("/api/milestones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      if (!res.ok) {
        return;
      }
      const created = (await res.json()) as Milestone;
      setMilestones((prev) => (prev ? [...prev, created] : prev));
      // 方針や背景をすぐ書き足せるよう、作ったマイルストーンの詳細を開く
      navigate({ view: "milestones", panel: { type: "milestone", id: created.id } });
    },
    [navigate],
  );

  const requestAddMilestone = useCallback(() => {
    // 「すべてのタスク」から押されることもあるので、入力欄のあるビューへ連れていく
    navigate({ view: "milestones", panel: route.panel });
    setAddMilestoneRequested(true);
    setDrawerOpen(false);
    scrollBoardTo("[data-add-milestone]");
  }, [navigate, route.panel]);

  const clearAddMilestoneRequest = useCallback(() => setAddMilestoneRequested(false), []);

  const jumpToMilestone = useCallback(
    (id: string) => {
      navigate({ view: "milestones", panel: route.panel });
      setDrawerOpen(false);
      scrollBoardTo(`[data-milestone-column="${id}"]`);
    },
    [navigate, route.panel],
  );

  const openMilestoneFromDrawer = useCallback(
    (id: string) => {
      setDrawerOpen(false);
      openMilestone(id);
    },
    [openMilestone],
  );

  const deleteTask = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/tasks/${id}`, { method: "DELETE" });
      if (!res.ok) {
        return;
      }
      setTasks((prev) => prev?.filter((t) => t.id !== id) ?? prev);
      if (route.panel?.type === "task" && route.panel.id === id) {
        // 削除済みタスクのURLへ「戻る」で行けてしまわないよう履歴を置き換える
        navigate({ view: route.view, panel: null }, { replace: true });
      }
    },
    [navigate, route],
  );

  if (error) {
    return <div className="p-6 text-destructive">読み込みに失敗しました: {error}</div>;
  }
  if (!tasks || !milestones) {
    return <div className="p-6 text-muted-foreground">読み込み中...</div>;
  }

  const normalizedQuery = query.trim().toLowerCase();
  const filteredTasks =
    normalizedQuery === ""
      ? tasks
      : tasks.filter((t) => t.title.toLowerCase().includes(normalizedQuery));
  const unassignedTasks = filteredTasks.filter((t) => t.milestone === null);
  const milestoneById = new Map(milestones.map((m) => [m.id, m]));
  // 空のアーカイブはドロワーに出さない（マイルストーンの選択肢としては常に出す）
  const hiddenMilestones = milestones.filter(
    (m) =>
      m.hidden &&
      (m.id !== ARCHIVE_MILESTONE_ID || tasks.some((t) => t.milestone === ARCHIVE_MILESTONE_ID)),
  );

  let target: SidePeekTarget | null = null;
  if (route.panel?.type === "task") {
    const task = tasks.find((t) => t.id === route.panel?.id);
    target = task ? { type: "task", task } : null;
  } else if (route.panel?.type === "milestone") {
    const milestone = milestones.find((m) => m.id === route.panel?.id);
    target = milestone
      ? {
          type: "milestone",
          milestone,
          relatedTasks: tasks.filter((t) => t.milestone === milestone.id),
        }
      : null;
  }

  const looks = buildMilestoneLooks(milestones);
  const panelLook =
    target === null
      ? null
      : lookOf(looks, target.type === "task" ? target.task.milestone : target.milestone.id);

  const tabClass = (active: boolean) =>
    active
      ? "min-h-[42px] border-b-[3px] border-foreground px-2 text-sm font-bold"
      : "min-h-[42px] border-b-[3px] border-transparent px-2 text-sm text-muted-foreground hover:text-foreground";

  // 画面の高さに収めて、一覧と詳細をそれぞれ独立してスクロールさせる
  return (
    <div className="flex h-screen overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col">
        {/* 一覧をスクロールしても使えるよう、検索と切り替えはスクロール領域の外に置く */}
        <header className="flex-none border-b border-border bg-card">
          <div className="flex flex-wrap items-center gap-2.5 px-4 pt-3.5 pb-1">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="マイルストーン一覧を開く"
              title="マイルストーン一覧"
              className="flex h-10 w-10 flex-none items-center justify-center rounded-md border border-input bg-card hover:bg-muted"
            >
              <MenuIcon size={18} />
            </button>
            <div className="mr-auto flex min-w-0 flex-col gap-0.5">
              <span className="text-lg leading-tight font-bold">rrmap</span>
              {projectName !== "" && (
                <span className="truncate text-xs text-muted-foreground">{projectName}</span>
              )}
            </div>
            <CommitButton />
            <label className="flex min-h-10 min-w-[140px] flex-[0_1_210px] items-center gap-2 rounded-md border border-input bg-card px-3 text-muted-foreground focus-within:border-ring">
              <SearchIcon size={15} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="検索"
                aria-label="タスクを検索"
                className="min-w-0 flex-1 border-none bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground focus-visible:outline-none"
              />
            </label>
          </div>
          <nav aria-label="ビュー切り替え" className="flex gap-1 px-2.5">
            <button
              type="button"
              aria-pressed={route.view === "milestones"}
              onClick={() => changeView("milestones")}
              className={tabClass(route.view === "milestones")}
            >
              ロードマップ
            </button>
            <button
              type="button"
              aria-pressed={route.view === "all"}
              onClick={() => changeView("all")}
              className={tabClass(route.view === "all")}
            >
              すべてのタスク
            </button>
          </nav>
        </header>

        {route.view === "all" ? (
          <main className="min-h-0 flex-1 overflow-y-auto px-4 pt-4.5 pb-16">
            <AllTasksList
              tasks={filteredTasks}
              milestones={milestones}
              looks={looks}
              onOpenTask={openTask}
            />
          </main>
        ) : (
          // マイルストーンを列にして横へ並べる。優先する列を左端に置く想定
          <main className="min-h-0 flex-1 overflow-auto px-4 pt-4.5 pb-16">
            <div className="flex w-max items-start gap-3.5 pr-4">
              {visibleColumnIds.map((columnId) => {
                if (columnId === UNASSIGNED_ORDER_ID) {
                  return (
                    <MilestoneSection
                      key={columnId}
                      milestone={null}
                      look={UNASSIGNED_LOOK}
                      tasks={unassignedTasks}
                      onOpenTask={openTask}
                      onOpenMilestone={() => {}}
                      onAddTask={(title) => addTask(null, title)}
                      onHideTasks={archiveTasks}
                      onUnhideTask={unhideTask}
                      onReorderTasks={reorderTasks}
                      reorder={getControls(columnId)}
                    />
                  );
                }
                const milestone = milestoneById.get(columnId);
                if (!milestone) {
                  return null;
                }
                return (
                  <MilestoneSection
                    key={columnId}
                    milestone={milestone}
                    look={lookOf(looks, milestone.id)}
                    tasks={filteredTasks.filter((t) => t.milestone === milestone.id)}
                    onOpenTask={openTask}
                    onOpenMilestone={openMilestone}
                    onAddTask={(title) => addTask(milestone.id, title)}
                    onHideTasks={hideTasks}
                    onUnhideTask={unhideTask}
                    onReorderTasks={reorderTasks}
                    reorder={getControls(columnId)}
                  />
                );
              })}

              {/* 新しいマイルストーンは右端の列として加わるので、追加はいちばん右に置く */}
              <AddMilestoneRow
                onAdd={addMilestone}
                openRequested={addMilestoneRequested}
                onOpenHandled={clearAddMilestoneRequest}
              />
            </div>
          </main>
        )}
      </div>

      <MilestoneDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        columns={visibleColumnIds.flatMap((id): { id: string; milestone: Milestone | null }[] => {
          if (id === UNASSIGNED_ORDER_ID) {
            return [{ id, milestone: null }];
          }
          const milestone = milestoneById.get(id);
          return milestone ? [{ id, milestone }] : [];
        })}
        hiddenMilestones={hiddenMilestones}
        tasks={tasks}
        looks={looks}
        onJumpToMilestone={jumpToMilestone}
        onOpenMilestone={openMilestoneFromDrawer}
        onAddMilestone={requestAddMilestone}
        getReorderControls={getControls}
      />

      {target && panelLook && (
        <>
          {/* 幅が狭いときは一覧に重ねて出すので、外側を押したら閉じられるようにする */}
          <div
            aria-hidden="true"
            onClick={closePanel}
            className="fixed inset-0 z-30 bg-(--scrim) xl:hidden"
          />
          <SidePeek
            target={target}
            accentColor={panelLook.color}
            tasks={tasks}
            milestones={milestones}
            looks={looks}
            onClose={closePanel}
            onTaskChange={updateTask}
            onTaskArchive={archiveTask}
            onTaskHiddenChange={setTaskHidden}
            onTaskDelete={deleteTask}
            onMilestoneChange={updateMilestone}
            onOpenTask={openTask}
          />
        </>
      )}
    </div>
  );
}

/**
 * ビューの切り替えやドロワーを閉じる描画が済んでから、ロードマップの列を左端へ寄せる。
 * 列の高さはまちまちなので、縦方向は動かさない。
 */
function scrollBoardTo(selector: string) {
  requestAnimationFrame(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelector(selector)?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "nearest",
      inline: "start",
    });
  });
}
