"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCheck, Eye, FileCheck2, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { Button, Card, EmptyState, FileChip, Modal, PageHeader, Pills, SearchInput, Table, Td, Th, useToast } from "@/components/ui";
import { DocBadge } from "@/components/shared";
import { RejectModal } from "@/components/RejectModal";
import { fmtDateTime } from "@/lib/utils";

export default function DocumentsPage() {
  const { db, reviewFile } = useStore();
  const toast = useToast();
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [rej, setRej] = useState<{ eid: string; fid: string; label: string } | null>(null);
  const [prev, setPrev] = useState<{ name: string; label: string } | null>(null);

  const rows = useMemo(
    () =>
      db.engagements.flatMap((e) => {
        const s = db.services.find((x) => x.id === e.serviceId);
        const c = db.clients.find((x) => x.id === e.clientId);
        return Object.entries(e.files).map(([fid, file]) => ({
          key: `${e.id}|${fid}`,
          e, s, c, fid, file,
          label: s?.fields.find((f) => f.id === fid)?.label ?? "Document",
        }));
      }).filter((r) => (filter === "all" || r.file.status === filter) && (!q || `${r.c?.name} ${r.s?.name} ${r.label}`.toLowerCase().includes(q.toLowerCase())))
        .sort((a, b) => b.file.at.localeCompare(a.file.at)),
    [db, filter, q],
  );
  const count = (st: string) => db.engagements.reduce((n, e) => n + Object.values(e.files).filter((f) => f.status === st).length, 0);

  const bulk = () => {
    sel.forEach((k) => { const [eid, fid] = k.split("|"); reviewFile(eid, fid, "approved"); });
    toast(`${sel.length} document(s) approved`);
    setSel([]);
  };

  return (
    <>
      <PageHeader title="Documents" subtitle="Review queue for everything clients and partners upload." actions={sel.length > 0 && <Button onClick={bulk}><CheckCheck size={16} /> Approve selected ({sel.length})</Button>} />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 p-4">
          <Pills value={filter} onChange={(v) => { setFilter(v); setSel([]); }} options={[
            { id: "pending", label: "Pending review", count: count("pending") },
            { id: "approved", label: "Approved", count: count("approved") },
            { id: "rejected", label: "Rejected", count: count("rejected") },
            { id: "all", label: "All" },
          ]} />
          <SearchInput value={q} onChange={setQ} placeholder="Search client or document…" />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={<FileCheck2 size={22} />} title={filter === "pending" ? "Review queue is empty" : "No documents found"} text="New client uploads will show up here." />
        ) : (
          <Table>
            <thead><tr><Th className="w-8">{filter === "pending" && ""}</Th><Th>Document</Th><Th>Client</Th><Th>Uploaded</Th><Th>Status</Th><Th className="text-right">Actions</Th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="hover:bg-surface/60">
                  <Td>{r.file.status === "pending" && <input type="checkbox" className="h-4 w-4 accent-[#0b5ed7]" checked={sel.includes(r.key)} onChange={(e) => setSel(e.target.checked ? [...sel, r.key] : sel.filter((x) => x !== r.key))} />}</Td>
                  <Td>
                    <p className="font-medium">{r.label}</p>
                    <div className="mt-1"><FileChip name={r.file.name} sizeKb={r.file.sizeKb} /></div>
                  </Td>
                  <Td><Link href={`/admin/engagements/${r.e.id}`} className="font-medium hover:text-brand">{r.c?.name}</Link><p className="text-xs text-slate-500">{r.s?.name}</p></Td>
                  <Td className="text-xs text-slate-500">{fmtDateTime(r.file.at)}<br />by {r.file.by}</Td>
                  <Td><DocBadge status={r.file.status} />{r.file.note && <p className="mt-1 max-w-[180px] text-[11px] text-red-600">{r.file.note}</p>}</Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1.5">
                      <Button size="sm" variant="ghost" title="Preview" onClick={() => setPrev({ name: r.file.name, label: r.label })}><Eye size={15} /></Button>
                      {r.file.status !== "approved" && <Button size="sm" variant="secondary" onClick={() => { reviewFile(r.e.id, r.fid, "approved"); toast("Approved"); }}>Approve</Button>}
                      {r.file.status !== "rejected" && <Button size="sm" variant="danger" onClick={() => setRej({ eid: r.e.id, fid: r.fid, label: `${r.label} · ${r.c?.name}` })}><X size={14} /></Button>}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <RejectModal open={!!rej} onClose={() => setRej(null)} label={rej?.label} onReject={(r) => { if (rej) { reviewFile(rej.eid, rej.fid, "rejected", r); toast("Rejected — client notified"); } }} />
      <Modal open={!!prev} onClose={() => setPrev(null)} title={prev?.label ?? ""} subtitle={prev?.name} size="md">
        <div className="grid h-72 place-items-center rounded-xl border border-dashed border-line bg-surface text-sm text-slate-500">
          <div className="text-center"><Eye size={28} className="mx-auto mb-2 text-brand" />Document preview (mock in prototype)</div>
        </div>
      </Modal>
    </>
  );
}
