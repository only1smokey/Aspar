import { NextResponse } from "next/server";
import { z } from "zod";
import {
  bootstrapHevyFullSync,
  finalizeHevyFullSync,
  syncHevyExerciseHistoryBatch,
  syncHevyResourcePage,
} from "@/lib/hevy";
import { ensureIndexes } from "@/lib/mongodb";
import { guardMutation, handleRouteError } from "@/lib/security";

const resourceSchema = z.enum([
  "workouts",
  "routines",
  "routine_folders",
  "exercise_templates",
  "body_measurements",
]);

const syncSchema = z.discriminatedUnion("stage", [
  z.object({
    stage: z.literal("bootstrap"),
  }),
  z.object({
    stage: z.literal("resource"),
    resource: resourceSchema,
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1).max(100).optional(),
    syncRunId: z.string().uuid().optional(),
  }),
  z.object({
    stage: z.literal("exerciseHistory"),
    offset: z.number().int().min(0),
    limit: z.number().int().min(1).max(10).default(4),
    syncRunId: z.string().uuid().optional(),
  }),
  z.object({
    stage: z.literal("finalize"),
    syncRunId: z.string().uuid(),
  }),
]);

export async function POST(request: Request) {
  const blocked = guardMutation(request, { key: "hevy:sync", limit: 180 });

  if (blocked) {
    return blocked;
  }

  try {
    await ensureIndexes();
    const body = await request.json().catch(() => ({ stage: "bootstrap" }));
    const input = syncSchema.parse(body);

    if (input.stage === "bootstrap") {
      return NextResponse.json({
        ok: true,
        stage: "bootstrap",
        ...(await bootstrapHevyFullSync()),
      });
    }

    if (input.stage === "resource") {
      return NextResponse.json({
        ok: true,
        stage: "resource",
        ...(await syncHevyResourcePage(input)),
      });
    }

    if (input.stage === "exerciseHistory") {
      return NextResponse.json({
        ok: true,
        stage: "exerciseHistory",
        ...(await syncHevyExerciseHistoryBatch(input)),
      });
    }

    return NextResponse.json({
      stage: "finalize",
      ...(await finalizeHevyFullSync(input.syncRunId)),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
