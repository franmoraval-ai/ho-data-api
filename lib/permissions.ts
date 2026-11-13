export const applicationRoles = [
  "owner",
  "admin",
  "manager",
  "agent",
  "viewer",
] as const;

export type ApplicationRole = (typeof applicationRoles)[number];

export function canManageClientPortfolio(role: ApplicationRole, isInternal: boolean) {
  return isInternal && ["owner", "admin", "manager"].includes(role);
}

export function canManageUsers(role: ApplicationRole) {
  return role === "owner" || role === "admin";
}

export function canEditLeads(role: ApplicationRole) {
  return ["owner", "admin", "manager", "agent"].includes(role);
}

export function canManageHr(role: ApplicationRole) {
  return ["owner", "admin", "manager"].includes(role);
}

export function canManageRecruitment(role: ApplicationRole) {
  return ["owner", "admin", "manager"].includes(role);
}

export function canManageCases(role: ApplicationRole) {
  return ["owner", "admin", "manager", "agent"].includes(role);
}

export function canSubmitSafetyInspections(role: ApplicationRole) {
  return ["owner", "admin", "manager", "agent", "viewer"].includes(role);
}

export function canManageServiceCatalog(role: ApplicationRole) {
  return ["owner", "admin", "manager"].includes(role);
}

export function canManageBookings(role: ApplicationRole) {
  return ["owner", "admin", "manager"].includes(role);
}
