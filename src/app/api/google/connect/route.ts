import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { deleteGoogleTokens, googleAuthUrl } from "@/lib/google-calendar";
import { guardMutation, handleRouteError } from "@/lib/security";

export async function GET() {
  redirect(googleAuthUrl());
}

export async function DELETE(request: Request) {
  const blocked = guardMutation(request, { key: "google:delete", limit: 20 });

  if (blocked) {
    return blocked;
  }

  try {
    await deleteGoogleTokens();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
