import React from "react";
import { DocumentEditorClient } from "@/components/DocumentEditorClient";
import { isStoreError } from "@/lib/api-helpers";
import { getSessionUserIdFromCookies } from "@/lib/auth";
import { getDocumentStore } from "@/lib/store";
import type { DocumentDetail, PublicUser } from "@/lib/types";

export const dynamic = "force-dynamic";

interface DocumentPageProps {
  params: Promise<{ id: string }>;
}

export default async function DocumentPage({ params }: DocumentPageProps) {
  const [{ id }, sessionUserId] = await Promise.all([
    params,
    getSessionUserIdFromCookies(),
  ]);

  const store = getDocumentStore();

  let document: DocumentDetail | null = null;
  let errorStatus: number | null = null;
  let errorMessage: string | null = null;

  const [allUsers] = await Promise.all([
    store.listPublicUsers(),
    sessionUserId
      ? store
          .getDocumentForUser(id, sessionUserId)
          .then((loaded) => {
            document = loaded;
          })
          .catch((err: unknown) => {
            if (isStoreError(err)) {
              errorStatus = err.status;
              errorMessage = err.message;
            } else {
              errorStatus = 500;
              errorMessage = "Failed to load document.";
            }
          })
      : Promise.resolve(),
  ]);

  const currentUser: PublicUser | null = sessionUserId
    ? (allUsers.find((u) => u.id === sessionUserId) ?? null)
    : null;

  if (!currentUser) {
    document = null;
    errorStatus = null;
    errorMessage = null;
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
