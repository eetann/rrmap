import type { MilestoneStatus } from "../../milestone";
import type { TaskStatus } from "../../task";

// ステータスは色ではなく形で見分ける（StatusIcon）。ここではラベルだけを持つ
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  draft: "下書き",
  refined: "精査済み",
  in_progress: "進行中",
  done: "完了",
  cancelled: "中止",
};

/** 詳細シートのステッパーに並べる順。中止は流れから外れるので別のボタンにする */
export const TASK_STATUS_STEPS: TaskStatus[] = ["draft", "refined", "in_progress", "done"];

export const MILESTONE_STATUS_STEPS: MilestoneStatus[] = ["planned", "active", "completed"];
