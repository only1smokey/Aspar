import { NextResponse } from "next/server";
import { getHevyStats } from "@/lib/hevy";
import { ensureIndexes } from "@/lib/mongodb";

export async function GET() {
  await ensureIndexes();
  return NextResponse.json(await getHevyStats());
}
