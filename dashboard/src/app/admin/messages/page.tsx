"use client";

import { useMemo, useState } from "react";
import { MessageSquare } from "lucide-react";
import { useStore } from "@/lib/store";
import { Avatar, Card, EmptyState, PageHeader, SearchInput } from "@/components/ui";
import { ChatThread } from "@/components/shared";
import { cn, timeAgo } from "@/lib/utils";

export default function MessagesPage() {
  const { db } = useStore();
  const [q, setQ] = useState("");
  const threads = useMemo(
    () =>
      db.clients
        .map((c) => {
          const msgs = db.messages.filter((m) => m.clientId === c.id);
          return { c, last: msgs[msgs.length - 1], unread: msgs.filter((m) => !m.readByAdmin).length };
        })
        .filter((t) => !q || t.c.name.toLowerCase().includes(q.toLowerCase()) || t.c.company.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => (b.last?.at ?? "").localeCompare(a.last?.at ?? "")),
    [db, q],
  );
  const [sel, setSel] = useState<string>("c1");
  const client = db.clients.find((c) => c.id === sel);

  return (
    <>
      <PageHeader title="Messages" subtitle="Chat support — one thread per client." />
      <Card className="grid overflow-hidden lg:grid-cols-[320px_1fr]">
        <div className="border-b border-line lg:border-b-0 lg:border-r">
          <div className="p-3"><SearchInput value={q} onChange={setQ} placeholder="Search clients…" /></div>
          <div className="max-h-[560px] overflow-y-auto scroll-thin">
            {threads.map(({ c, last, unread }) => (
              <button key={c.id} onClick={() => setSel(c.id)} className={cn("flex w-full items-center gap-3 border-t border-line/60 px-4 py-3 text-left transition hover:bg-surface", sel === c.id && "bg-brand-50")}>
                <Avatar name={c.name} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-ink">{c.name}</p>
                    {last && <span className="shrink-0 text-[11px] text-slate-400">{timeAgo(last.at)}</span>}
                  </div>
                  <p className="truncate text-xs text-slate-500">{last ? last.text : "No messages yet"}</p>
                </div>
                {unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-[11px] font-bold text-navy">{unread}</span>}
              </button>
            ))}
          </div>
        </div>
        <div className="p-4">
          {client ? (
            <>
              <div className="mb-3 flex items-center gap-3">
                <Avatar name={client.name} />
                <div><p className="font-semibold">{client.name}</p><p className="text-xs text-slate-500">{client.company} · {client.phone}</p></div>
              </div>
              <ChatThread clientId={client.id} side="admin" />
            </>
          ) : <EmptyState icon={<MessageSquare size={22} />} title="Select a conversation" />}
        </div>
      </Card>
    </>
  );
}
