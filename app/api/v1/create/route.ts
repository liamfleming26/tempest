/**
 * Stable REST API Endpoint
 * ------------------------
 * This endpoint allows for programmatic secret creation (e.g., via CLI or CI/CD).
 * It bypasses the dynamic Next.js Server Action IDs which change on every build.
 */

import { NextResponse } from "next/server";
import { createSecretService } from "@/lib/services/secret";
import { z } from "zod";

const CreateSecretSchema = z.object({
  secret: z.string().min(1),
  period: z.enum(["h", "d", "w"]).default("d"),
  amount: z.number().int().min(1).default(1),
  clicks: z.number().int().min(1).default(1),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const validation = CreateSecretSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation Error", details: validation.error.flatten() },
        { status: 400 }
      );
    }

    const { secret, period, amount, clicks } = validation.data;
    
    const result = await createSecretService({
      content: secret,
      period,
      amount,
      clicks,
    });

    if (!result) {
      return NextResponse.json({ error: "Failed to create secret" }, { status: 500 });
    }

    const protocol = request.headers.get("x-forwarded-proto") || "http";
    const host = request.headers.get("host") || new URL(request.url).host;
    const origin = `${protocol}://${host}`;

    return NextResponse.json(
      { id: result.uuid, key: result.key, url: `${origin}/${result.uuid}~${result.key}` },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}