import { redirect } from "next/navigation";
import { googleAuthUrl } from "@/lib/google-calendar";

export async function GET() {
  redirect(googleAuthUrl());
}
