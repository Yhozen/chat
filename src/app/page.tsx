import { ChatRoom } from "@/app/_components/chat";

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 py-10 text-zinc-100">
      <ChatRoom />
    </main>
  );
}
