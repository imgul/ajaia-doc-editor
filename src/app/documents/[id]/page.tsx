import React from "react";
import { DocumentEditorClient } from "@/components/DocumentEditorClient";
import { isStoreError } from "@/lib/api-helpers";
import { getSessionUserIdFromCookies, toPublicUser } from "@/lib/auth";
import { getDocumentStore } from "@/lib/store";
import type { DocumentDetail, PublicUser } from "@/lib/types";

export const dynamic = "force-dynamic";

interface DocumentPageProps {
  params: Promise<{ id: string }>;
}

export default async function DocumentPage({ params }: DocumentPageProps) {
  const { id } = await params;
  const store = getDocumentStore();

  const [sessionUserId, allUsers] = await Promise.all([
    getSessionUserIdFromCookies(),
    store.listPublicUsers(),
  ]);

  let currentUser: PublicUser | null = null;
  let document: DocumentDetail | null = null;
  let errorStatus: number | null = null;
  let errorMessage: string | null = null;

  if (sessionUserId) {
    const userRecord = await store.getUserById(sessionUserId);
    if (userRecord) {
      currentUser = toPublicUser(userRecord);
      try {
        document = await store.getDocumentForUser(id, currentUser.id);
      } catch (err) {
        if (isStoreError(err)) {
          errorStatus = err.status;
          errorMessage = err.message;
        } else {
          errorStatus = 500;
          errorMessage = "Failed to load document.";
        }
      }
    }
  }

  return (
    <DocumentEditorClient
      documentId={id}
      initialUser={currentUser}
      initialUsers={allUsers}
      initialDocument={document}
      initialErrorStatus={errorStatus}
      initialErrorMessage={errorMessage}
    />
  );
}
