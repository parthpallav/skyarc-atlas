/**
 * Plain-DOM labels for the City 3D scene.
 *
 * drei's <Html> makes a second React root for every label and tears it down inside
 * another React commit. That logs "Attempted to synchronously unmount a root while
 * React was already rendering" and, in Safari, throws NotFoundError when a label has
 * already left its container. These labels are built with the DOM API instead, so
 * there is no second root and removing one can never throw.
 */

export type LabelChild = string | LabelSpec | null | false | undefined;

export interface LabelSpec {
  tag?: string;
  className?: string;
  text?: string;
  src?: string;
  alt?: string;
  draggable?: boolean;
  /** CSS custom properties, such as the accent colour. */
  vars?: Record<string, string>;
  children?: LabelChild[];
}

export interface PlaceLike {
  id: string;
  name: string;
  nameLocal?: string | null;
  logo?: string | null;
  highlight?: boolean;
}

type LabelDoc = Pick<Document, "createElement" | "createTextNode">;

/** Higher z-index for labels near the camera, lower for far ones, inside `range`. */
export function labelZIndex(distance: number, near: number, far: number, range: readonly [number, number]): number {
  const a = (range[1] - range[0]) / (far - near);
  const b = range[1] - a * far;
  return Math.round(a * distance + b);
}

/** Converts normalised device coordinates (-1..1) to pixels from the top-left. */
export function screenPosition(ndcX: number, ndcY: number, width: number, height: number): [number, number] {
  const halfW = width / 2;
  const halfH = height / 2;
  return [ndcX * halfW + halfW, -(ndcY * halfH) + halfH];
}

export function sightLabelSpec(input: {
  number?: number | null;
  label: string;
  active?: boolean;
  labelClass?: string;
}): LabelSpec {
  const { number, label, active = false, labelClass = "" } = input;
  const modifier = labelClass ? ` ${labelClass}` : active ? " active" : "";
  return {
    className: `sight-label${modifier}`,
    children: [number != null ? { tag: "b", text: String(number) } : null, " ", label].filter((c) => c !== null),
  };
}

export function placeTagSpec(input: { place: PlaceLike; accent: string; active: boolean }): LabelSpec {
  const { place, accent, active } = input;
  const on = Boolean(place.highlight);
  const badgeContent: LabelSpec = place.logo
    ? { tag: "img", src: place.logo, alt: "", draggable: false }
    : { tag: "b", text: place.name.slice(0, 1) };
  return {
    className: `place-tag${on ? " hi" : ""}${active ? " active" : ""}`,
    vars: { "--accent": accent },
    children: [
      on ? { tag: "span", className: "place-badge", children: [badgeContent] } : null,
      {
        tag: "span",
        className: "place-name",
        children: [place.name, place.nameLocal ? { tag: "small", text: place.nameLocal } : null],
      },
    ].filter((c) => c !== null),
  };
}

/** Builds the element tree for a label. Text is always added as text, never as HTML. */
export function buildLabelNode(spec: LabelSpec, doc: LabelDoc): HTMLElement {
  const el = doc.createElement(spec.tag ?? "div");
  if (spec.className) el.className = spec.className;
  if (spec.src !== undefined) el.setAttribute("src", spec.src);
  if (spec.alt !== undefined) el.setAttribute("alt", spec.alt);
  if (spec.draggable !== undefined) el.setAttribute("draggable", String(spec.draggable));
  if (spec.vars) {
    for (const [name, value] of Object.entries(spec.vars)) el.style.setProperty(name, value);
  }
  if (spec.text !== undefined) el.appendChild(doc.createTextNode(spec.text));
  for (const child of spec.children ?? []) {
    if (!child) continue;
    el.appendChild(typeof child === "string" ? doc.createTextNode(child) : buildLabelNode(child, doc));
  }
  return el;
}
