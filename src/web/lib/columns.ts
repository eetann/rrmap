import { isArchiveMilestoneId, type Milestone } from "../../milestone";
import { UNASSIGNED_ORDER_ID } from "../../milestone-order";

/**
 * ロードマップに出す列（表示中のマイルストーンと未分類）を、サーバーから受け取った並びの順で返す。
 * 作った直後でまだ並びを取り直していないマイルストーンは、ひとまず末尾に置く。
 */
export function buildVisibleColumns(columnOrder: string[], milestones: Milestone[]): string[] {
  const visibleIds = milestones
    .filter((m) => !m.hidden && !isArchiveMilestoneId(m.id))
    .map((m) => m.id);
  const visible = new Set(visibleIds);
  const listed = columnOrder.filter((id) => id === UNASSIGNED_ORDER_ID || visible.has(id));
  if (!listed.includes(UNASSIGNED_ORDER_ID)) {
    listed.push(UNASSIGNED_ORDER_ID);
  }
  const missing = visibleIds.filter((id) => !columnOrder.includes(id));
  return [...listed, ...missing];
}
