import { avatarLimits } from "@hub/application";
import type {
  AvatarResponse,
  BlobCreateResponse,
  BlobDownloadResponse,
  BlobStatusResponse,
  PeersResponse,
} from "@hub/contracts";
import type { FastifyInstance } from "fastify";
import { Buffer } from "node:buffer";
import type { HttpContext } from "../context.js";

const idParams = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "string", maxLength: 64 } },
} as const;

/**
 * Peers with presence, profile photos and the temporary file relay. All on
 * device tokens (the app's own device). Files and photos live in object
 * storage (R2); without it those routes are not registered.
 */
export function registerFileRoutes(ctx: HttpContext): void {
  const { server, requireDevice, limits, rateLimited } = ctx;

  // Who else is in my chats, with presence and photo versions.
  if (ctx.peers) {
    const peers = ctx.peers;
    server.get("/api/v1/devices/me/peers", async (request, reply) => {
      const auth = await requireDevice(request, reply, "channel:read");
      if (!auth) return reply;
      const list = await peers.list(auth);
      const body: PeersResponse = {
        peers: list.map((p) => ({
          deviceId: p.deviceId,
          name: p.name,
          channelIds: [...p.channelIds],
          online: p.online,
          lastSeenAt: p.lastSeenAt?.toISOString() ?? null,
          avatarVersion: p.avatarVersion,
        })),
        version: await peers.version(auth),
      };
      reply.header("Cache-Control", "no-store");
      return body;
    });
  }

  if (ctx.avatars) {
    const avatars = ctx.avatars;
    server.register(async (scope: FastifyInstance) => {
      // The photo is sent as raw image bytes.
      scope.addContentTypeParser(
        /^image\//,
        { parseAs: "buffer", bodyLimit: avatarLimits.maxBytes + 1024 },
        (_request, body, done) => done(null, body),
      );

      scope.put(
        "/api/v1/devices/me/avatar",
        { bodyLimit: avatarLimits.maxBytes + 1024 },
        async (request, reply) => {
          const auth = await requireDevice(request, reply, "device:write");
          if (!auth) return reply;
          const decision = limits?.publish.take(`avatar:${auth.device.id}`);
          if (decision && !decision.allowed) {
            return rateLimited(request, reply, decision.retryAfterMs);
          }
          if (!(request.body instanceof Buffer)) {
            return ctx.sendError(
              request,
              reply,
              400,
              "Send the photo as the body with Content-Type image/jpeg, image/png or image/webp.",
            );
          }
          const saved = await avatars.set(auth, new Uint8Array(request.body));
          afterPhotoChange(ctx, auth.credential.allowedChannelIds);
          const body: AvatarResponse = {
            avatarVersion: saved.version,
            type: saved.type,
            bytes: saved.bytes,
          };
          reply.header("Cache-Control", "no-store");
          return body;
        },
      );
    });

    server.delete("/api/v1/devices/me/avatar", async (request, reply) => {
      const auth = await requireDevice(request, reply, "device:write");
      if (!auth) return reply;
      await avatars.remove(auth);
      afterPhotoChange(ctx, auth.credential.allowedChannelIds);
      return reply.code(204).send();
    });

    // A device's photo, for itself or a device in one of its chats.
    server.get<{ Params: { id: string }; Querystring: { v?: string } }>(
      "/api/v1/devices/:id/avatar",
      { schema: { params: idParams } },
      async (request, reply) => {
        const auth = await requireDevice(request, reply, "device:read");
        if (!auth) return reply;
        const photo = await avatars.get(auth, request.params.id);
        const etag = `"${photo.version}"`;
        // With ?v=<avatarVersion> the URL changes with the photo, so it can
        // be cached for good; without, revalidate by ETag.
        reply.header(
          "Cache-Control",
          request.query.v === photo.version
            ? "private, max-age=31536000, immutable"
            : "private, no-cache",
        );
        reply.header("ETag", etag);
        if (request.headers["if-none-match"] === etag) {
          return reply.code(304).send();
        }
        return reply.type(photo.type).send(Buffer.from(photo.bytes));
      },
    );
  }

  if (ctx.blobs) {
    const blobs = ctx.blobs;

    // 1) Announce a file: get a one-time upload link for exactly `size` bytes.
    server.post<{ Params: { id: string }; Body: { size?: unknown } }>(
      "/api/v1/channels/:id/blobs",
      {
        bodyLimit: 1024,
        schema: {
          params: idParams,
          body: {
            type: "object",
            additionalProperties: false,
            required: ["size"],
            properties: { size: { type: "integer" } },
          },
        },
      },
      async (request, reply) => {
        const auth = await requireDevice(request, reply, "channel:publish");
        if (!auth) return reply;
        const decision = limits?.publish.take(`blob:${auth.credential.id}`);
        if (decision && !decision.allowed) {
          return rateLimited(request, reply, decision.retryAfterMs);
        }
        const made = await blobs.create(
          auth,
          request.params.id,
          request.body.size,
        );
        const body: BlobCreateResponse = {
          blobId: made.blob.id,
          size: made.blob.size,
          expiresAt: made.blob.expiresAt.toISOString(),
          recipients: made.recipients,
          upload: {
            url: made.upload.url,
            method: "PUT",
            headers: made.upload.headers,
            expiresAt: made.blob.uploadExpiresAt.toISOString(),
          },
        };
        reply.header("Cache-Control", "no-store");
        return reply.code(201).send(body);
      },
    );

    // 2) The uploader says the bytes are in (checked against the store).
    server.post<{ Params: { id: string } }>(
      "/api/v1/blobs/:id/complete",
      { schema: { params: idParams } },
      async (request, reply) => {
        const auth = await requireDevice(request, reply, "channel:publish");
        if (!auth) return reply;
        const blob = await blobs.complete(auth, request.params.id);
        const body: BlobStatusResponse = {
          blobId: blob.id,
          status: blob.status,
          size: blob.size,
          expiresAt: blob.expiresAt.toISOString(),
        };
        reply.header("Cache-Control", "no-store");
        return body;
      },
    );

    // 3) Any device in the chat: a short-lived download link.
    server.get<{ Params: { id: string } }>(
      "/api/v1/blobs/:id",
      { schema: { params: idParams } },
      async (request, reply) => {
        const auth = await requireDevice(request, reply, "channel:read");
        if (!auth) return reply;
        const found = await blobs.download(auth, request.params.id);
        const body: BlobDownloadResponse = {
          blobId: found.blob.id,
          size: found.blob.size,
          expiresAt: found.blob.expiresAt.toISOString(),
          url: found.url,
          urlExpiresAt: found.expiresAt.toISOString(),
        };
        reply.header("Cache-Control", "no-store");
        return body;
      },
    );

    // 4) "I have it": when every recipient has said so, the file is deleted.
    server.post<{ Params: { id: string } }>(
      "/api/v1/blobs/:id/ack",
      { schema: { params: idParams } },
      async (request, reply) => {
        const auth = await requireDevice(request, reply, "channel:read");
        if (!auth) return reply;
        const result = await blobs.ack(auth, request.params.id);
        reply.header("Cache-Control", "no-store");
        return result;
      },
    );
  }
}

/** A new or removed photo: peers' versions change, so wake their waits. */
function afterPhotoChange(ctx: HttpContext, channelIds: readonly string[]) {
  ctx.peers?.invalidate();
  for (const id of channelIds) ctx.changeSignal?.notify(id);
}
