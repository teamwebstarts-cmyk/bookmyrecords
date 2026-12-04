"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CircleDot, Copy, Send } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Input, useToast } from "./ui";
import type { ComplianceItem, Engagement, Payment, Service, TimelineEvent } from "@/lib/types";
import {
  COMP_STATUS,
  DOC_STATUS,
  ENG_STATUS,
  cn,
  compStatus,
  fmtDate,
  fmtDateTime,
  inr,
  timeAgo,
} from "@/lib/utils";

export function EngBadge({ status, client }: { status: Engagement["status"]; client?: boolean }) {
  const m = ENG_STATUS[status];
  return <Badge tone={m.tone}>{client ? m.client : m.label}</Badge>;
}
export function CompBadge({ item }: { item: ComplianceItem }) {
  const s = compStatus(item);
  return <Badge tone={COMP_STATUS[s].tone}>{COMP_STATUS[s].label}</Badge>;
}
export function DocBadge({ status }: { status?: "pending" | "approved" | "rejected" }) {
  const m = DOC_STATUS[status ?? "none"];
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

export function DueChip({ dueOn, filed }: { dueOn: string; filed?: boolean }) {
  if (filed) return <span className="text-xs text-slate-500">Filed</span>;
  const days = Math.round((new Date(dueOn + "T12:00:00").getTime() - Date.now()) / 86400000);
  const txt = days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? "Due today" : `in ${days}d`;
  return (
    <span className={cn("text-xs font-semibold", days < 0 ? "text-red-600" : days <= 7 ? "text-amber-600" : "text-slate-500")}>
      {txt}
    </span>
  );
}

/** Vertical stepper that shows the service process. */
export function ProcessStepper({ service, engagement }: { service: Service; engagement: Engagement }) {
  const done = engagement.status === "completed";
  return (
    <ol className="space-y-0">
      {service.process.map((p, i) => {
        const state = done || i < engagement.stage ? "done" : i === engagement.stage ? "current" : "todo";
        return (
          <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
            {i < service.process.length - 1 && (
              <span className={cn("absolute left-[13px] top-7 h-[calc(100%-20px)] w-0.5", state === "done" ? "bg-brand" : "bg-line")} />
            )}
            <span
              className={cn(
                "z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold",
                state === "done" && "bg-brand text-white",
                state === "current" && "bg-gold text-navy ring-4 ring-gold/25",
                state === "todo" && "bg-slate-100 text-slate-400",
              )}
            >
              {state === "done" ? <Check size={14} /> : state === "current" ? <CircleDot size={14} /> : i + 1}
            </span>
            <div className="pt-0.5">
              <p className={cn("text-sm font-medium", state === "todo" ? "text-slate-400" : "text-ink")}>{p}</p>
              {state === "current" && <p className="text-xs text-amber-600">Current step</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function Timeline({ events }: { events: TimelineEvent[] }) {
  const list = [...events].reverse();
  if (!list.length) return <p className="text-sm text-slate-500">No activity yet.</p>;
  return (
    <ul className="space-y-4">
      {list.map((e) => (
        <li key={e.id} className="flex gap-3">
          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand ring-4 ring-brand-50" />
          <div>
            <p className="text-sm text-ink">{e.text}</p>
            <p className="text-xs text-slate-500">
              {e.actor} · {fmtDateTime(e.at)}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function PaymentRow({
  p,
  actions,
}: {
  p: Payment;
  actions?: React.ReactNode;
}) {
  const toast = useToast();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3">
      <div>
        <div className="font-semibold text-ink">{inr(p.amount)}</div>
        <div className="text-xs text-slate-500">
          {p.method} · {p.status === "paid" ? `Paid ${fmtDate(p.paidOn)}${p.ref ? ` · ${p.ref}` : ""}` : "Awaiting payment"}
        </div>
        {p.note && <div className="text-xs text-slate-400">{p.note}</div>}
      </div>
      <div className="flex items-center gap-2">
        <Badge tone={p.status === "paid" ? "success" : "warning"}>{p.status === "paid" ? "Paid" : "Pending"}</Badge>
        {p.status === "pending" && p.link && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              navigator.clipboard?.writeText(p.link!);
              toast("Payment link copied");
            }}
          >
            <Copy size={14} /> Link
          </Button>
        )}
        {actions}
      </div>
    </div>
  );
}

export function ChatThread({
  clientId,
  side,
  height = "h-[460px]",
}: {
  clientId: string;
  side: "admin" | "client";
  height?: string;
}) {
  const { db, sendMessage, markThreadRead } = useStore();
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const msgs = db.messages.filter((m) => m.clientId === clientId);
  const unread = msgs.filter((m) => (side === "admin" ? !m.readByAdmin : !m.readByClient)).length;

  useEffect(() => {
    if (unread) markThreadRead(clientId, side);
  }, [unread, clientId, side, markThreadRead]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs.length, clientId]);

  const send = () => {
    if (!text.trim()) return;
    sendMessage(clientId, side, text.trim());
    setText("");
  };
  return (
    <div className="flex flex-col">
      <div className={cn("flex-1 space-y-3 overflow-y-auto rounded-xl bg-surface p-4 scroll-thin", height)}>
        {msgs.length === 0 && <p className="py-10 text-center text-sm text-slate-500">No messages yet. Say hello 👋</p>}
        {msgs.map((m) => {
          const mine = m.from === side;
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[78%] rounded-2xl px-4 py-2.5 text-sm shadow-sm", mine ? "rounded-br-sm bg-brand text-white" : "rounded-bl-sm bg-white text-ink ring-1 ring-line")}>
                <p className="whitespace-pre-wrap">{m.text}</p>
                <p className={cn("mt-1 text-[10.5px]", mine ? "text-white/70" : "text-slate-400")}>
                  {m.sender} · {timeAgo(m.at)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <div className="mt-3 flex gap-2">
        <Input
          value={text}
          placeholder="Type your message…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
        />
        <Button onClick={send} disabled={!text.trim()}>
          <Send size={16} /> Send
        </Button>
      </div>
    </div>
  );
}
