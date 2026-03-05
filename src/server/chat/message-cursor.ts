type MessageSortKey = {
  id: string;
};

export function encodeMessageCursor(input: MessageSortKey): string {
  return input.id;
}

export function decodeMessageCursor(cursor: string): MessageSortKey {
  return { id: cursor };
}

export function compareMessageSort(
  a: MessageSortKey,
  b: MessageSortKey,
): number {
  if (a.id === b.id) {
    return 0;
  }

  return a.id > b.id ? -1 : 1;
}
