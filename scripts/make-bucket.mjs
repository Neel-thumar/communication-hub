// Makes the local object-storage bucket (pnpm files:up). Reads the same
// OBJECT_STORE_* values as the API (from .env, else the compose defaults),
// waits for the store to answer, then creates the bucket if it is missing.
import console from "node:console";
import { readFileSync } from "node:fs";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";
import { AwsClient } from "aws4fetch";

const env = { ...process.env };
try {
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const match = /^\s*([A-Z_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (match && env[match[1]] === undefined) env[match[1]] = match[2];
  }
} catch {
  // No .env: compose defaults.
}
const endpoint = env.OBJECT_STORE_ENDPOINT ?? "http://127.0.0.1:9000";
const bucket = env.OBJECT_STORE_BUCKET ?? "linkwell-files";
const client = new AwsClient({
  accessKeyId: env.OBJECT_STORE_ACCESS_KEY_ID ?? "linkwell-local",
  secretAccessKey:
    env.OBJECT_STORE_SECRET_ACCESS_KEY ?? "linkwell-local-secret",
  service: "s3",
  region: env.OBJECT_STORE_REGION ?? "auto",
});
const url = `${endpoint.replace(/\/+$/, "")}/${bucket}`;

for (let attempt = 0; ; attempt += 1) {
  try {
    const head = await client.fetch(url, { method: "HEAD" });
    if (head.ok) {
      console.log(`Bucket ${bucket} is ready at ${endpoint}.`);
      break;
    }
    const made = await client.fetch(url, { method: "PUT" });
    if (made.ok) {
      console.log(`Made bucket ${bucket} at ${endpoint}.`);
      break;
    }
    throw new Error(`HTTP ${made.status}: ${await made.text()}`);
  } catch (error) {
    if (attempt >= 30) {
      console.error(`Object store not ready: ${error.message}`);
      process.exit(1);
    }
    await sleep(1000);
  }
}
