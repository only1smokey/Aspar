import { NextResponse } from "next/server";
import { exchangeGoogleCode } from "@/lib/google-calendar";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(new URL("/?google=missing-code", request.url));
  }

  await exchangeGoogleCode(code);
  return NextResponse.redirect(new URL("/?google=connected", request.url));
}
