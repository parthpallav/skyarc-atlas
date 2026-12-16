"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { City3dPlace, City3dTheme } from "@skyarc/shared";
import "@/features/city3d/city3d.css";

export interface CityScene3dSite {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

interface CityScene3dProps {
  sites: CityScene3dSite[];
  /** Site ids of the plan being looked at, in plan order. They show amber and numbered. */
  highlightIds: string[];
  activeSiteId: string | null;
  onSelectSite: (id: string) => void;
  theme?: City3dTheme;
  places?: City3dPlace[];
  activePlaceId?: string | null;
  onSelectPlace?: (id: string) => void;
  /** Hide Akshay's own panels (title card, Best of Rajkot, search). Credit stays in the page footer. */
  hideOverlay?: boolean;
}

// The 3D engine needs the browser (WebGL, workers), so it is never rendered on the server.
const CityApp = dynamic(() => import("@/features/city3d/CityApp") as unknown as Promise<{ default: ComponentType<CityScene3dProps> }>, {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 grid place-items-center bg-[#cfd8de] text-sm font-medium text-slate-600" role="status">
      Opening the 3D city…
    </div>
  ),
});

export function CityScene3d(props: CityScene3dProps) {
  return <CityApp hideOverlay {...props} />;
}
