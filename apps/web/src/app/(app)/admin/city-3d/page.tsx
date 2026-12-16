"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { DEFAULT_CITY3D_CONFIG, type City3dConfig } from "@skyarc/shared";
import { createWebApiClient } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { CityScene3d } from "@/components/city-3d-scene";
import { ThemeEditor } from "@/components/city3d-studio/theme-editor";
import { PlacesEditor } from "@/components/city3d-studio/places-editor";
import { CITY3D_CONFIG_KEY, useCity3dConfig } from "@/hooks/use-city3d-config";
import { usePermissions } from "@/hooks/use-permissions";

export default function AdminCity3dPage() {
  const queryClient = useQueryClient();
  const { isAdmin, isSuperAdmin } = usePermissions();
  const canEdit = isAdmin || isSuperAdmin;
  const { data: saved, isLoading } = useCity3dConfig();
  const [draft, setDraft] = useState<City3dConfig>(DEFAULT_CITY3D_CONFIG);
  const [loaded, setLoaded] = useState(false);
  const [activePlaceId, setActivePlaceId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (saved && !isLoading && !loaded) {
      setDraft(saved);
      setLoaded(true);
    }
  }, [saved, isLoading, loaded]);

  const dirty = useMemo(() => loaded && JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved, loaded]);

  const save = useMutation({
    mutationFn: async () => (await createWebApiClient().saveCity3dConfig({ theme: draft.theme, places: draft.places })).data,
    onSuccess: async (next) => {
      queryClient.setQueryData(CITY3D_CONFIG_KEY, next);
      setDraft(next);
      setMessage("Saved. Everyone sees this on the City 3D page.");
    },
    onError: (e) => setMessage(e instanceof Error ? e.message : "Could not save. Try again."),
  });

  if (!canEdit) {
    return (
      <div>
        <PageHeader title="Customise City 3D" description="Only admins can change how the city looks." />
        <p className="text-sm text-slate-600">Ask an admin to make changes. <Link href="/city-3d" className="font-semibold text-primary underline">Back to City 3D</Link></p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Customise City 3D"
        description="Brand the whole city and name the main places. The preview updates as you change things."
        action={
          <div className="flex items-center gap-2">
            <Link href="/city-3d" className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20">View page</Link>
            <button
              type="button"
              onClick={() => { setMessage(""); save.mutate(); }}
              disabled={!dirty || save.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-900 disabled:opacity-50"
            >
              {save.isPending ? "Saving…" : dirty ? "Save changes" : (<><Check className="h-3.5 w-3.5" aria-hidden /> Saved</>)}
            </button>
          </div>
        }
      />
      {message ? <p role="status" className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p> : null}
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <div className="order-2 space-y-6 rounded-2xl border border-border bg-card p-4 lg:order-1 lg:max-h-[calc(100dvh-14rem)] lg:overflow-y-auto">
          <ThemeEditor theme={draft.theme} onChange={(theme) => setDraft((d) => ({ ...d, theme }))} />
          <PlacesEditor
            places={draft.places}
            activeId={activePlaceId}
            onChange={(places) => setDraft((d) => ({ ...d, places }))}
            onFocus={setActivePlaceId}
          />
        </div>
        <div className="relative order-1 h-[56vh] min-h-[380px] overflow-hidden rounded-2xl lg:order-2 lg:h-[calc(100dvh-14rem)]">
          <CityScene3d
            sites={[]}
            highlightIds={[]}
            activeSiteId={null}
            onSelectSite={() => undefined}
            theme={draft.theme}
            places={draft.places}
            activePlaceId={activePlaceId}
            onSelectPlace={setActivePlaceId}
          />
        </div>
      </div>
    </div>
  );
}
