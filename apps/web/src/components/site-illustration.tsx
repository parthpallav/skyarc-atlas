import { buildSiteScene, SITE_ILLUSTRATION_LABEL } from "@skyarc/shared";
import { cn } from "@/lib/utils";

/**
 * Stand-in for a site with no photograph. Each site gets its own drawing, and
 * the label stays visible so it is never mistaken for the real place.
 */
export function SiteIllustration({
  seed,
  inventoryType,
  compact = false,
  className,
}: {
  seed: string;
  inventoryType?: string | null;
  /** Thumbnails are too small for the caption; it moves to the tooltip and alt text. */
  compact?: boolean;
  className?: string;
}) {
  const scene = buildSiteScene(seed, inventoryType);
  return (
    <div className={cn("relative h-full w-full", className)} title={SITE_ILLUSTRATION_LABEL}>
      <svg
        viewBox={`0 0 ${scene.width} ${scene.height}`}
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        role="img"
        aria-label={SITE_ILLUSTRATION_LABEL}
      >
        {scene.shapes.map((shape, index) =>
          shape.kind === "rect" ? (
            <rect
              key={index}
              x={shape.x}
              y={shape.y}
              width={shape.w}
              height={shape.h}
              fill={shape.fill}
            />
          ) : (
            <circle key={index} cx={shape.x} cy={shape.y} r={shape.r} fill={shape.fill} />
          )
        )}
      </svg>
      {compact ? null : (
        <span className="absolute bottom-2 right-2 rounded bg-slate-950/60 px-1.5 py-0.5 text-[9px] font-semibold text-white">
          Illustration
        </span>
      )}
    </div>
  );
}
