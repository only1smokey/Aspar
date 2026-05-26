import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppSettings, updateAppSettings } from "@/lib/app-settings";
import { guardMutation, handleRouteError } from "@/lib/security";

const settingsSchema = z.object({
  aiBriefings: z.boolean().optional(),
  compactHome: z.boolean().optional(),
  aiTone: z.enum(["direct", "coach", "analyst"]).optional(),
  aiAnswerLength: z.enum(["short", "balanced", "detailed"]).optional(),
  briefingStyle: z.enum(["fast", "calm", "detailed"]).optional(),
  briefingRefreshMinutes: z.number().int().min(5).max(240).optional(),
  includeFitnessInBriefings: z.boolean().optional(),
  cacheAiResponses: z.boolean().optional(),
  savedMongoUri: z.string().trim().max(600).optional(),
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
