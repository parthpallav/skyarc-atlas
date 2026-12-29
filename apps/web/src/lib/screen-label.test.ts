import { describe, expect, it } from "vitest";
import { buildLabelNode, labelZIndex, placeTagSpec, screenPosition, sightLabelSpec } from "./screen-label";

interface FakeNode {
  tag: string;
  className: string;
  children: unknown[];
  attrs: Record<string, string>;
  vars: Record<string, string>;
  style: { setProperty: (k: string, v: string) => void };
  appendChild: (c: unknown) => unknown;
  setAttribute: (k: string, v: string) => void;
}

function fakeDoc() {
  const doc = {
    createElement: (tag: string): FakeNode => {
      const node: FakeNode = {
        tag,
        className: "",
        children: [],
        attrs: {},
        vars: {},
        style: { setProperty: (k, v) => void (node.vars[k] = v) },
        appendChild: (c) => (node.children.push(c), c),
        setAttribute: (k, v) => void (node.attrs[k] = v),
      };
      return node;
    },
    createTextNode: (text: string) => ({ text }),
  };
  return doc as unknown as Pick<Document, "createElement" | "createTextNode">;
}

describe("labelZIndex", () => {
  it("puts the nearest label on top and the farthest at the bottom of the range", () => {
    expect(labelZIndex(3, 3, 16000, [20, 10])).toBe(20);
    expect(labelZIndex(16000, 3, 16000, [20, 10])).toBe(10);
  });
  it("is in between for a mid distance", () => {
    const z = labelZIndex(8000, 3, 16000, [20, 10]);
    expect(z).toBeGreaterThan(10);
    expect(z).toBeLessThan(20);
  });
});

describe("screenPosition", () => {
  it("maps the screen centre, top-right and bottom-left", () => {
    expect(screenPosition(0, 0, 800, 600)).toEqual([400, 300]);
    expect(screenPosition(1, 1, 800, 600)).toEqual([800, 0]);
    expect(screenPosition(-1, -1, 800, 600)).toEqual([0, 600]);
  });
});

describe("sightLabelSpec", () => {
  it("shows the number, a space and the name", () => {
    expect(sightLabelSpec({ number: 3, label: "Race Course" })).toEqual({
      className: "sight-label",
      children: [{ tag: "b", text: "3" }, " ", "Race Course"],
    });
  });
  it("leaves the number out when there is none", () => {
    expect(sightLabelSpec({ number: null, label: "Pin" }).children).toEqual([" ", "Pin"]);
  });
  it("marks the active label", () => {
    expect(sightLabelSpec({ label: "A", active: true }).className).toBe("sight-label active");
  });
  it("lets an explicit class win over active", () => {
    expect(sightLabelSpec({ label: "A", active: true, labelClass: "search" }).className).toBe("sight-label search");
  });
});

describe("placeTagSpec", () => {
  const base = { id: "p1", name: "Aji Dam", highlight: false };
  it("is a plain name tag when not highlighted", () => {
    const spec = placeTagSpec({ place: base, accent: "#6d28d9", active: false });
    expect(spec.className).toBe("place-tag");
    expect(spec.vars).toEqual({ "--accent": "#6d28d9" });
    expect(spec.children).toEqual([{ tag: "span", className: "place-name", children: ["Aji Dam", null] }]);
  });
  it("adds a badge with the first letter when highlighted without a logo", () => {
    const spec = placeTagSpec({ place: { ...base, highlight: true }, accent: "#111", active: true });
    expect(spec.className).toBe("place-tag hi active");
    expect(spec.children?.[0]).toEqual({ tag: "span", className: "place-badge", children: [{ tag: "b", text: "A" }] });
  });
  it("uses the logo image in the badge when there is one", () => {
    const spec = placeTagSpec({ place: { ...base, highlight: true, logo: "https://x/y.png" }, accent: "#111", active: false });
    expect(spec.children?.[0]).toEqual({
      tag: "span",
      className: "place-badge",
      children: [{ tag: "img", src: "https://x/y.png", alt: "", draggable: false }],
    });
  });
  it("shows the local-language name under the name", () => {
    const spec = placeTagSpec({ place: { ...base, nameLocal: "આજી ડેમ" }, accent: "#111", active: false });
    expect(spec.children).toEqual([
      { tag: "span", className: "place-name", children: ["Aji Dam", { tag: "small", text: "આજી ડેમ" }] },
    ]);
  });
});

describe("buildLabelNode", () => {
  it("builds nested elements and text nodes without using HTML strings", () => {
    const doc = fakeDoc();
    const node = buildLabelNode(sightLabelSpec({ number: 2, label: "<b>x</b>", active: true }), doc) as unknown as FakeNode;
    expect(node.tag).toBe("div");
    expect(node.className).toBe("sight-label active");
    const [num, space, name] = node.children as [FakeNode, { text: string }, { text: string }];
    expect(num.tag).toBe("b");
    expect(num.children).toEqual([{ text: "2" }]);
    expect(space).toEqual({ text: " " });
    // Markup in a name stays plain text.
    expect(name).toEqual({ text: "<b>x</b>" });
  });
  it("sets image attributes and css variables", () => {
    const doc = fakeDoc();
    const node = buildLabelNode(
      placeTagSpec({ place: { id: "1", name: "N", highlight: true, logo: "https://x/l.png" }, accent: "#abc", active: false }),
      doc,
    ) as unknown as FakeNode;
    expect(node.vars["--accent"]).toBe("#abc");
    const badge = node.children[0] as FakeNode;
    const img = badge.children[0] as FakeNode;
    expect(img.tag).toBe("img");
    expect(img.attrs).toEqual({ src: "https://x/l.png", alt: "", draggable: "false" });
  });
  it("skips empty children", () => {
    const node = buildLabelNode({ children: [null, false, undefined, "ok"] }, fakeDoc()) as unknown as FakeNode;
    expect(node.children).toEqual([{ text: "ok" }]);
  });
});
