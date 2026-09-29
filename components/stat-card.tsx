import type { LucideIcon } from "lucide-react";

type StatCardProps = {
  icon: LucideIcon;
  label: string;
  value: string | number;
  detail?: string;
};

export function StatCard({ icon: Icon, label, value, detail }: StatCardProps) {
  return (
    <article className="metric-card stat-card">
      <div className="metric-icon"><Icon aria-hidden="true" size={21} /></div>
      <span>{label}</span>
      <strong>{typeof value === "number" ? value.toLocaleString("es") : value}</strong>
      {detail ? <small>{detail}</small> : null}
    </article>
  );
}