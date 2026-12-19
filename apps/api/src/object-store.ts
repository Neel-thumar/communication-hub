import type { ObjectStore } from "@hub/application";
import { AwsClient } from "aws4fetch";

/**
 * Object storage over the S3 API: Cloudflare R2 in production, MinIO (or
 * anything S3-compatible) locally. Path-style URLs
 * (`<endpoint>/<bucket>/<key>`), which both R2 and MinIO accept.
 */
export interface ObjectStoreConfig {
  /** e.g. https://<account>.r2.cloudflarestorage.com or http://127.0.0.1:9000 */
  readonly endpoint: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  /** "auto" for R2. */
  readonly region: string;
}

export function createObjectStore(config: ObjectStoreConfig): ObjectStore {
  const client = new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    service: "s3",
    region: config.region,
  });
  const base = `${config.endpoint.replace(/\/+$/, "")}/${encodeURIComponent(config.bucket)}`;
  const urlFor = (key: string) =>
    `${base}/${key.split("/").map(encodeURIComponent).join("/")}`;

  const presign = async (
    key: string,
    method: "GET" | "PUT",
    expiresSeconds: number,
    headers: Record<string, string> = {},
  ) => {
    const url = new URL(urlFor(key));
    url.searchParams.set("X-Amz-Expires", String(expiresSeconds));
    const signed = await client.sign(url.toString(), {
      method,
      headers,
      aws: { signQuery: true, allHeaders: true },
    });
    return signed.url;
  };

  const send = async (
    key: string,
    init: {
      method: string;
      body?: Uint8Array;
      headers?: Record<string, string>;
    },
  ) => {
    const response = await client.fetch(urlFor(key), {
      method: init.method,
      ...(init.headers && { headers: init.headers }),
      ...(init.body && { body: init.body }),
    });
    return response;
  };

  return {
    async presignPut(key, size, expiresSeconds) {
      // Content-Length is part of the signature: the upload must be exactly
      // `size` bytes, or the store refuses it.
      const headers = { "content-length": String(size) };
      return {
        url: await presign(key, "PUT", expiresSeconds, headers),
        headers: { "Content-Length": String(size) },
      };
    },
    presignGet: (key, expiresSeconds) => presign(key, "GET", expiresSeconds),
    async head(key) {
      const response = await send(key, { method: "HEAD" });
      if (response.status === 404) return null;
      if (!response.ok) {
        throw new Error(`Object store HEAD failed (${response.status})`);
      }
      return Number(response.headers.get("content-length") ?? "0");
    },
    async put(key, bytes, contentType) {
      const response = await send(key, {
        method: "PUT",
        body: bytes,
        headers: { "content-type": contentType },
      });
      if (!response.ok) {
        throw new Error(`Object store PUT failed (${response.status})`);
      }
    },
    async get(key) {
      const response = await send(key, { method: "GET" });
      if (response.status === 404) return null;
      if (!response.ok) {
        throw new Error(`Object store GET failed (${response.status})`);
      }
      return {
        bytes: new Uint8Array(await response.arrayBuffer()),
        contentType:
          response.headers.get("content-type") ?? "application/octet-stream",
      };
    },
    async delete(key) {
      const response = await send(key, { method: "DELETE" });
      if (!response.ok && response.status !== 404) {
        throw new Error(`Object store DELETE failed (${response.status})`);
      }
    },
  };
}
