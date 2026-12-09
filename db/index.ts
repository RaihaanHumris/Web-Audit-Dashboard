import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// DATABASE_URL = koneksi langsung, DATABASE_URL_POOLED = endpoint pooler Neon.
const connectionString = process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL / DATABASE_URL_POOLED belum diisi di .env.local");
}

const sql = neon(connectionString, { fetchOptions: { cache: "no-store" } });

export const db = drizzle(sql, { schema });
