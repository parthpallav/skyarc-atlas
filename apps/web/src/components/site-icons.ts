import {
  Brain,
  Eye,
  Gauge,
  MapPin,
  Megaphone,
  Monitor,
  RectangleHorizontal,
  Smartphone,
  Users,
  type LucideIcon,
} from "lucide-react";
import { inventoryTypeBucket } from "@skyarc/shared";

const FORMAT_ICONS: Record<string, LucideIcon> = {
  hoarding: RectangleHorizontal,
  digital: Monitor,
  kiosk: Smartphone,
};

export const FORMAT_WORDS: Record<string, string> = {
  hoarding: "Hoardings",
  digital: "Digital screens",
  kiosk: "Kiosks",
  other: "Other sites",
};

export function formatIcon(bucket: string): LucideIcon {
  return FORMAT_ICONS[bucket] ?? MapPin;
}

export function formatIconForType(inventoryType?: string | null): LucideIcon {
  return formatIcon(inventoryTypeBucket(inventoryType));
}

export function metricIcon(label: string): LucideIcon {
  const name = label.toLowerCase();
  if (name.includes("visib")) return Eye;
  if (name.includes("aware")) return Megaphone;
  if (name.includes("recall")) return Brain;
  if (name.includes("audience") || name.includes("reach")) return Users;
  return Gauge;
}
