import type { City3dTheme } from "@skyarc/shared";

export const CITY3D_THEME_FIELDS = [
  { key: "buildings", label: "Buildings" },
  { key: "roadMajor", label: "Main roads" },
  { key: "roadMinor", label: "Side streets" },
  { key: "footpath", label: "Footpaths" },
  { key: "ground", label: "Ground" },
  { key: "grass", label: "Parks and grass" },
  { key: "water", label: "Water" },
] as const;

export const CITY3D_PRESETS: { id: string; label: string; theme: City3dTheme }[] = [
  {
    id: "natural",
    label: "Natural",
    theme: { ground: null, grass: null, water: null, roadMajor: null, roadMinor: null, footpath: null, buildings: null, accent: "#6d28d9", sky: "auto" },
  },
  {
    id: "atlas",
    label: "Atlas violet",
    theme: { ground: "#e8e3f6", grass: "#bcd3a8", water: "#6a8fdc", roadMajor: "#2b2452", roadMinor: "#41396f", footpath: "#d3cbee", buildings: "#d8cdfb", accent: "#6d28d9", sky: "day" },
  },
  {
    id: "midnight",
    label: "Midnight",
    theme: { ground: "#1c2037", grass: "#1f3b2b", water: "#1d4876", roadMajor: "#0d0e1c", roadMinor: "#181a2e", footpath: "#3a3f63", buildings: "#a7b0e6", accent: "#f5b301", sky: "night" },
  },
  {
    id: "sunrise",
    label: "Warm sand",
    theme: { ground: "#e3cfa8", grass: "#a9b977", water: "#4f8fa3", roadMajor: "#4a3f3a", roadMinor: "#5f534c", footpath: "#d9c7a6", buildings: "#f3e2c8", accent: "#c2410c", sky: "sunset" },
  },
];
