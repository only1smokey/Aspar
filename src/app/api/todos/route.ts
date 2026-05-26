import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureIndexes, getDb } from "@/lib/mongodb";
import { serializeTodo } from "@/lib/serializers";
import {
  guardMutation,
  handleRouteError,
  jsonError,
  parseObjectId,
  sanitizeText,
} from "@/lib/security";

const todoSchema = z.object({
  title: z.string().trim().min(1).max(300).transform((value) => sanitizeText(value, 300)),
  dueAt: z.string().datetime().optional(),
});

const patchSchema = z.object({
  id: z.string().refine((value) => Boolean(parseObjectId(value))),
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
  const blocked = guardMutation(request, { key: "todos:post", limit: 60 });

  if (blocked) {
    return blocked;
  }

  try {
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
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request) {
  const blocked = guardMutation(request, { key: "todos:patch", limit: 120 });

  if (blocked) {
    return blocked;
  }

  try {
    const input = patchSchema.parse(await request.json());
    const id = parseObjectId(input.id);

    if (!id) {
      return jsonError("Invalid id.", 400);
    }

    const db = await getDb();
    await db
      .collection("todos")
      .updateOne({ _id: id }, { $set: { done: input.done } });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(request: Request) {
  const blocked = guardMutation(request, { key: "todos:delete", limit: 120 });

  if (blocked) {
    return blocked;
  }

  const url = new URL(request.url);
  const id = parseObjectId(url.searchParams.get("id"));

  if (!id) {
    return jsonError("Invalid id.", 400);
  }

  const db = await getDb();
  await db.collection("todos").deleteOne({ _id: id });

  return NextResponse.json({ ok: true });
}
