import { describe, expect, it } from "vitest";

import {
  compareMessageSort,
  decodeMessageCursor,
  encodeMessageCursor,
} from "@/server/chat/message-cursor";

describe("message cursor", () => {
  it("encodes and decodes uuidv7 ids", () => {
    const id = "0194f2f8-f4f7-7cc4-a4b2-3e8f8f6e2d58";

    const encoded = encodeMessageCursor({ id });
    const decoded = decodeMessageCursor(encoded);

    expect(encoded).toBe(id);
    expect(decoded.id).toBe(id);
  });

  it("sorts by id descending", () => {
    const older = { id: "0194f2f8-f4f7-7cc4-a4b2-3e8f8f6e2d58" };
    const newer = { id: "0194f2f8-f4f7-7cc4-a4b2-3e8f8f6e2d59" };

    expect(compareMessageSort(newer, older)).toBeLessThan(0);
    expect(compareMessageSort(older, newer)).toBeGreaterThan(0);
  });
});
