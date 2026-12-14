import { BarChart3, Network, Settings2, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";

import type { PillarIcon } from "@/lib/site/pillars";

const icons: Record<PillarIcon, LucideIcon> = {
  automation: Settings2,
  analytics: BarChart3,
  ai: Sparkles,
  security: ShieldCheck,
  network: Network,
};

export function PillarIconView({ name, size = 23 }: { name: PillarIcon; size?: number }) {
  const Icon = icons[name];
  return <Icon aria-hidden="true" size={size} />;
}
