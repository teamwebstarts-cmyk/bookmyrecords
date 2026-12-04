"use client";

import { Phone } from "lucide-react";
import { useStore } from "@/lib/store";
import { Avatar, Card, PageHeader } from "@/components/ui";
import { ChatThread } from "@/components/shared";

export default function ClientMessages() {
  const { user } = useStore();
  if (!user) return null;
  return (
    <>
      <PageHeader title="Chat support" subtitle="Ask anything about your services — we usually reply within a few hours." actions={<a href="tel:+919669693315" className="inline-flex items-center gap-2 rounded-[10px] border border-line bg-white px-4 py-2.5 text-sm font-medium hover:bg-brand-50"><Phone size={16} /> Call advisor</a>} />
      <Card className="max-w-3xl p-4">
        <div className="mb-3 flex items-center gap-3 border-b border-line/70 pb-3">
          <Avatar name="Book My Records" />
          <div><p className="font-semibold">Book My Records Team</p><p className="text-xs text-emerald-600">● Online · Qualified CA & CS</p></div>
        </div>
        <ChatThread clientId={user.id} side="client" height="h-[420px]" />
      </Card>
    </>
  );
}
