"use client";

import type { City3dTheme } from "@skyarc/shared";
import { CITY3D_PRESETS, CITY3D_THEME_FIELDS } from "@/lib/city3d-presets";
import { cn } from "@/lib/utils";

interface ThemeEditorProps {
  theme: City3dTheme;
  onChange: (next: City3dTheme) => void;
}

const SKY_OPTIONS = [
  { value: "auto", label: "Follows the clock" },
  { value: "day", label: "Day" },
  { value: "sunset", label: "Sunset" },
  { value: "night", label: "Night" },
] as const;

export function ThemeEditor({ theme, onChange }: ThemeEditorProps) {
  const set = (patch: Partial<City3dTheme>) => onChange({ ...theme, ...patch });
  return (
    <section aria-labelledby="theme-heading" className="space-y-4">
      <h2 id="theme-heading" className="text-sm font-bold text-foreground">Look of the city</h2>

      <div>
        <p className="mb-1.5 text-xs font-medium text-slate-500">Start from</p>
        <div className="grid grid-cols-2 gap-2">
          {CITY3D_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onChange(p.theme)}
              className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-2 text-left text-sm font-medium hover:bg-muted"
            >
              <span className="flex shrink-0 overflow-hidden rounded-full border border-border" aria-hidden>
                {[p.theme.buildings ?? "#cfc9bd", p.theme.roadMajor ?? "#3f4146", p.theme.grass ?? "#6f8f46", p.theme.accent].map((c, i) => (
                  <span key={i} className="h-5 w-3" style={{ background: c }} />
                ))}
              </span>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <ul className="space-y-2">
        {CITY3D_THEME_FIELDS.map(({ key, label }) => {
          const value = theme[key];
          return (
            <li key={key} className="flex items-center gap-2">
              <input
                type="color"
                aria-label={label}
                value={value ?? "#888888"}
                onChange={(e) => set({ [key]: e.target.value } as Partial<City3dTheme>)}
                className={cn("h-8 w-10 cursor-pointer rounded border border-border bg-transparent p-0.5", !value && "opacity-40")}
              />
              <span className="flex-1 text-sm">{label}</span>
              <button
                type="button"
                disabled={!value}
                onClick={() => set({ [key]: null } as Partial<City3dTheme>)}
                className="text-xs font-medium text-slate-500 underline-offset-2 hover:underline disabled:no-underline disabled:opacity-40"
              >
                {value ? "Reset" : "Natural"}
              </button>
            </li>
          );
        })}
        <li className="flex items-center gap-2">
          <input
            type="color"
            aria-label="Brand colour"
            value={theme.accent}
            onChange={(e) => set({ accent: e.target.value })}
            className="h-8 w-10 cursor-pointer rounded border border-border bg-transparent p-0.5"
          />
          <span className="flex-1 text-sm">Brand colour <span className="text-slate-500">(pins, beams, labels)</span></span>
        </li>
      </ul>

      <div>
        <label htmlFor="city3d-sky" className="mb-1 block text-xs font-medium text-slate-500">Lighting</label>
        <select
          id="city3d-sky"
          value={theme.sky}
          onChange={(e) => set({ sky: e.target.value as City3dTheme["sky"] })}
          className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm"
        >
          {SKY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>
    </section>
  );
}
