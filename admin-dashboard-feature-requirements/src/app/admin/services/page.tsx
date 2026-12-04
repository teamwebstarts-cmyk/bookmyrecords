"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Copy, FileText, Layers, Pencil, Plus, Repeat, Trash2, Users } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Card, ConfirmModal, EmptyState, PageHeader, Pills, Toggle, useToast } from "@/components/ui";
import { AssignServiceModal } from "@/components/admin-modals";
import type { Category, Service } from "@/lib/types";
import { fileFields, inr } from "@/lib/utils";

const CATS: Category[] = ["Registration", "Accounting", "Taxation", "IPR", "Finance", "Advisory"];

export default function ServicesPage() {
  const { db, updateService, deleteService, duplicateService } = useStore();
  const router = useRouter();
  const toast = useToast();
  const [cat, setCat] = useState<"all" | Category>("all");
  const [del, setDel] = useState<Service | undefined>();
  const [assign, setAssign] = useState<string | undefined>();

  const list = db.services.filter((s) => cat === "all" || s.category === cat);

  return (
    <>
      <PageHeader
        title="Services"
        subtitle="Your service catalog. Each service owns its process steps, document form and compliance rules."
        actions={<Button onClick={() => router.push("/admin/services/new")}><Plus size={16} /> New service</Button>}
      />
      <div className="mb-5">
        <Pills value={cat} onChange={setCat} options={[{ id: "all", label: "All", count: db.services.length }, ...CATS.map((c) => ({ id: c, label: c, count: db.services.filter((s) => s.category === c).length }))]} />
      </div>
      {list.length === 0 ? (
        <Card><EmptyState icon={<Layers size={22} />} title="No services in this category" /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((s) => {
            const used = db.engagements.filter((e) => e.serviceId === s.id).length;
            return (
              <Card key={s.id} className={`flex flex-col p-5 ${s.active ? "" : "opacity-70"}`}>
                <div className="flex items-center justify-between">
                  <Badge tone="info">{s.category}</Badge>
                  {s.kind === "recurring" ? <Badge tone="purple"><Repeat size={11} /> Recurring</Badge> : <Badge>One-time</Badge>}
                </div>
                <Link href={`/admin/services/${s.id}`} className="mt-3 text-[15px] font-semibold text-ink hover:text-brand">{s.name}</Link>
                <p className="mt-1 line-clamp-2 flex-1 text-xs leading-relaxed text-slate-500">{s.description}</p>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs text-slate-500">
                  <div className="rounded-lg bg-surface py-2"><FileText size={14} className="mx-auto mb-1 text-brand" />{fileFields(s).length} docs</div>
                  <div className="rounded-lg bg-surface py-2"><Clock size={14} className="mx-auto mb-1 text-brand" />{s.tatDays} days</div>
                  <div className="rounded-lg bg-surface py-2"><Users size={14} className="mx-auto mb-1 text-brand" />{used} clients</div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-3">
                  <div className="text-sm"><span className="text-xs text-slate-400">Std. price </span><b>{inr(s.price)}</b></div>
                  <Toggle checked={s.active} onChange={(v) => { updateService(s.id, { active: v }); toast(v ? "Service activated" : "Service deactivated"); }} label={<span className="text-xs">{s.active ? "Active" : "Inactive"}</span>} />
                </div>
                <div className="mt-3 flex gap-1.5">
                  <Button size="sm" className="flex-1" variant="secondary" onClick={() => router.push(`/admin/services/${s.id}`)}><Pencil size={14} /> Edit</Button>
                  <Button size="sm" variant="secondary" disabled={!s.active} onClick={() => setAssign(s.id)} title="Assign to client">Assign</Button>
                  <Button size="sm" variant="ghost" title="Duplicate" onClick={() => { duplicateService(s.id); toast("Service duplicated (inactive)"); }}><Copy size={14} /></Button>
                  <Button size="sm" variant="ghost" title="Delete" className="hover:!text-red-600" onClick={() => setDel(s)}><Trash2 size={14} /></Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      <ConfirmModal
        open={!!del}
        onClose={() => setDel(undefined)}
        title="Delete service?"
        message={<>“{del?.name}” will be removed from the catalog. Services that are assigned to clients can&apos;t be deleted — deactivate them instead.</>}
        onConfirm={() => {
          if (!del) return;
          const r = deleteService(del.id);
          toast(r.ok ? "Service deleted" : r.error, r.ok ? "success" : "error");
        }}
      />
      <AssignServiceModal open={!!assign} onClose={() => setAssign(undefined)} serviceId={assign} onAssigned={(id) => router.push(`/admin/engagements/${id}`)} />
    </>
  );
}
