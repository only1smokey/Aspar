import { NextResponse } from "next/server";
import { z } from "zod";
import { syncRecentHevyWorkouts } from "@/lib/hevy";
import { ensureIndexes } from "@/lib/mongodb";
import { guardMutation, handleRouteError } from "@/lib/security";

const syncSchema = z.object({
  pageSize: z.number().int().min(1).max(25).default(10),
});

export async function POST(request: Request) {
  const blocked = guardMutation(request, { key: "hevy:sync", limit: 20 });

  if (blocked) {
    return blocked;
  }

  try {
    await ensureIndexes();
    const body = await request.json().catch(() => ({}));
    const input = syncSchema.parse(body);
    const synced = await syncRecentHevyWorkouts(input.pageSize);

    return NextResponse.json({ ok: true, synced });
  } catch (error) {
    return handleRouteError(error);
  }
}
