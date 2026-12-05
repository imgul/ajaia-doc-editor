import React from "react";
import { DashboardClient } from "@/components/DashboardClient";
import { getSessionUserIdFromCookies, toPublicUser } from "@/lib/auth";
import { getDocumentStore } from "@/lib/store";
import type { DocumentSummary, PublicUser } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const store = getDocumentStore();
  const [sessionUserId, allUsers] = await Promise.all([
    getSessionUserIdFromCookies(),
    store.listPublicUsers(),
  ]);

  let currentUser: PublicUser | null = null;
  let documents: DocumentSummary[] = [];

  if (sessionUserId) {
    const userRecord = await store.getUserById(sessionUserId);
    if (userRecord) {
      currentUser = toPublicUser(userRecord);
      documents = await store.listDocumentsForUser(currentUser.id);
    }
  }

  return (
    <DashboardClient
      initialUser={currentUser}
      initialUsers={allUsers}
      initialDocuments={documents}
    />
  );
}
