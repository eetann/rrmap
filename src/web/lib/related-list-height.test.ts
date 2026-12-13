import { expect, test } from "bun:test";
import { clampRelatedHeight, MIN_BODY_HEIGHT, MIN_RELATED_HEIGHT } from "./related-list-height";

test("範囲内の高さはそのまま使う", () => {
  expect(clampRelatedHeight(200, 600)).toBe(200);
});

test("小さすぎる高さは一覧の最小値に揃える", () => {
  expect(clampRelatedHeight(10, 600)).toBe(MIN_RELATED_HEIGHT);
});

test("本文の最小の高さを残すように上限をかける", () => {
  expect(clampRelatedHeight(1000, 600)).toBe(600 - MIN_BODY_HEIGHT);
});

test("領域が狭すぎるときも一覧の最小値は確保する", () => {
  expect(clampRelatedHeight(300, 100)).toBe(MIN_RELATED_HEIGHT);
});
