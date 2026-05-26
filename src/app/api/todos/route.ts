import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureIndexes, getDb } from "@/lib/mongodb";
import { serializeTodo } from "@/lib/serializers";

const todoSchema = z.object({
  title: z.string().trim().min(1),
  dueAt: z.string().optional(),
});

const patchSchema = z.object({
  id: z.string(),
  done: z.boolean(),
});

export async function GET() {
  await ensureIndexes();
  const db = await getDb();
  const todos = await db
    .collection("todos")
    .find({})
    .sort({ done: 1, dueAt: 1, createdAt: -1 })
    .limit(50)
    .toArray();

  return NextResponse.json(todos.map(serializeTodo));
}

export async function POST(request: Request) {
  await ensureIndexes();
  const input = todoSchema.parse(await request.json());
  const db = await getDb();
  const result = await db.collection("todos").insertOne({
    title: input.title,
    dueAt: input.dueAt,
    done: false,
    createdAt: new Date().toISOString(),
  });
  const saved = await db.collection("todos").findOne({ _id: result.insertedId });

  return NextResponse.json(saved ? serializeTodo(saved) : null, { status: 201 });
}

export async function PATCH(request: Request) {
  const input = patchSchema.parse(await request.json());
  const db = await getDb();
  await db
    .collection("todos")
    .updateOne({ _id: new ObjectId(input.id) }, { $set: { done: input.done } });

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  const db = await getDb();
  await db.collection("todos").deleteOne({ _id: new ObjectId(id) });

  return NextResponse.json({ ok: true });
}
