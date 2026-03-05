# SSE + tRPC Realtime (High Level)

This project streams new chat messages with tRPC subscriptions over SSE.

## How It Works

1. A user sends a message via `sendMessage`.
2. The message is saved to Postgres.
3. A Postgres trigger sends a `NOTIFY` event on `chat_messages`.
4. The server-side PG listener receives that event.
5. The `chat.onMessage` tRPC subscription forwards it to connected clients over SSE.
6. The UI merges the incoming message into local state.

## Main Parts

- `src/server/api/routers/chat.ts`: chat query/mutation/subscription logic.
- `src/server/realtime/pg-listener.ts`: shared Postgres `LISTEN/NOTIFY` bridge.
- `prisma/migrations/20260305224419_chat_realtime/migration.sql`: DB trigger/function.
- `src/trpc/react.tsx`: routes subscriptions to SSE transport.
- `src/app/_components/chat.tsx`: subscribes and renders live updates.

## Important Behavior

- **Auth and membership checks** are enforced for reads, writes, and subscriptions.
- **Missed events can be replayed** using `lastEventId` cursor semantics.
- **UI dedupes by message id** to avoid duplicates from pagination + live stream overlap.

## If Realtime Stops Working

Check these first:

1. Subscription transport still uses SSE in `src/trpc/react.tsx`.
2. DB trigger/function still exists and notifies `chat_messages`.
3. PG listener is connected and not logging parse/connection errors.
4. User is a member of the room they are subscribing to.

Mental model: Postgres write is the source of truth, `NOTIFY` is the wake-up signal, and the tRPC subscription delivers canonical updates to the UI.
