import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createGoogleCalendarEvent } from "@/lib/google-calendar";
import { ensureIndexes, getDb } from "@/lib/mongodb";
import { serializeSuggestedEvent } from "@/lib/serializers";

const actionSchema = z.object({
  id: z.string(),
  action: z.enum(["accept", "dismiss"]),
});

export async function GET() {
  await ensureIndexes();
  const db = await getDb();
  const suggestions = await db
    .collection("suggestedEvents")
    .find({ status: "pending" })
    .sort({ start: 1 })
    .limit(20)
    .toArray();

  return NextResponse.json(suggestions.map(serializeSuggestedEvent));
}

export async function PATCH(request: Request) {
  await ensureIndexes();
  const input = actionSchema.parse(await request.json());
  const db = await getDb();
  const suggestion = await db
    .collection("suggestedEvents")
    .findOne({ _id: new ObjectId(input.id) });

  if (!suggestion) {
    return NextResponse.json({ error: "Suggestion not found" }, { status: 404 });
  }

  if (input.action === "dismiss") {
    await db.collection("suggestedEvents").updateOne(
      { _id: suggestion._id },
      {
        $set: {
          status: "dismissed",
          updatedAt: new Date().toISOString(),
        },
      },
    );
    await updateEmbeddedSuggestionStatus(
      String(suggestion.sourceNoteId ?? ""),
      input.id,
      "dismissed",
    );

    return NextResponse.json({ ok: true });
  }

  const now = new Date().toISOString();
  let googleEventId: string | undefined;

  try {
    const googleEvent = await createGoogleCalendarEvent({
      title: String(suggestion.title),
      start: String(suggestion.start),
      end: String(suggestion.end),
      notes:
        typeof suggestion.notes === "string" ? suggestion.notes : undefined,
    });
    googleEventId = googleEvent?.id;
  } catch {
    googleEventId = undefined;
  }

  await db.collection("events").insertOne({
    title: String(suggestion.title),
    start: String(suggestion.start),
    end: String(suggestion.end),
    notes: typeof suggestion.notes === "string" ? suggestion.notes : undefined,
    source: googleEventId ? "google" : "local",
    googleEventId,
    sourceNoteId: suggestion.sourceNoteId,
    createdAt: now,
  });
  await db.collection("suggestedEvents").updateOne(
    { _id: suggestion._id },
    {
      $set: {
        status: "accepted",
        updatedAt: now,
      },
    },
  );
  await updateEmbeddedSuggestionStatus(
    String(suggestion.sourceNoteId ?? ""),
    input.id,
    "accepted",
  );

  return NextResponse.json({ ok: true, googleEventId });
}

async function updateEmbeddedSuggestionStatus(
  sourceNoteId: string,
  suggestionId: string,
  status: "accepted" | "dismissed",
) {
  if (!sourceNoteId) {
    return;
  }

  const db = await getDb();
  await db.collection("notes").updateOne(
    {
      _id: new ObjectId(sourceNoteId),
      "suggestedEvents.id": suggestionId,
    },
    {
      $set: {
        "suggestedEvents.$.status": status,
        updatedAt: new Date().toISOString(),
      },
    },
  );
}
