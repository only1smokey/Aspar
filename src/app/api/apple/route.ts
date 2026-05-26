import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/mongodb";

const appleSchema = z.object({
  serverUrl: z.string().url(),
  username: z.string().min(1),
  appPassword: z.string().min(1),
});

export async function POST(request: Request) {
  const input = appleSchema.parse(await request.json());
  const db = await getDb();

  await db.collection("settings").updateOne(
    { key: "appleCalDav" },
    {
      $set: {
        key: "appleCalDav",
        value: input,
        updatedAt: new Date().toISOString(),
      },
    },
    { upsert: true },
  );

  return NextResponse.json({ ok: true });
}
