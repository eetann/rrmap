import { isArchiveMilestoneId, type Milestone } from "./milestone";

/**
 * order.jsonに載っている順を先頭に、載っていないものをid順で後ろに並べる。
 * 新しく作ったマイルストーンは並び順の指定がないので末尾に来る。
 * 組み込みのアーカイブは並び替えの対象外で、常に末尾に置く。
 */
export function sortMilestonesByOrder(milestones: Milestone[], order: string[]): Milestone[] {
  const rank = new Map(order.map((id, index) => [id, index]));
  const ordered: Milestone[] = [];
  const rest: Milestone[] = [];
  const archives: Milestone[] = [];

  for (const milestone of milestones) {
    if (isArchiveMilestoneId(milestone.id)) {
      archives.push(milestone);
    } else if (rank.has(milestone.id)) {
      ordered.push(milestone);
    } else {
      rest.push(milestone);
    }
  }

  ordered.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  rest.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return [...ordered, ...rest, ...archives];
}

/**
 * order.jsonの中で「未分類」の列の位置を表す印。マイルストーンのid（MILESTONE-NNNN）とは形が違うので衝突しない。
 * Web UIでは未分類もマイルストーンの列と並べて表示するので、その位置も同じファイルに持たせる。
 */
export const UNASSIGNED_ORDER_ID = "UNASSIGNED";

/**
 * マイルストーン（アーカイブを除く）と未分類の列の並びを返す。sortedはsortMilestonesByOrder済みのもの。
 * 印がorder.jsonにない（まだ一度も動かしていない）ときは、未分類を末尾に置く。
 * 並び順に載っていないマイルストーンは印より後ろに来るので、新しく作ったものは未分類の右に並ぶ。
 */
export function buildColumnOrder(sorted: Milestone[], order: string[]): string[] {
  const ids = sorted.filter((m) => !isArchiveMilestoneId(m.id)).map((m) => m.id);
  const markerRank = order.indexOf(UNASSIGNED_ORDER_ID);
  if (markerRank < 0) {
    return [...ids, UNASSIGNED_ORDER_ID];
  }
  const rank = new Map(order.map((id, index) => [id, index]));
  // 並び順に載っているものはsortedの先頭にrank順で並んでいるので、印より前のものは先頭から連続している
  const before = ids.filter((id) => (rank.get(id) ?? Number.POSITIVE_INFINITY) < markerRank).length;
  return [...ids.slice(0, before), UNASSIGNED_ORDER_ID, ...ids.slice(before)];
}
