import type { DocumentAccessRole, SharePermission } from "./types";

export interface ShareGrant {
  sharedWithUserId: string;
  permission: SharePermission;
}

export function resolveDocumentAccess(
  userId: string,
  ownerId: string,
  shares: ShareGrant[]
): DocumentAccessRole {
  if (!userId) return "none";
  if (userId === ownerId) return "owner";

  const grant = shares.find((s) => s.sharedWithUserId === userId);
  if (!grant) return "none";
  return grant.permission;
}

export function canReadDocument(role: DocumentAccessRole): boolean {
  return role === "owner" || role === "edit" || role === "view";
}

export function canEditDocument(role: DocumentAccessRole): boolean {
  return role === "owner" || role === "edit";
}

export function canManageSharing(role: DocumentAccessRole): boolean {
  return role === "owner";
}

export function canDeleteDocument(role: DocumentAccessRole): boolean {
  return role === "owner";
}
