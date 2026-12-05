import React from "react";
import { DocumentEditorClient } from "@/components/DocumentEditorClient";
import { isStoreError } from "@/lib/api-helpers";
import { getSessionUserIdFromCookies } from "@/lib/auth";
import { getDocumentStore } from "@/lib/store";
import type {
  DocumentCollaboratorPresence,
  DocumentCommentView,
  DocumentDetail,
  DocumentVersionDetail,
  PublicUser,
} from "@/lib/types";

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
  let initialComments: DocumentCommentView[] = [];
  let initialVersions: DocumentVersionDetail[] = [];
  let initialCollaborators: DocumentCollaboratorPresence[] = [];
  let errorStatus: number | null = null;
  let errorMessage: string | null = null;

  const [allUsers] = await Promise.all([
    store.listPublicUsers(),
    sessionUserId
      ? store
          .getDocumentForUser(id, sessionUserId)
          .then(async (loaded) => {
            document = loaded;
            const [comments, versions, collaborators] = await Promise.all([
              store.listComments(id, sessionUserId).catch(() => []),
              store.listVersions(id, sessionUserId).catch(() => []),
              store.listPresence(id, sessionUserId).catch(() => []),
            ]);
            initialComments = comments;
            initialVersions = versions;
            initialCollaborators = collaborators;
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
    initialComments = [];
    initialVersions = [];
    initialCollaborators = [];
    errorStatus = null;
    errorMessage = null;
  }

  return (
    <DocumentEditorClient
      documentId={id}
      initialUser={currentUser}
      initialUsers={allUsers}
      initialDocument={document}
      initialComments={initialComments}
      initialVersions={initialVersions}
      initialCollaborators={initialCollaborators}
      initialErrorStatus={errorStatus}
      initialErrorMessage={errorMessage}
    />
  );
}
