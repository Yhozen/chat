"use client";

import Link from "next/link";
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";

import {
  ChatEvent,
  ChatEventAddon,
  ChatEventAvatar,
  ChatEventBody,
  ChatEventContent,
  ChatEventTime,
  ChatEventTitle,
} from "@/components/chat/chat-event";
import {
  ChatHeader,
  ChatHeaderAddon,
  ChatHeaderAvatar,
  ChatHeaderMain,
} from "@/components/chat/chat-header";
import { ChatMessages } from "@/components/chat/chat-messages";
import { Chat } from "@/components/chat/chat";
import {
  ChatToolbar,
  ChatToolbarAddon,
  ChatToolbarTextarea,
} from "@/components/chat/chat-toolbar";
import { Button } from "@/components/ui/button";
import { buildChatRows } from "@/app/_components/chat-view-model";
import { authClient } from "@/lib/auth/client";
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
  const { data: sessionData, isPending: isSessionPending } =
    authClient.useSession();
  const isAuthenticated = Boolean(sessionData?.session?.userId);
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
    if (!isAuthenticated) {
      return;
    }

    if (didBootstrap.current) {
      return;
    }

    didBootstrap.current = true;
    bootstrapMutate({ userName: sessionData?.user.name ?? "anonymous" });
  }, [bootstrapMutate, isAuthenticated, sessionData?.user.name]);

  const messagesQuery = api.chat.listMessages.useInfiniteQuery(
    {
      roomId: roomId ?? "00000000-0000-7000-8000-000000000000",
      limit: 50,
    },
    {
      enabled: Boolean(roomId) && isAuthenticated,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    },
  );

  api.chat.onMessage.useSubscription(
    {
      roomId: roomId ?? "00000000-0000-7000-8000-000000000000",
      lastEventId: null,
    },
    {
      enabled: Boolean(roomId) && isAuthenticated,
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

  const rows = useMemo(() => buildChatRows(allMessages), [allMessages]);

  const canLoadOlder =
    Boolean(messagesQuery.hasNextPage) && !messagesQuery.isFetchingNextPage;

  const send = () => {
    if (!roomId || !message.trim() || !isAuthenticated) {
      return;
    }

    sendMessage.mutate({ roomId, content: message });
  };

  const shouldBlockChat = isSessionPending || !isAuthenticated;

  return (
    <Chat className="bg-card h-[680px] w-full max-w-4xl rounded-xl border">
      <ChatHeader className="border-b">
        <ChatHeaderAddon>
          <ChatHeaderAvatar fallback="GR" />
        </ChatHeaderAddon>
        <ChatHeaderMain>
          <div className="grid gap-0.5">
            <p className="text-sm leading-none font-semibold">General room</p>
            <p className="text-muted-foreground text-xs">
              SSE + Postgres NOTIFY
            </p>
          </div>
        </ChatHeaderMain>
      </ChatHeader>

      {shouldBlockChat ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
          {isSessionPending ? (
            <p className="text-muted-foreground text-sm">Loading auth...</p>
          ) : (
            <>
              <p className="text-base font-medium">
                Sign in to access the chat.
              </p>
              <Link
                href="/auth/sign-in"
                className="text-primary text-sm underline underline-offset-4"
              >
                Go to authentication
              </Link>
            </>
          )}
        </div>
      ) : (
        <>
          <ChatMessages>
            {rows.length === 0 ? (
              <div className="text-muted-foreground p-4 text-sm">
                No messages yet.
              </div>
            ) : (
              [...rows].reverse().map((row) => {
                if (row.kind === "date") {
                  return (
                    <ChatEvent
                      key={row.id}
                      className="text-muted-foreground my-3 items-center gap-2"
                    >
                      <div className="bg-border h-px flex-1" />
                      <ChatEventTime
                        timestamp={row.timestamp}
                        format="longDate"
                        className="text-[11px]"
                      />
                      <div className="bg-border h-px flex-1" />
                    </ChatEvent>
                  );
                }

                if (row.kind === "additional") {
                  return (
                    <ChatEvent key={row.id} className="group hover:bg-muted/60">
                      <ChatEventAddon>
                        <ChatEventTime
                          timestamp={row.timestamp}
                          format="time"
                          className="invisible text-[10px] group-hover:visible"
                        />
                      </ChatEventAddon>
                      <ChatEventBody>
                        <ChatEventContent>{row.content}</ChatEventContent>
                      </ChatEventBody>
                    </ChatEvent>
                  );
                }

                const fallback = row.sender.name.slice(0, 2).toUpperCase();

                return (
                  <ChatEvent key={row.id} className="hover:bg-muted/60 py-1">
                    <ChatEventAddon>
                      <ChatEventAvatar fallback={fallback} />
                    </ChatEventAddon>
                    <ChatEventBody>
                      <ChatEventTitle>
                        <span className="font-medium">{row.sender.name}</span>
                        <ChatEventTime
                          timestamp={row.timestamp}
                          format="time"
                        />
                      </ChatEventTitle>
                      <ChatEventContent>{row.content}</ChatEventContent>
                    </ChatEventBody>
                  </ChatEvent>
                );
              })
            )}
          </ChatMessages>

          <ChatToolbar>
            <ChatToolbarAddon align="block-start" className="mb-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canLoadOlder}
                onClick={() => void messagesQuery.fetchNextPage()}
              >
                {messagesQuery.isFetchingNextPage ? "Loading..." : "Load older"}
              </Button>
              {bootstrap.error ? (
                <span className="text-destructive ml-2 text-xs">
                  {bootstrap.error.message}
                </span>
              ) : null}
            </ChatToolbarAddon>

            <ChatToolbarTextarea
              value={message}
              onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
                setMessage(event.target.value)
              }
              onSubmit={send}
              placeholder="Send a message"
              disabled={!roomId || sendMessage.isPending}
            />

            <ChatToolbarAddon align="inline-end">
              <Button
                type="button"
                size="sm"
                onClick={send}
                disabled={sendMessage.isPending || !roomId || !message.trim()}
              >
                {sendMessage.isPending ? "Sending..." : "Send"}
              </Button>
            </ChatToolbarAddon>
          </ChatToolbar>
        </>
      )}
    </Chat>
  );
}
