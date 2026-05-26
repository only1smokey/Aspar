import { NextResponse } from "next/server";
import { z } from "zod";
import { syncHevyWorkoutById } from "@/lib/hevy";
import { ensureIndexes } from "@/lib/mongodb";
import { handleRouteError, jsonError } from "@/lib/security";

const webhookSchema = z.object({
  workoutId: z.string().uuid(),
});

export async function POST(request: Request) {
  const expected = process.env.HEVY_WEBHOOK_TOKEN;
  const authorization = request.headers.get("authorization");

  if (expected && authorization !== `Bearer ${expected}`) {
    return jsonError("Unauthorized webhook.", 401);
  }

  try {
    await ensureIndexes();
    const input = webhookSchema.parse(await request.json());
    let synced = false;

    try {
      await syncHevyWorkoutById(input.workoutId);
      synced = true;
    } catch {
      synced = false;
    }

    return NextResponse.json({ ok: true, synced });
  } catch (error) {
    return handleRouteError(error);
  }
}
