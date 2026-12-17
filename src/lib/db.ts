import mongoose from "mongoose";

const uri = process.env.MONGODB_URI;

type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
const globalCache = globalThis as typeof globalThis & { mongooseCache?: Cache };
const cache = globalCache.mongooseCache ?? (globalCache.mongooseCache = { conn: null, promise: null });

export async function connectDB() {
  if (!uri) throw new Error("MONGODB_URI is required");
  if (cache.conn) return cache.conn;
  cache.promise ??= mongoose.connect(uri, { bufferCommands: false });
  cache.conn = await cache.promise;
  return cache.conn;
}
