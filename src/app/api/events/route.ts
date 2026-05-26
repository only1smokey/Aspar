import { NextResponse } from "next/server";
import { z } from "zod";
import { createGoogleCalendarEvent } from "@/lib/google-calendar";
import { ensureIndexes, getDb } from "@/lib/mongodb";
import { serializeEvent } from "@/lib/serializers";
import {
  guardMutation,
  handleRouteError,
  jsonError,
  parseObjectId,
  sanitizeText,
} from "@/lib/security";

const eventSchema = z.object({
  title: z.string().trim().min(1).max(200).transform((value) => sanitizeText(value, 200)),
  start: z.string().datetime(),
  end: z.string().datetime(),
  notes: z.string().max(1_000).transform((value) => sanitizeText(value, 1_000)).optional(),
  syncGoogle: z.boolean().default(true),
}).refine((value) => new Date(value.end) > new Date(value.start), {
  message: "End must be after start.",
});

export async function GET() {
  await ensureIndexes();
  const db = await getDb();
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const events = await db
    .collection("events")
    .find({ start: { $gte: now.toISOString() } })
    .sort({ start: 1 })
    .limit(50)
    .toArray();

  return NextResponse.json(events.map(serializeEvent));
}

export async function POST(request: Request) {
  const blocked = guardMutation(request, { key: "events:post", limit: 40 });

  if (blocked) {
    return blocked;
  }

  try {
    await ensureIndexes();
    const input = eventSchema.parse(await request.json());
    const now = new Date().toISOString();
    let googleEventId: string | undefined;

    if (input.syncGoogle) {
      try {
        const googleEvent = await createGoogleCalendarEvent(input);
        googleEventId = googleEvent?.id;
      } catch {
        googleEventId = undefined;
      }
    }

    const db = await getDb();
    const result = await db.collection("events").insertOne({
      title: input.title,
      start: input.start,
      end: input.end,
      notes: input.notes,
      source: googleEventId ? "google" : "local",
      googleEventId,
      createdAt: now,
    });
    const saved = await db.collection("events").findOne({ _id: result.insertedId });

    return NextResponse.json(saved ? serializeEvent(saved) : null, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(request: Request) {
  const blocked = guardMutation(request, { key: "events:delete", limit: 80 });

  if (blocked) {
    return blocked;
  }

  const url = new URL(request.url);
  const id = parseObjectId(url.searchParams.get("id"));

  if (!id) {
    return jsonError("Invalid id.", 400);
  }

  const db = await getDb();
  await db.collection("events").deleteOne({ _id: id });

  return NextResponse.json({ ok: true });
}
