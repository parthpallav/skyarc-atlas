"use client";

import type { LiveScreen } from "@/lib/board-player";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Component, useEffect, useState } from "react";
import type { ComponentType, ReactNode } from "react";
import type { City3dPlace, City3dTheme } from "@skyarc/shared";
import { hasWebGl } from "@/lib/city3d-ui";
import "@/features/city3d/city3d.css";

export interface CityScene3dSite {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  /** Compass bearing the real board faces. */
  orientationDeg?: number | null;
  /** Real face size. Sets a horizontal, square or vertical board. */
  widthFt?: number | null;
  /** Screens at the site. Two or more get the two-screen pole. */
  faces?: number;
  heightFt?: number | null;
  /** Slots the site's digital inventory has, to start the logo slot count from. */
  slotCapacity?: number | null;
  /** Brand logo for the hoarding. Null shows the Skyarc logo. */
  /** Brand logos on this site's board. More than one take turns. */
  logos?: string[];
  /** What each screen shows now, in label order. */
  screens?: LiveScreen[];
  /** Manual marker design chosen by an admin. Missing means automatic. */
  iconKind?: "wide" | "tall" | "double" | "butterfly" | "vshape";
  /** An admin highlighted this site. It stays lit when a plan is picked. */
  featured?: boolean;
  logoFit?: "fit" | "fill" | "stretch";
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
  loading: () => <Loading />,
});

function Loading() {
  return (
    <div className="absolute inset-0 grid place-items-center bg-[#cfd8de] text-sm font-medium text-slate-600" role="status">
      Opening the 3D city…
    </div>
  );
}

function Unavailable() {
  return (
    <div className="absolute inset-0 grid place-items-center bg-[#cfd8de] p-6 text-center" role="alert">
      <div className="max-w-sm">
        <p className="text-base font-bold text-slate-800">The 3D city can't open on this device</p>
        <p className="mt-1 text-sm text-slate-600">
          Your browser has 3D graphics switched off or does not support them. The simple map shows the same sites.
        </p>
        <Link href="/city-3d/classic" className="mt-4 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700">
          Open the simple map
        </Link>
      </div>
    </div>
  );
}

/** Catches a crash inside the 3D engine so the rest of the page keeps working. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("City 3D failed to draw", error);
  }
  render() {
    return this.state.failed ? <Unavailable /> : this.props.children;
  }
}

export function CityScene3d(props: CityScene3dProps) {
  // null until the browser has been asked, so the server and first paint agree.
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => setWebgl(hasWebGl()), []);

  if (webgl === null) return <Loading />;
  if (!webgl) return <Unavailable />;
  return (
    <SceneBoundary>
      <CityApp hideOverlay {...props} />
    </SceneBoundary>
  );
}
