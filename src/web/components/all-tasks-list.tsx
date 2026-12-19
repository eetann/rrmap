import { Fragment } from "react";
import { lookOf, type MilestoneLook } from "@/lib/milestone-look";
import { buildTaskTree } from "@/lib/task-tree";
import type { Milestone } from "../../milestone";
import { taskIdNumber, type Task } from "../../task";
import { TaskRow } from "./task-row";

export function AllTasksList({
  tasks,
  milestones,
  looks,
  onOpenTask,
}: {
  tasks: Task[];
  milestones: Milestone[];
  looks: Map<string, MilestoneLook>;
  onOpenTask: (id: string) => void;
}) {
  const milestoneTitleById = new Map(milestones.map((m) => [m.id, m.title]));
  const sortedTasks = [...tasks].sort((a, b) => taskIdNumber(b.id) - taskIdNumber(a.id));
  const nodes = buildTaskTree(sortedTasks);
  const milestoneOf = (task: Task) => ({
    look: lookOf(looks, task.milestone),
    title:
      task.milestone === null ? "未分類" : (milestoneTitleById.get(task.milestone) ?? "未分類"),
  });

  if (sortedTasks.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        タスクがありません。ロードマップの列から追加できます。
      </p>
    );
  }

  return (
    <section
      aria-label="すべてのタスク"
      className="max-w-[880px] rounded-lg border border-border bg-card"
    >
      {nodes.map((node) => (
        <Fragment key={node.task.id}>
          <TaskRow
            task={node.task}
            onClick={() => onOpenTask(node.task.id)}
            milestone={milestoneOf(node.task)}
          />
          {node.children.map((child) => (
            <TaskRow
              key={child.id}
              task={child}
              onClick={() => onOpenTask(child.id)}
              milestone={milestoneOf(child)}
              childColor={lookOf(looks, child.milestone).color}
            />
          ))}
        </Fragment>
      ))}
    </section>
  );
}
