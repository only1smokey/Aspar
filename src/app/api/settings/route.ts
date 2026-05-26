import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppSettings, updateAppSettings } from "@/lib/app-settings";
import { guardMutation, handleRouteError } from "@/lib/security";

const settingsSchema = z.object({
  aiBriefings: z.boolean().optional(),
  compactHome: z.boolean().optional(),
});

export async function GET() {
  return NextResponse.json(await getAppSettings());
}

export async function PATCH(request: Request) {
  const blocked = guardMutation(request, { key: "settings:patch", limit: 40 });

  if (blocked) {
    return blocked;
  }

  try {
    const input = settingsSchema.parse(await request.json());
    return NextResponse.json(await updateAppSettings(input));
  } catch (error) {
    return handleRouteError(error);
  }
}
