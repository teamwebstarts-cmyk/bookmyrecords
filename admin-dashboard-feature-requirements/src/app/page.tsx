"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  LockKeyhole,
  MessageCircle,
  Phone,
  Radar,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { Button, Field, Input } from "@/components/ui";
import type { Role } from "@/lib/types";

const HOME: Record<Role, string> = { admin: "/admin", client: "/client", partner: "/partner" };
const DEMO_CODE = "123456";

export default function LoginPage() {
  const { session, lookupEmail, login } = useStore();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [found, setFound] = useState<ReturnType<typeof lookupEmail>>(null);

  useEffect(() => {
    if (session) router.replace(HOME[session.role]);
  }, [session, router]);

  const sendCode = (e: string) => {
    setError("");
    setNotFound(false);
    const u = lookupEmail(e);
    if (!u) {
      setNotFound(true);
      return;
    }
    if (u.blocked) {
      setError(u.blocked);
      return;
    }
    setFound(u);
    setStep("code");
  };

  const verify = () => {
    if (code.trim() !== DEMO_CODE) {
      setError("Incorrect code. For this demo use 123456.");
      return;
    }
    if (found) {
      login(found.role, found.userId);
      router.replace(HOME[found.role]);
    }
  };

  const demo: { label: string; email: string; hint: string }[] = [
    { label: "Admin", email: "admin@bmr.demo", hint: "Saket Rathore" },
    { label: "Client", email: "aarti@bmr.demo", hint: "Aarti Jethania · 3 services" },
    { label: "Partner", email: "priya@bmr.demo", hint: "Priya Mehta · CA" },
  ];

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel */}
      <div
        className="relative hidden flex-col justify-between overflow-hidden bg-[#071d4b] p-12 text-white lg:flex"
        style={{
          backgroundColor: "#071d4b",
          backgroundImage:
            "radial-gradient(rgba(255, 255, 255, 0.12) 1px, transparent 1px), radial-gradient(120% 140% at 0% 0%, #1d54c9 0%, #0b3a99 42%, #071d4b 100%)",
          backgroundSize: "18px 18px, 100% 100%",
        }}
      >
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-cyan/20 blur-3xl" />
        <div className="absolute -bottom-32 left-10 h-96 w-96 rounded-full bg-gold/10 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="font-display grid h-11 w-11 place-items-center rounded-xl bg-gold text-xl text-navy">B</span>
          <span className="font-display text-2xl">Book My Records</span>
        </div>
        <div className="relative max-w-lg">
          <span className="mb-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold ring-1 ring-white/20">
            <Sparkles size={14} className="text-gold" /> Secure client portal
          </span>
          <h1 className="text-5xl leading-[1.1]">
            Your business records, <span className="text-gold">one secure place.</span>
          </h1>
          <p className="mt-5 text-base leading-relaxed text-blue-100/80">
            Track every registration, filing and document with your expert CA &amp; CS team — without chasing WhatsApp
            chats.
          </p>
          <ul className="mt-8 space-y-3.5 text-sm">
            {[
              [ShieldCheck, "DPDP-aligned data protection"],
              [Radar, "Live status on every service you purchase"],
              [BadgeCheck, "Qualified CA & CS team reviewing each step"],
            ].map(([Icon, t]) => {
              const I = Icon as typeof ShieldCheck;
              return (
                <li key={t as string} className="flex items-center gap-3">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/10"><I size={16} className="text-mint" /></span>
                  {t as string}
                </li>
              );
            })}
          </ul>
        </div>
        <div className="relative flex gap-8 text-sm text-blue-100/80">
          {[["500+", "Happy clients"], ["15+", "Years experience"], ["98%", "Satisfaction"]].map(([n, l]) => (
            <div key={l}>
              <div className="font-display text-3xl text-white">{n}</div>
              {l}
            </div>
          ))}
        </div>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-white p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="font-display grid h-10 w-10 place-items-center rounded-xl bg-gold text-lg text-navy">B</span>
            <span className="font-display text-xl text-navy">Book My Records</span>
          </div>
          <h2 className="text-4xl text-navy">Welcome back</h2>
          <p className="mt-2 text-sm text-slate-500">
            {step === "email"
              ? "Sign in with the email your advisor registered for you."
              : `We sent a 6-digit code to ${email}.`}
          </p>

          {step === "email" ? (
            <form
              className="mt-8 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                sendCode(email);
              }}
            >
              <Field label="Registered email" required>
                <Input type="email" required autoFocus placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              {notFound && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <p className="font-semibold">This portal is only for Book My Records clients.</p>
                  <p className="mt-1 text-amber-800">
                    We couldn&apos;t find this email. If you have purchased a service, ask your advisor to add you.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a href="tel:+919669693315" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 font-medium ring-1 ring-amber-200"><Phone size={14} /> Call advisor</a>
                    <a href="https://wa.me/919669693315" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 font-medium ring-1 ring-amber-200"><MessageCircle size={14} /> WhatsApp</a>
                  </div>
                </div>
              )}
              <Button type="submit" className="w-full">Send login code <ArrowRight size={16} /></Button>
            </form>
          ) : (
            <form
              className="mt-8 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                verify();
              }}
            >
              <Field label="Verification code" required help="Demo code: 123456">
                <Input inputMode="numeric" maxLength={6} autoFocus placeholder="••••••" value={code} onChange={(e) => setCode(e.target.value)} className="text-center text-lg tracking-[0.5em]" />
              </Field>
              {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              <Button type="submit" className="w-full"><LockKeyhole size={16} /> Verify & sign in</Button>
              <button type="button" className="w-full text-center text-sm text-slate-500 hover:text-brand" onClick={() => { setStep("email"); setCode(""); setError(""); }}>
                Use a different email
              </button>
            </form>
          )}

          <div className="mt-10 rounded-2xl border border-dashed border-line bg-surface p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Sparkles size={13} className="text-gold-deep" /> Prototype demo access
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {demo.map((d) => (
                <button
                  key={d.label}
                  onClick={() => {
                    setEmail(d.email);
                    setStep("email");
                    setError("");
                    sendCode(d.email);
                    setCode(DEMO_CODE);
                  }}
                  className="rounded-xl bg-white p-3 text-left ring-1 ring-line transition hover:ring-brand"
                >
                  <div className="text-sm font-semibold text-navy">{d.label}</div>
                  <div className="mt-0.5 text-[11px] leading-snug text-slate-500">{d.hint}</div>
                </button>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-slate-400">No sign-up: access is created by the admin after a service is purchased.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
