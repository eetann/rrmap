import { describe, expect, test } from "bun:test";
import type { Milestone } from "../../milestone";
import { UNASSIGNED_ORDER_ID } from "../../milestone-order";
import { buildVisibleColumns } from "./columns";

function milestone(id: string, hidden = false): Milestone {
  return { id, title: id, status: "planned", hidden, body: "" };
}

describe("buildVisibleColumns", () => {
  test("follows the column order and leaves out hidden milestones", () => {
    const milestones = [milestone("MILESTONE-0001"), milestone("MILESTONE-0002", true)];
    expect(
      buildVisibleColumns(["MILESTONE-0002", UNASSIGNED_ORDER_ID, "MILESTONE-0001"], milestones),
    ).toEqual([UNASSIGNED_ORDER_ID, "MILESTONE-0001"]);
  });

  test("adds the unassigned column even when the order lacks it", () => {
    expect(buildVisibleColumns(["MILESTONE-0001"], [milestone("MILESTONE-0001")])).toEqual([
      "MILESTONE-0001",
      UNASSIGNED_ORDER_ID,
    ]);
  });

  test("appends milestones the order doesn't know yet", () => {
    expect(
      buildVisibleColumns(
        [UNASSIGNED_ORDER_ID, "MILESTONE-0001"],
        [milestone("MILESTONE-0001"), milestone("MILESTONE-0002")],
      ),
    ).toEqual([UNASSIGNED_ORDER_ID, "MILESTONE-0001", "MILESTONE-0002"]);
  });
});
