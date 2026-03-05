"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";

type ChatMessage = RouterOutputs["chat"]["listMessages"]["items"][number];

function unwrapTrackedMessage(
  payload:
    | ChatMessage
    | {
        id: string;
        data: ChatMessage;
      },
): ChatMessage {
  if ("data" in payload) {
    return payload.data;
  }

  return payload;
}

function dedupeMessages(messages: ChatMessage[]) {
  const map = new Map<string, ChatMessage>();
  for (const message of messages) {
    map.set(message.id, message);
  }

  return [...map.values()].sort((a, b) => {
    if (a.createdAt.getTime() !== b.createdAt.getTime()) {
      return a.createdAt.getTime() - b.createdAt.getTime();
    }

    return a.id < b.id ? -1 : 1;
  });
}

export function ChatRoom() {
  const [roomId, setRoomId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [streamedMessages, setStreamedMessages] = useState<ChatMessage[]>([]);
  const didBootstrap = useRef(false);

  const bootstrap = api.chat.bootstrap.useMutation({
    onSuccess: (room) => {
      setRoomId(room.id);
    },
  });
  const bootstrapMutate = bootstrap.mutate;

  useEffect(() => {
    if (didBootstrap.current) {
      return;
    }

    didBootstrap.current = true;
    const userId = window.localStorage.getItem("chat.user-id");
    const fallbackName = userId ? `user-${userId.slice(-8)}` : "anonymous";
    bootstrapMutate({ userName: fallbackName });
  }, [bootstrapMutate]);

  const messagesQuery = api.chat.listMessages.useInfiniteQuery(
    {
      roomId: roomId ?? "00000000-0000-7000-8000-000000000000",
      limit: 50,
    },
    {
      enabled: Boolean(roomId),
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    },
  );

  api.chat.onMessage.useSubscription(
    {
      roomId: roomId ?? "00000000-0000-7000-8000-000000000000",
      lastEventId: null,
    },
    {
      enabled: Boolean(roomId),
      onData: (data) => {
        const message = unwrapTrackedMessage(
          data as ChatMessage | { id: string; data: ChatMessage },
        );
        setStreamedMessages((prev) => dedupeMessages([...prev, message]));
      },
    },
  );

  const sendMessage = api.chat.sendMessage.useMutation({
    onSuccess: (created) => {
      setStreamedMessages((prev) => dedupeMessages([...prev, created]));
      setMessage("");
    },
  });

  const history = useMemo(
    () =>
      dedupeMessages(
        (
          messagesQuery.data?.pages.flatMap((page) => page.items) ?? []
        ).reverse(),
      ),
    [messagesQuery.data?.pages],
  );

  const allMessages = useMemo(
    () => dedupeMessages([...history, ...streamedMessages]),
    [history, streamedMessages],
  );

  return (
    <div className="w-full max-w-3xl space-y-4 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-zinc-100">General room</h2>
        <span className="text-xs text-zinc-400">SSE + Postgres NOTIFY</span>
      </div>

      <div className="h-[420px] space-y-2 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
        {allMessages.length === 0 ? (
          <p className="text-sm text-zinc-400">No messages yet.</p>
        ) : (
          allMessages.map((item) => (
            <div key={item.id} className="rounded-md bg-zinc-800/50 px-3 py-2">
              <p className="text-xs text-zinc-400">{item.sender.name}</p>
              <p className="text-sm text-zinc-100">{item.content}</p>
            </div>
          ))
        )}
      </div>

      <div className="flex gap-2">
        <input
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Send a message"
          className="flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-zinc-500"
        />
        <button
          type="button"
          onClick={() => {
            if (!roomId || !message.trim()) {
              return;
            }

            sendMessage.mutate({ roomId, content: message });
          }}
          disabled={sendMessage.isPending || !roomId}
          className="rounded-md bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {sendMessage.isPending ? "Sending..." : "Send"}
        </button>
      </div>

      <div className="flex items-center justify-between text-xs text-zinc-400">
        <button
          type="button"
          disabled={
            !messagesQuery.hasNextPage || messagesQuery.isFetchingNextPage
          }
          onClick={() => void messagesQuery.fetchNextPage()}
          className="rounded-md border border-zinc-700 px-2 py-1 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {messagesQuery.isFetchingNextPage ? "Loading..." : "Load older"}
        </button>
        {bootstrap.error ? <span>{bootstrap.error.message}</span> : null}
      </div>
    </div>
  );
}
