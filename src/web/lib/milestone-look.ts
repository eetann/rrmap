import { isArchiveMilestoneId, type Milestone } from "../../milestone";

/** マイルストーンの列・番号プレート・詳細シートの上端に使う見た目 */
export interface MilestoneLook {
  /** 一覧で左から何番目か。非表示やアーカイブには番号を振らない */
  no: string;
  color: string;
  plateBg: string;
  plateFg: string;
  /** 未分類の列だけ、区切り線を点線にしてマイルストーンと区別する */
  dashed: boolean;
}

// 白文字を載せても読めるよう、どれも明度を抑えてある
const MILESTONE_COLORS = ["#1e6fd9", "#c2570c", "#7a4fc0", "#0f7f6e", "#b4306e", "#5f6f12"];

export const UNASSIGNED_LOOK: MilestoneLook = {
  no: "－",
  color: "#aeb4bc",
  plateBg: "#e3e6ea",
  plateFg: "#4a515b",
  dashed: true,
};

const HIDDEN_LOOK: MilestoneLook = { ...UNASSIGNED_LOOK, no: "", color: "#8e949c", dashed: false };

/**
 * 表示中のマイルストーンには、並び順どおりに番号と色を振る。
 * 色は並びで決まるので、並べ替えると色も入れ替わる（番号と色が常に対応する）。
 */
export function buildMilestoneLooks(milestones: Milestone[]): Map<string, MilestoneLook> {
  const looks = new Map<string, MilestoneLook>();
  let index = 0;
  for (const milestone of milestones) {
    if (milestone.hidden || isArchiveMilestoneId(milestone.id)) {
      looks.set(milestone.id, HIDDEN_LOOK);
      continue;
    }
    const color = MILESTONE_COLORS[index % MILESTONE_COLORS.length] ?? UNASSIGNED_LOOK.color;
    index += 1;
    looks.set(milestone.id, {
      no: String(index).padStart(2, "0"),
      color,
      plateBg: color,
      plateFg: "#ffffff",
      dashed: false,
    });
  }
  return looks;
}

export function lookOf(looks: Map<string, MilestoneLook>, id: string | null): MilestoneLook {
  if (id === null) {
    return UNASSIGNED_LOOK;
  }
  return looks.get(id) ?? HIDDEN_LOOK;
}
