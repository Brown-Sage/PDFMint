import { expect, it } from "vitest";
import { createPagePlan, moveItems, rotatePages } from "./page-plan";

it("moves selected pages between sources without changing the relative order of the selection", () => {
  const plan = createPagePlan([{ id: "report", pageCount: 2 }, { id: "appendix", pageCount: 2 }]);
  const selected = new Set(["report:0", "appendix:0"]);
  expect(moveItems(plan, selected, 2).map(({ id }) => id))
    .toEqual(["report:1", "appendix:1", "report:0", "appendix:0"]);
  expect(plan.map(({ id }) => id)).toEqual(["report:0", "report:1", "appendix:0", "appendix:1"]);
});

it("rotates only selected pages and keeps older plans intact for undo", () => {
  const plan = createPagePlan([{ id: "report", pageCount: 2 }]);
  const selected = new Set(["report:1"]);
  const changed = rotatePages(plan, selected);
  expect(changed.map(({ rotation }) => rotation)).toEqual([0, 90]);
  expect(plan.map(({ rotation }) => rotation)).toEqual([0, 0]);
  expect(rotatePages([{ ...plan[1], rotation: 270 }], selected)[0].rotation).toBe(0);
});
