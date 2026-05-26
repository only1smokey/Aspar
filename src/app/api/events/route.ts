import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { createGoogleCalendarEvent } from "@/lib/google-calendar";
import { ensureIndexes, getDb } from "@/lib/mongodb";
import { serializeEvent } from "@/lib/serializers";

const eventSchema = z.object({
  title: z.string().trim().min(1),
  start: z.string().datetime(),
  end: z.string().datetime(),
  notes: z.string().optional(),
  syncGoogle: z.boolean().default(true),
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
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  const db = await getDb();
  await db.collection("events").deleteOne({ _id: new ObjectId(id) });

  return NextResponse.json({ ok: true });
}
