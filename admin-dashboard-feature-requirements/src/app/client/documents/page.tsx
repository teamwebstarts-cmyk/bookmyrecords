"use client";

import Link from "next/link";
import { FileText } from "lucide-react";
import { useStore } from "@/lib/store";
import { Card, EmptyState, FileChip, PageHeader } from "@/components/ui";
import { DocBadge } from "@/components/shared";
import { fmtDate } from "@/lib/utils";

export default function ClientDocuments() {
  const { db, user } = useStore();
  const engs = db.engagements.filter((e) => e.clientId === user?.id);
  const groups = engs
    .map((e) => {
      const s = db.services.find((x) => x.id === e.serviceId);
      const files = (s?.fields ?? []).filter((f) => f.type === "file" && e.files[f.id]).map((f) => ({ f, file: e.files[f.id] }));
      return { e, s, files };
    })
    .filter((g) => g.files.length);

  return (
    <>
      <PageHeader title="Documents" subtitle="Everything you've shared with us, grouped by service." />
      {groups.length === 0 ? (
        <Card><EmptyState icon={<FileText size={22} />} title="No documents yet" text="Upload documents from your service pages and they will be listed here." /></Card>
      ) : (
        <div className="space-y-5">
          {groups.map(({ e, s, files }) => (
            <Card key={e.id}>
              <div className="flex items-center justify-between border-b border-line/70 px-5 py-3">
                <p className="font-semibold">{s?.name}</p>
                <Link href={`/client/services/${e.id}`} className="text-xs font-semibold text-brand hover:underline">Open service</Link>
              </div>
              <div className="divide-y divide-line/70">
                {files.map(({ f, file }) => (
                  <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <div>
                      <p className="text-sm font-medium">{f.label}</p>
                      <div className="mt-1 flex items-center gap-2"><FileChip name={file.name} sizeKb={file.sizeKb} /><span className="text-xs text-slate-400">{fmtDate(file.at)}</span></div>
                      {file.status === "rejected" && file.note && <p className="mt-1 text-xs font-medium text-red-600">{file.note}</p>}
                    </div>
                    <DocBadge status={file.status} />
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
