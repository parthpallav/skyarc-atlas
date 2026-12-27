import { describe, expect, it } from "vitest";
import {
  clearSlot, loopSeconds, playbackOf, resizeSlots, setSlotLogo, setSlotSeconds, slotAt, slotCells, slotCountFor, toSavePayload,
} from "./logo-slots";

const a = "data:image/png;base64,AAAA";
const b = "data:image/png;base64,BBBB";
const c = "data:image/png;base64,CCCC";

describe("slotCountFor", () => {
  it("uses the number the team saved", () => {
    expect(slotCountFor(12, [a], 6)).toBe(12);
  });
  it("starts from the slots the inventory has when nothing is saved", () => {
    expect(slotCountFor(null, [], 9)).toBe(9);
  });
  it("never has fewer slots than logos already saved, and keeps to 1..48", () => {
    expect(slotCountFor(2, [a, b, c], null)).toBe(3);
    expect(slotCountFor(null, [], null)).toBe(1);
    expect(slotCountFor(99, [], null)).toBe(48);
  });
});

describe("slotCells", () => {
  it("makes one cell per slot, empty ones included, with 10 seconds unless set", () => {
    expect(slotCells([a, "", c], [10, 10, 25], 4)).toEqual([
      { logo: a, seconds: 10 }, { logo: "", seconds: 10 }, { logo: c, seconds: 25 }, { logo: "", seconds: 10 },
    ]);
  });
  it("gives every slot 10 seconds for a row saved before slots existed", () => {
    expect(slotCells([a, b], [], 3).map((x) => x.seconds)).toEqual([10, 10, 10]);
  });
});

describe("editing slots", () => {
  const cells = slotCells([a, "", c], [10, 10, 10], 4);
  it("puts a logo in one slot and leaves the rest alone", () => {
    expect(setSlotLogo(cells, 1, b).map((x) => x.logo)).toEqual([a, b, c, ""]);
    expect(cells[1].logo).toBe("");
  });
  it("empties one slot but keeps its seconds", () => {
    const out = clearSlot(setSlotSeconds(cells, 0, 30), 0);
    expect(out[0]).toEqual({ logo: "", seconds: 30 });
  });
  it("keeps seconds to whole numbers from 1 to 300", () => {
    expect(setSlotSeconds(cells, 0, 0)[0].seconds).toBe(1);
    expect(setSlotSeconds(cells, 0, 999)[0].seconds).toBe(300);
    expect(setSlotSeconds(cells, 0, 7.6)[0].seconds).toBe(8);
    expect(setSlotSeconds(cells, 0, Number.NaN)[0].seconds).toBe(10);
  });
  it("adds slots at the end, and removes them only where they are empty", () => {
    expect(resizeSlots(cells, 6)).toHaveLength(6);
    expect(resizeSlots(cells, 6)[5]).toEqual({ logo: "", seconds: 10 });
    expect(resizeSlots(cells, 1)).toHaveLength(3);
    expect(resizeSlots(cells, 3)).toHaveLength(3);
  });
});

describe("toSavePayload", () => {
  it("keeps empty slots in place and drops the empty ones at the end", () => {
    const cells = slotCells([a, "", c], [10, 12, 20], 6);
    expect(toSavePayload(cells)).toEqual({ logos: [a, "", c], seconds: [10, 12, 20] });
  });
  it("has no logos when every slot is empty", () => {
    expect(toSavePayload(slotCells([], [], 4))).toEqual({ logos: [], seconds: [] });
  });
});

describe("playbackOf", () => {
  it("plays only the slots that have a logo, each for its own time", () => {
    expect(playbackOf([a, "", c], [10, 40, 25])).toEqual({ logos: [a, c], seconds: [10, 25] });
  });
  it("uses 10 seconds when none were saved", () => {
    expect(playbackOf([a, b], [])).toEqual({ logos: [a, b], seconds: [10, 10] });
  });
});

describe("slotAt", () => {
  it("steps through the slots by their own seconds, then starts again", () => {
    const seconds = [10, 20, 10];
    expect(loopSeconds(seconds)).toBe(40);
    expect(slotAt(0, seconds)).toEqual({ index: 0, msLeft: 10_000 });
    expect(slotAt(9_999, seconds).index).toBe(0);
    expect(slotAt(10_000, seconds)).toEqual({ index: 1, msLeft: 20_000 });
    expect(slotAt(29_000, seconds)).toEqual({ index: 1, msLeft: 1_000 });
    expect(slotAt(30_000, seconds).index).toBe(2);
    expect(slotAt(40_000, seconds).index).toBe(0);
    expect(slotAt(1_000_000 + 12_000, seconds).index).toBe(1);
  });
  it("stays on one logo when there is only one, or none", () => {
    expect(slotAt(123_456, [10]).index).toBe(0);
    expect(slotAt(123_456, [])).toEqual({ index: 0, msLeft: Infinity });
  });
});
