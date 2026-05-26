import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/mongodb";
import { guardMutation, handleRouteError, sanitizeText } from "@/lib/security";

const appleSchema = z.object({
  serverUrl: z.string().url(),
  username: z.string().min(1).max(320).transform((value) => sanitizeText(value, 320)),
  appPassword: z.string().min(1).max(200).transform((value) => sanitizeText(value, 200)),
});

export async function POST(request: Request) {
  const blocked = guardMutation(request, { key: "apple:post", limit: 20 });

  if (blocked) {
    return blocked;
  }

  try {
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
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(request: Request) {
  const blocked = guardMutation(request, { key: "apple:delete", limit: 20 });

  if (blocked) {
    return blocked;
  }

  try {
    const db = await getDb();
    await db.collection("settings").deleteOne({ key: "appleCalDav" });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
