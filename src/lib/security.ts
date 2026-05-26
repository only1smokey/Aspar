import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

type RateBucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, RateBucket>();

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function parseObjectId(id: string | null) {
  if (!id || !ObjectId.isValid(id)) {
    return null;
  }

  return new ObjectId(id);
}

export function sanitizeText(value: string, maxLength: number) {
  return value
    .replace(/\u0000/g, "")
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLength);
}

export function ensureSameOrigin(request: Request) {
  const method = request.method.toUpperCase();

  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }

  const origin = request.headers.get("origin");
  const host = request.headers.get("host");

  if (!origin || !host) {
    return jsonError("Missing origin header.", 403);
  }

  const originUrl = new URL(origin);

  if (originUrl.host !== host) {
    return jsonError("Cross-origin request blocked.", 403);
  }

  return null;
}

export function enforceJsonSize(request: Request, maxBytes = 32_000) {
  const length = Number(request.headers.get("content-length") ?? 0);

  if (Number.isFinite(length) && length > maxBytes) {
    return jsonError("Request body is too large.", 413);
  }

  return null;
}

export function rateLimit(
  request: Request,
  key: string,
  limit = 60,
  windowMs = 60_000,
) {
  const forwarded = request.headers.get("x-forwarded-for") ?? "local";
  const ip = forwarded.split(",")[0]?.trim() || "local";
  const bucketKey = `${key}:${ip}`;
  const now = Date.now();
  const bucket = buckets.get(bucketKey);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return null;
  }

  bucket.count += 1;

  if (bucket.count > limit) {
    return jsonError("Too many requests. Slow down and try again.", 429);
  }

  return null;
}

export function guardMutation(
  request: Request,
  options: { key: string; limit?: number; maxBytes?: number },
) {
  return (
    ensureSameOrigin(request) ??
    enforceJsonSize(request, options.maxBytes) ??
    rateLimit(request, options.key, options.limit)
  );
}

export function handleRouteError(error: unknown) {
  if (error instanceof ZodError) {
    return jsonError("Invalid request data.", 400);
  }

  return jsonError("Request failed.", 500);
}
