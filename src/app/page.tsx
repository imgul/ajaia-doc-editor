import React from "react";
import { DashboardClient } from "@/components/DashboardClient";
import { getSessionUserIdFromCookies } from "@/lib/auth";
import { getDocumentStore } from "@/lib/store";
import type { DocumentSummary, PublicUser } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const store = getDocumentStore();
  const sessionUserId = await getSessionUserIdFromCookies();

  const [allUsers, candidateDocs] = await Promise.all([
    store.listPublicUsers(),
    sessionUserId
      ? store.listDocumentsForUser(sessionUserId)
      : Promise.resolve<DocumentSummary[]>([]),
  ]);

  const currentUser: PublicUser | null = sessionUserId
    ? (allUsers.find((u) => u.id === sessionUserId) ?? null)
    : null;

  const documents = currentUser ? candidateDocs : [];

  return (
    <DashboardClient
      initialUser={currentUser}
      initialUsers={allUsers}
      initialDocuments={documents}
    />
  );
}
