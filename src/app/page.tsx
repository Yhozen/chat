import { ChatRoom } from "@/app/_components/chat";

export default function Home() {
  return (
    <main className="bg-background text-foreground flex min-h-screen items-center justify-center px-4 py-10">
      <ChatRoom />
    </main>
  );
}
