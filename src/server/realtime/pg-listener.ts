import { EventEmitter } from "node:events";

import { Client, type Notification } from "pg";

import { env } from "@/env";

type NewMessageNotification = {
  roomId: string;
  messageId: string;
  senderId: string;
  createdAt: string;
};

const CHAT_MESSAGES_CHANNEL = "chat_messages";

class PgChatListener extends EventEmitter {
  private readonly client = new Client({ connectionString: env.DATABASE_URL });
  private isConnected = false;

  async connect() {
    if (this.isConnected) {
      return;
    }

    await this.client.connect();
    await this.client.query(`LISTEN ${CHAT_MESSAGES_CHANNEL}`);
    this.client.on("notification", (message: Notification) => {
      if (message.channel !== CHAT_MESSAGES_CHANNEL || !message.payload) {
        return;
      }

      try {
        const payload = JSON.parse(message.payload) as NewMessageNotification;
        this.emit(CHAT_MESSAGES_CHANNEL, payload);
      } catch (error) {
        console.error("[chat-listener] failed to parse payload", error);
      }
    });
    this.client.on("error", (error: Error) => {
      console.error("[chat-listener] postgres listener error", error);
      this.isConnected = false;
    });
    this.isConnected = true;
  }

  async disconnect() {
    if (!this.isConnected) {
      return;
    }

    await this.client.query(`UNLISTEN ${CHAT_MESSAGES_CHANNEL}`);
    await this.client.end();
    this.isConnected = false;
  }
}

const globalForPgChatListener = globalThis as unknown as {
  pgChatListener: PgChatListener | undefined;
};

export const pgChatListener =
  globalForPgChatListener.pgChatListener ?? new PgChatListener();

if (env.NODE_ENV !== "production") {
  globalForPgChatListener.pgChatListener = pgChatListener;
}

export const pgChatChannel = CHAT_MESSAGES_CHANNEL;
export type { NewMessageNotification };
