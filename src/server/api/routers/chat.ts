import { on } from "node:events";

import { tracked } from "@trpc/server";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
  decodeMessageCursor,
  encodeMessageCursor,
} from "@/server/chat/message-cursor";
import {
  pgChatChannel,
  pgChatListener,
  type NewMessageNotification,
} from "@/server/realtime/pg-listener";
import { authedProcedure, createTRPCRouter } from "@/server/api/trpc";

const paginationInputSchema = z.object({
  roomId: z.string().uuid(),
  limit: z.number().int().min(1).max(100).default(50),
  cursor: z.string().optional(),
});

export const chatRouter = createTRPCRouter({
  bootstrap: authedProcedure
    .input(
      z.object({
        userName: z.string().min(1).max(50).default("Anonymous"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await ctx.db.user.upsert({
        where: { id: ctx.userId },
        create: {
          id: ctx.userId,
          name: input.userName,
        },
        update: {
          name: input.userName,
        },
      });

      const existingRoom = await ctx.db.chatRoom.findFirst({
        where: {
          name: "general",
          isDm: false,
        },
      });

      const room =
        existingRoom ??
        (await ctx.db.chatRoom.create({
          data: {
            name: "general",
            isDm: false,
          },
        }));

      await ctx.db.chatRoomMember.upsert({
        where: {
          roomId_userId: {
            roomId: room.id,
            userId: ctx.userId,
          },
        },
        create: {
          roomId: room.id,
          userId: ctx.userId,
        },
        update: {},
      });

      return room;
    }),

  listMessages: authedProcedure
    .input(paginationInputSchema)
    .query(async ({ ctx, input }) => {
      const membership = await ctx.db.chatRoomMember.findUnique({
        where: {
          roomId_userId: {
            roomId: input.roomId,
            userId: ctx.userId,
          },
        },
      });

      if (!membership) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Room access denied",
        });
      }

      const cursor = input.cursor ? decodeMessageCursor(input.cursor) : null;
      const items = await ctx.db.message.findMany({
        where: {
          roomId: input.roomId,
          ...(cursor
            ? {
                id: { lt: cursor.id },
              }
            : {}),
        },
        orderBy: [{ id: "desc" }],
        include: {
          sender: {
            select: { id: true, name: true },
          },
        },
        take: input.limit + 1,
      });

      const hasNextPage = items.length > input.limit;
      const pageItems = hasNextPage ? items.slice(0, input.limit) : items;
      const nextCursor = hasNextPage
        ? encodeMessageCursor({
            id: pageItems[pageItems.length - 1]!.id,
          })
        : null;

      return {
        items: pageItems,
        nextCursor,
      };
    }),

  sendMessage: authedProcedure
    .input(
      z.object({
        roomId: z.string().uuid(),
        content: z.string().trim().min(1).max(4000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const membership = await ctx.db.chatRoomMember.findUnique({
        where: {
          roomId_userId: {
            roomId: input.roomId,
            userId: ctx.userId,
          },
        },
      });

      if (!membership) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Room access denied",
        });
      }

      return ctx.db.message.create({
        data: {
          roomId: input.roomId,
          senderId: ctx.userId,
          content: input.content,
        },
        include: {
          sender: {
            select: { id: true, name: true },
          },
        },
      });
    }),

  onMessage: authedProcedure
    .input(
      z.object({
        roomId: z.string().uuid(),
        lastEventId: z.string().nullish(),
      }),
    )
    .subscription(async function* ({ ctx, input, signal }) {
      const membership = await ctx.db.chatRoomMember.findUnique({
        where: {
          roomId_userId: {
            roomId: input.roomId,
            userId: ctx.userId,
          },
        },
      });

      if (!membership) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Room access denied",
        });
      }

      await pgChatListener.connect();
      const iterable = on(pgChatListener, pgChatChannel, { signal });

      if (input.lastEventId) {
        const last = decodeMessageCursor(input.lastEventId);
        const missedMessages = await ctx.db.message.findMany({
          where: {
            roomId: input.roomId,
            id: { gt: last.id },
          },
          orderBy: [{ id: "asc" }],
          include: {
            sender: {
              select: { id: true, name: true },
            },
          },
        });

        for (const message of missedMessages) {
          yield tracked(encodeMessageCursor({ id: message.id }), message);
        }
      }

      for await (const [event] of iterable) {
        const payload = event as NewMessageNotification;
        if (payload.roomId !== input.roomId) {
          continue;
        }

        const message = await ctx.db.message.findUnique({
          where: { id: payload.messageId },
          include: {
            sender: {
              select: { id: true, name: true },
            },
          },
        });

        if (!message) {
          continue;
        }

        yield tracked(encodeMessageCursor({ id: message.id }), message);
      }
    }),
});
