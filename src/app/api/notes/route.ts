import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { organizeNote } from "@/lib/ai";
import { ensureIndexes, getDb } from "@/lib/mongodb";
import { serializeNote } from "@/lib/serializers";

const createNoteSchema = z.object({
  body: z.string().trim().min(1),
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
  await ensureIndexes();
  const input = createNoteSchema.parse(await request.json());
  const now = new Date().toISOString();
  const ai = input.organize
    ? await organizeNote(input.body)
    : { title: "Inbox note", summary: "", tags: ["inbox"], todos: [] };

  const db = await getDb();
  const result = await db.collection("notes").insertOne({
    body: input.body,
    title: ai.title,
    summary: ai.summary,
    tags: ai.tags,
    todos: ai.todos,
    createdAt: now,
    updatedAt: now,
  });

  if (ai.todos.length) {
    await db.collection("todos").insertMany(
      ai.todos.map((todo) => ({
        title: todo.title,
        dueAt: todo.dueAt,
        done: false,
        sourceNoteId: result.insertedId.toString(),
        createdAt: now,
      })),
    );
  }

  const saved = await db.collection("notes").findOne({ _id: result.insertedId });
  return NextResponse.json(saved ? serializeNote(saved) : null, { status: 201 });
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  const db = await getDb();
  await Promise.all([
    db.collection("notes").deleteOne({ _id: new ObjectId(id) }),
    db.collection("todos").deleteMany({ sourceNoteId: id }),
  ]);

  return NextResponse.json({ ok: true });
}
