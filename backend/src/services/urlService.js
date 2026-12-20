import { connectToDb } from "../db/db.js";
import redis from "../lib/redis.js";
import { generateCode } from "../utils/generateCode.js";

export async function createShortUrl(originalUrl) {
  let code;
  const db = await connectToDb();

  // collision handling
  while (true) {
    code = generateCode();
    try {
      await db.collection("urls").insertOne({
        shortId: code,
        originalUrl,
        createdAt: new Date(),
        clicks: 0,
      });

      return code;

    } catch (err) {
      if (err.code === 11000) {
        // collision happened → retry
        continue;
      }
      throw err;
    }
  }
} 

export async function getOriginalUrl(code) {
  const db = await connectToDb();
  let originalUrl = await redis.get(code);

  if (!originalUrl) {
    const doc = await db.collection("urls").findOne(
      { shortId: code },
      { projection: { originalUrl: 1 } }
    );

    if (!doc) return null;

    originalUrl = doc.originalUrl;
    // Cache the result for future lookups, but still count this redirect.
    await redis.set(code, originalUrl);
  }

  // Count every redirect, including requests served from Redis.
  await db.collection("urls").updateOne(
    { shortId: code },
    { $inc: { clicks: 1 } }
  );

  return originalUrl;
}