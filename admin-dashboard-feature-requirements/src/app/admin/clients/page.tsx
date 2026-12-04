"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Plus, ShieldOff, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import { useStore } from "@/lib/store";
import { Avatar, Badge, Button, Card, ConfirmModal, EmptyState, PageHeader, Pills, SearchInput, Select, Table, Td, Th, useToast } from "@/components/ui";
import { ClientFormModal } from "@/components/admin-modals";
import type { Client } from "@/lib/types";
import { fmtDate, inr } from "@/lib/utils";

export default function ClientsPage() {
  const { db, updateClient, deleteClient } = useStore();
  const router = useRouter();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "paused" | "nosvc">("all");
  const [type, setType] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [edit, setEdit] = useState<Client | undefined>();
  const [del, setDel] = useState<Client | undefined>();

  const rows = useMemo(() => {
    return db.clients
      .map((c) => {
        const engs = db.engagements.filter((e) => e.clientId === c.id);
        const pays = db.payments.filter((p) => p.clientId === c.id);
        return {
          c,
          engs,
          balance: pays.filter((p) => p.status === "pending").reduce((n, p) => n + p.amount, 0),
        };
      })
      .filter(({ c, engs }) => {
        const s = q.toLowerCase();
        const hit = !s || [c.name, c.company, c.email, c.phone].some((v) => v.toLowerCase().includes(s));
        const st = status === "all" || (status === "active" && c.portalAccess) || (status === "paused" && !c.portalAccess) || (status === "nosvc" && engs.length === 0);
        return hit && st && (type === "all" || c.businessType === type);
      });
  }, [db, q, status, type]);

  const types = Array.from(new Set(db.clients.map((c) => c.businessType)));

  return (
    <>
      <PageHeader
        title="Clients"
        subtitle="Your CRM — everyone who has purchased a service."
        actions={<Button onClick={() => { setEdit(undefined); setFormOpen(true); }}><UserPlus size={16} /> Add client</Button>}
      />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 p-4">
          <Pills
            value={status}
            onChange={setStatus}
            options={[
              { id: "all", label: "All", count: db.clients.length },
              { id: "active", label: "Active", count: db.clients.filter((c) => c.portalAccess).length },
              { id: "paused", label: "Paused", count: db.clients.filter((c) => !c.portalAccess).length },
              { id: "nosvc", label: "No service yet" },
            ]}
          />
          <div className="flex flex-wrap gap-2">
            <Select value={type} onChange={(e) => setType(e.target.value)} className="!w-auto">
              <option value="all">All business types</option>
              {types.map((t) => <option key={t}>{t}</option>)}
            </Select>
            <SearchInput value={q} onChange={setQ} placeholder="Search name, company, email…" />
          </div>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={<Users size={22} />} title="No clients found" text="Try changing filters or add a new client." action={<Button onClick={() => setFormOpen(true)}><Plus size={16} /> Add client</Button>} />
        ) : (
          <Table>
            <thead>
              <tr><Th>Client</Th><Th>Contact</Th><Th>Services</Th><Th>Balance</Th><Th>Access</Th><Th className="text-right">Actions</Th></tr>
            </thead>
            <tbody>
              {rows.map(({ c, engs, balance }) => (
                <tr key={c.id} className="cursor-pointer hover:bg-surface/70" onClick={() => router.push(`/admin/clients/${c.id}`)}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <Avatar name={c.name} />
                      <div>
                        <Link href={`/admin/clients/${c.id}`} className="font-semibold text-ink hover:text-brand" onClick={(e) => e.stopPropagation()}>{c.name}</Link>
                        <p className="text-xs text-slate-500">{c.company} · {c.city}</p>
                      </div>
                    </div>
                  </Td>
                  <Td><p className="text-sm">{c.email}</p><p className="text-xs text-slate-500">{c.phone}</p></Td>
                  <Td>
                    {engs.length ? <Badge tone="info">{engs.length} service{engs.length > 1 ? "s" : ""}</Badge> : <span className="text-xs text-slate-400">None</span>}
                    <p className="mt-1 text-[11px] text-slate-400">Since {fmtDate(c.createdAt)}</p>
                  </Td>
                  <Td>{balance ? <span className="font-semibold text-amber-600">{inr(balance)}</span> : <span className="text-slate-400">—</span>}</Td>
                  <Td>{c.portalAccess ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Paused</Badge>}</Td>
                  <Td className="text-right" >
                    <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                      <Button size="sm" variant="ghost" title="Edit" onClick={() => { setEdit(c); setFormOpen(true); }}><Pencil size={15} /></Button>
                      <Button size="sm" variant="ghost" title={c.portalAccess ? "Pause access" : "Resume access"} onClick={() => { updateClient(c.id, { portalAccess: !c.portalAccess }); toast(c.portalAccess ? "Portal access paused" : "Portal access resumed"); }}>
                        {c.portalAccess ? <ShieldOff size={15} /> : <ShieldCheck size={15} />}
                      </Button>
                      <Button size="sm" variant="ghost" title="Delete" className="hover:!text-red-600" onClick={() => setDel(c)}><Trash2 size={15} /></Button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <ClientFormModal open={formOpen} onClose={() => setFormOpen(false)} client={edit} onSaved={(id, isNew) => isNew && router.push(`/admin/clients/${id}`)} />
      <ConfirmModal
        open={!!del}
        onClose={() => setDel(undefined)}
        title="Delete client?"
        message={
          del && (
            <>
              <b>{del.name}</b> will be removed along with{" "}
              <b>{db.engagements.filter((e) => e.clientId === del.id).length}</b> service(s),{" "}
              <b>{db.payments.filter((p) => p.clientId === del.id).length}</b> payment record(s), their documents, filings and chat. This can&apos;t be undone.
            </>
          )
        }
        onConfirm={() => { if (del) { deleteClient(del.id); toast("Client deleted"); } }}
      />
    </>
  );
}
