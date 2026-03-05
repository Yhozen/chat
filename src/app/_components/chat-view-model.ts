export type ChatRowMessage = {
  id: string;
  createdAt: Date;
  content: string;
  sender: {
    id: string;
    name: string;
  };
};

export type ChatRow =
  | {
      kind: "date";
      id: string;
      timestamp: number;
    }
  | {
      kind: "primary" | "additional";
      id: string;
      timestamp: number;
      content: string;
      sender: {
        id: string;
        name: string;
      };
    };

export function buildChatRows(messages: ChatRowMessage[]): ChatRow[] {
  const sorted = [...messages].sort((a, b) => {
    const delta = a.createdAt.getTime() - b.createdAt.getTime();
    if (delta !== 0) {
      return delta;
    }

    if (a.id === b.id) {
      return 0;
    }

    return a.id < b.id ? -1 : 1;
  });

  const rows: ChatRow[] = [];
  let previousDay: string | null = null;
  let previousSenderId: string | null = null;

  for (const message of sorted) {
    const day = message.createdAt.toDateString();
    if (day !== previousDay) {
      rows.push({
        kind: "date",
        id: `date-${day}`,
        timestamp: message.createdAt.getTime(),
      });
      previousDay = day;
      previousSenderId = null;
    }

    rows.push({
      kind: previousSenderId === message.sender.id ? "additional" : "primary",
      id: message.id,
      timestamp: message.createdAt.getTime(),
      content: message.content,
      sender: message.sender,
    });

    previousSenderId = message.sender.id;
  }

  return rows;
}
