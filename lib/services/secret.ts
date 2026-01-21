/**
 * Shared Secret Service
 * ---------------------
 * This service handles the core logic for secret creation (encryption and storage).
 * It is used by both the Next.js Server Actions (UI) and the REST API (Automation).
 */

import { Furnace, toBase64URL } from "@mrhrobertson/furnace";
import { randomBytes, randomUUID } from "crypto";
import moment from "moment";
import { RedisClientOptions, createClient } from "redis";

export type CreateSecretInput = {
  content: string;
  amount: number;
  period: string;
  clicks: number;
};

export const TIME_CONVERSION: { [id: string]: number } = {
  h: 3600,
  d: 86400,
  w: 604800,
};

export const REDIS_CFG = {
  url: !process.env.REDIS_URL?.includes("redis://")
    ? `redis://${process.env.REDIS_URL}:6379`
    : process.env.REDIS_URL,
};

export async function createSecretService(payload: CreateSecretInput) {
  const key = new Uint8Array(randomBytes(32));
  const furnace = new Furnace(key);
  let token: Uint8Array;

  try {
    token = furnace.encode(payload.content) as Uint8Array;
  } catch (error) {
    console.error(error);
    return null;
  }

  const client = createClient(REDIS_CFG as RedisClientOptions);
  const uuid = randomUUID();
  const keyB64 = toBase64URL(key);

  await client.connect();

  try {
    await client.set(
      `tempest:${uuid}`,
      JSON.stringify({
        token: toBase64URL(token),
        amount: payload.amount,
        period: payload.period,
        clicks: payload.clicks,
      })
    );
  } catch (error) {
    console.error(`[${moment().toLocaleString()}] ${uuid}: ${error}`);
    await client.disconnect();
    return null;
  }

  console.info(
    `[${moment().toLocaleString()}] TEMPEST: Created ${uuid} | TTL: ${payload.amount}${payload.period}/${payload.amount * TIME_CONVERSION[payload.period]} | Clicks: ${payload.clicks}`
  );

  await client.disconnect();
  return { uuid, key: keyB64 };
}