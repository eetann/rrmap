import { useCallback, useState } from "react";

const STORAGE_KEY = "rrmap:side-peek-related-height";

// 一覧の見出しとタスク1件くらいは見えるようにする
export const MIN_RELATED_HEIGHT = 80;
// 本文が潰れて編集できなくならないよう、最低限の高さを残す
export const MIN_BODY_HEIGHT = 120;

/**
 * ドラッグで求めた高さを、一覧と本文のどちらも最低限見える範囲に収める。
 * available は本文と一覧で分け合える高さ。
 */
export function clampRelatedHeight(height: number, available: number): number {
  const max = Math.max(MIN_RELATED_HEIGHT, available - MIN_BODY_HEIGHT);
  return Math.round(Math.min(Math.max(height, MIN_RELATED_HEIGHT), max));
}

function readSavedHeight(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return null;
    }
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function saveHeight(height: number | null) {
  try {
    if (height === null) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, String(height));
    }
  } catch {
    // プライベートモードなどで保存できなくても、高さの調整自体は動くので無視する
  }
}

/**
 * 詳細画面の関連タスク一覧の高さ。null は未調整で、CSSの既定の高さに任せる。
 * タスクを開き直したりリロードしたりしても、調整した高さを維持する。
 */
export function useRelatedListHeight() {
  const [height, setHeightState] = useState<number | null>(readSavedHeight);

  // ドラッグ中はpointermoveのたびに呼ばれるので、保存はドラッグを終えたときだけにする
  const setHeight = useCallback((value: number | null, persist = true) => {
    setHeightState(value);
    if (persist) {
      saveHeight(value);
    }
  }, []);

  return { height, setHeight };
}
