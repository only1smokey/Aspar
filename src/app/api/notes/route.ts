import { NextResponse } from "next/server";
import { z } from "zod";
import { organizeNote } from "@/lib/ai";
import { ensureIndexes, getDb } from "@/lib/mongodb";
import { serializeNote } from "@/lib/serializers";
import {
  guardMutation,
  handleRouteError,
  jsonError,
  parseObjectId,
  sanitizeText,
} from "@/lib/security";

const createNoteSchema = z.object({
  body: z.string().trim().min(1).max(8_000).transform((value) => sanitizeText(value, 8_000)),
  organize: z.boolean().default(true),
});

export async function GET() {
  await ensureIndexes();
  const db = await getDb();
  const notes = await db
    .collection("notes")
    .find({})
    .sort({ createdAt: -1 })
    .limit(30)
    .toArray();

  return NextResponse.json(notes.map(serializeNote));
}

export async function POST(request: Request) {
  const blocked = guardMutation(request, {
    key: "notes:post",
    limit: 20,
    maxBytes: 12_000,
  });

  if (blocked) {
    return blocked;
  }

  try {
    await ensureIndexes();
    const input = createNoteSchema.parse(await request.json());
    const now = new Date().toISOString();
    const ai = input.organize
      ? await organizeNote(input.body)
      : { title: "Inbox note", summary: "", tags: ["inbox"], todos: [], events: [] };

    const db = await getDb();
    const suggestedEvents = ai.events.map((event) => ({
      title: sanitizeText(event.title, 140),
      start: event.start,
      end: event.end,
      notes: event.notes ? sanitizeText(event.notes, 600) : undefined,
      status: "pending",
      createdAt: now,
    }));

    const result = await db.collection("notes").insertOne({
      body: input.body,
      title: sanitizeText(ai.title, 120),
      summary: sanitizeText(ai.summary, 500),
      tags: ai.tags.map((tag) => sanitizeText(tag, 40)).filter(Boolean).slice(0, 8),
      todos: ai.todos.map((todo) => ({
        title: sanitizeText(todo.title, 160),
        dueAt: todo.dueAt,
      })),
      suggestedEvents: [],
      createdAt: now,
      updatedAt: now,
    });

    if (ai.todos.length) {
      await db.collection("todos").insertMany(
        ai.todos.map((todo) => ({
          title: sanitizeText(todo.title, 160),
          dueAt: todo.dueAt,
          done: false,
          sourceNoteId: result.insertedId.toString(),
          createdAt: now,
        })),
      );
    }

    if (suggestedEvents.length) {
      const inserted = await db.collection("suggestedEvents").insertMany(
        suggestedEvents.map((event) => ({
          ...event,
          sourceNoteId: result.insertedId.toString(),
        })),
      );
      const embedded = suggestedEvents.map((event, index) => ({
        ...event,
        id: inserted.insertedIds[index].toString(),
        sourceNoteId: result.insertedId.toString(),
      }));
      await db
        .collection("notes")
        .updateOne(
          { _id: result.insertedId },
          { $set: { suggestedEvents: embedded } },
        );
    }

    const saved = await db.collection("notes").findOne({ _id: result.insertedId });
    return NextResponse.json(saved ? serializeNote(saved) : null, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(request: Request) {
  const blocked = guardMutation(request, { key: "notes:delete", limit: 60 });

  if (blocked) {
    return blocked;
  }

  const url = new URL(request.url);
  const id = parseObjectId(url.searchParams.get("id"));

  if (!id) {
    return jsonError("Invalid id.", 400);
  }

  const db = await getDb();
  await Promise.all([
    db.collection("notes").deleteOne({ _id: id }),
    db.collection("todos").deleteMany({ sourceNoteId: id.toString() }),
    db.collection("suggestedEvents").deleteMany({ sourceNoteId: id.toString() }),
  ]);

  return NextResponse.json({ ok: true });
}
