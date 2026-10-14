import {
  Blocks,
  BriefcaseBusiness,
  CalendarDays,
  ChartNoAxesCombined,
  ContactRound,
  ConciergeBell,
  FolderKanban,
  LogIn,
  LogOut,
  MessageSquareText,
  Plug,
  RadioTower,
  TriangleAlert,
  UsersRound,
  Workflow,
  type LucideIcon,
} from "lucide-react";

const icons: Record<string, LucideIcon> = {
  BriefcaseBusiness,
  CalendarDays,
  ChartNoAxesCombined,
  ContactRound,
  ConciergeBell,
  FolderKanban,
  LogIn,
  LogOut,
  MessageSquareText,
  Plug,
  RadioTower,
  TriangleAlert,
  UsersRound,
  Workflow,
};

type ModuleIconProps = {
  name: string;
  size?: number;
};

export function ModuleIcon({ name, size = 19 }: ModuleIconProps) {
  const Icon = icons[name] ?? Blocks;
  return <Icon aria-hidden="true" size={size} strokeWidth={1.8} />;
}
