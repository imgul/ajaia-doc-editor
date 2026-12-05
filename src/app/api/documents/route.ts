import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/api-helpers";
import type { TipTapDoc } from "@/lib/types";

export async function GET() {
  try {
    const { user, store } = await requireAuthenticatedUser();
    const documents = await store.listDocumentsForUser(user.id);
    return NextResponse.json({ documents });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { user, store } = await requireAuthenticatedUser();
    const body = (await request.json().catch(() => ({}))) as {
      title?: string;
      content?: TipTapDoc;
    };

    const created = await store.createDocument({
      ownerId: user.id,
      title: body.title ?? "Untitled Document",
      content: body.content,
    });

    return NextResponse.json({ document: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
