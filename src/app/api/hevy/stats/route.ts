import { NextResponse } from "next/server";
import { getHevyStats } from "@/lib/hevy";
import { ensureIndexes } from "@/lib/mongodb";

export async function GET(request: Request) {
  await ensureIndexes();
  const params = new URL(request.url).searchParams;
  return NextResponse.json(
    await getHevyStats({
      from: params.get("from") ?? undefined,
      to: params.get("to") ?? undefined,
      exercise: params.get("exercise") ?? undefined,
      query: params.get("query") ?? undefined,
    }),
  );
}
