import { describe, expect, it } from "vitest";

import { buildChatRows } from "./chat-view-model";

describe("buildChatRows", () => {
  it("groups consecutive messages and inserts date separators", () => {
    const rows = buildChatRows([
      {
        id: "0195f31a-70b2-7b5f-9d22-bb98d4f7e001",
        createdAt: new Date("2026-03-04T10:00:00.000Z"),
        content: "hello",
        sender: { id: "u1", name: "Ann" },
      },
      {
        id: "0195f31a-70b2-7b5f-9d22-bb98d4f7e002",
        createdAt: new Date("2026-03-04T10:01:00.000Z"),
        content: "follow up",
        sender: { id: "u1", name: "Ann" },
      },
      {
        id: "0195f31a-70b2-7b5f-9d22-bb98d4f7e003",
        createdAt: new Date("2026-03-05T09:00:00.000Z"),
        content: "new day",
        sender: { id: "u2", name: "Bob" },
      },
    ]);

    expect(rows.map((row) => row.kind)).toEqual([
      "date",
      "primary",
      "additional",
      "date",
      "primary",
    ]);
  });

  it("sorts by createdAt then id for stable ordering", () => {
    const rows = buildChatRows([
      {
        id: "0195f31a-70b2-7b5f-9d22-bb98d4f7e0b",
        createdAt: new Date("2026-03-04T10:00:00.000Z"),
        content: "later id",
        sender: { id: "u1", name: "Ann" },
      },
      {
        id: "0195f31a-70b2-7b5f-9d22-bb98d4f7e0a",
        createdAt: new Date("2026-03-04T10:00:00.000Z"),
        content: "earlier id",
        sender: { id: "u1", name: "Ann" },
      },
    ]);

    const messageRows = rows.filter((row) => row.kind !== "date");
    expect(messageRows.map((row) => row.id)).toEqual([
      "0195f31a-70b2-7b5f-9d22-bb98d4f7e0a",
      "0195f31a-70b2-7b5f-9d22-bb98d4f7e0b",
    ]);
  });
});
