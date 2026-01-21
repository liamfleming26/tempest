"use server";

import { Furnace, toUint8Array } from "@mrhrobertson/furnace";
import moment from "moment";
import { RedisClientOptions, createClient } from "redis";
import { createSecretService, TIME_CONVERSION, REDIS_CFG } from "@/lib/services/secret";

type SubmitPayload = {
  content: string;
  amount: number;
  period: string;
  clicks: number;
};

type RevealPayload = {
  uuid: string;
  key: string;
};

type DecodeResponse = {
  token: string;
  amount: number;
  period: string;
  clicks: number;
};

export async function submit(payload: SubmitPayload) {
  // Refactored to use the shared service logic to ensure consistency with the API
  const result = await createSecretService(payload);
  if (!result) {
    return null;
  }
  return `${result.uuid}~${result.key}`;
}

export async function revealSecret(payload: RevealPayload) {
  const key = toUint8Array(payload.key);
  const furnace = new Furnace(key);
  const client = createClient(REDIS_CFG as RedisClientOptions);
  await client.connect();
  let res;
  try {
    res = await client.get(`tempest:${payload.uuid}`);
  } catch (error) {
    console.error(
      `[${moment().toLocaleString()}] TEMPEST: Unable to find ${payload.uuid}.`
    );
    return null;
  }
  if (res) {
    const json: DecodeResponse = JSON.parse(res);
    console.info(
      `[${moment().toLocaleString()}] TEMPEST: Decoded ${payload.uuid} | TTL: ${
        json.amount
      }${json.period}/${json.amount * TIME_CONVERSION[json.period]} | Clicks: ${
        json.clicks
      }`
    );
    let decoded;
    try {
      decoded = furnace.decode(
        toUint8Array(json.token),
        TIME_CONVERSION[json.period] * json.amount
      );
    } catch (error) {
      await client.disconnect();
      console.error(
        `[${moment().toLocaleString()}] TEMPEST: Failed to decode ${
          payload.uuid
        }.`
      );
      return null;
    }
    if (json.clicks - 1 == 0) {
      console.log(
        `[${moment().toLocaleString()}] TEMPEST: Deleting ${
          payload.uuid
        }, no more clicks allowed.`
      );
      await client.del(`tempest:${payload.uuid}`);
    } else {
      await client.set(
        `tempest:${payload.uuid}`,
        JSON.stringify({
          token: json.token,
          amount: json.amount,
          period: json.period,
          clicks: json.clicks - 1,
        })
      );
      console.log(
        `[${moment().toLocaleString()}] TEMPEST: Updated ${
          payload.uuid
        } | TTL: ${json.amount}${json.period}/${
          json.amount * TIME_CONVERSION[json.period]
        } | Clicks: ${json.clicks - 1}`
      );
    }
    await client.disconnect();
    return decoded;
  } else {
    await client.disconnect();
    console.error(
      `[${moment().toLocaleString()}] TEMPEST: Couldn't find ${
        payload.uuid
      } in database, likely expired or never existed.`
    );
    return null;
  }
}
