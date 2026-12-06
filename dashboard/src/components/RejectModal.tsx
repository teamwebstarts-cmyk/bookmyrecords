"use client";

import { useEffect, useState } from "react";
import { Button, Field, Modal, Textarea } from "./ui";

const QUICK = ["Image is blurry / unreadable", "Wrong document uploaded", "Document is expired or outdated", "Please upload all pages"];

export function RejectModal({
  open,
  onClose,
  onReject,
  label,
}: {
  open: boolean;
  onClose: () => void;
  onReject: (reason: string) => void;
  label?: string;
}) {
  const [reason, setReason] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) setReason("");
  }, [open]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="Reject document"
      subtitle={label}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            variant="danger"
            disabled={!reason.trim()}
            onClick={() => {
              onReject(reason.trim());
              onClose();
            }}
          >
            Reject & notify client
          </Button>
        </>
      }
    >
      <Field label="Reason (shown to the client)" required>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What should the client fix?" />
      </Field>
      <div className="mt-3 flex flex-wrap gap-2">
        {QUICK.map((q) => (
          <button key={q} onClick={() => setReason(q)} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600 hover:bg-brand-50 hover:text-brand">
            {q}
          </button>
        ))}
      </div>
    </Modal>
  );
}
