"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BriefcaseBusiness,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  FileText,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Users,
  UsersRound,
  Wallet,
  X,
  ListChecks,
  Layers,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { Avatar } from "./ui";
import { cn, compStatus } from "@/lib/utils";
import type { Role } from "@/lib/types";

interface Item {
  href: string;
  label: string;
  icon: ReactNode;
  badge?: number;
  exact?: boolean;
}

export function Shell({ role, children }: { role: Role; children: ReactNode }) {
  const { user, db, logout, resetDemo } = useStore();
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (!user || user.role !== role) router.replace("/portal");
  }, [user, role, router]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(false);
  }, [path]);

  if (!user || user.role !== role) return null;

  const pendingDocs = db.engagements.reduce(
    (n, e) => n + Object.values(e.files).filter((f) => f.status === "pending").length,
    0,
  );
  const unreadAdmin = db.messages.filter((m) => !m.readByAdmin).length;
  const overdue = db.compliance.filter((c) => compStatus(c) === "overdue").length;
  const unreadClient = db.messages.filter((m) => m.clientId === user.id && !m.readByClient).length;
  const myOpenTasks = db.tasks.filter((t) => t.partnerId === user.id && t.status !== "done").length;

  const nav: Record<Role, Item[]> = {
    admin: [
      { href: "/admin", label: "Dashboard", icon: <LayoutDashboard size={18} />, exact: true },
      { href: "/admin/clients", label: "Clients", icon: <Users size={18} /> },
      { href: "/admin/services", label: "Services", icon: <Layers size={18} /> },
      { href: "/admin/engagements", label: "Engagements", icon: <BriefcaseBusiness size={18} /> },
      { href: "/admin/documents", label: "Documents", icon: <FileCheck2 size={18} />, badge: pendingDocs },
      { href: "/admin/ai-reports", label: "AI Reports", icon: <Sparkles size={18} /> },
      { href: "/admin/compliance", label: "Compliance", icon: <CalendarClock size={18} />, badge: overdue },
      { href: "/admin/payments", label: "Payments", icon: <Wallet size={18} /> },
      { href: "/admin/team", label: "Team", icon: <UsersRound size={18} /> },
      { href: "/admin/messages", label: "Messages", icon: <MessageSquare size={18} />, badge: unreadAdmin },
    ],
    client: [
      { href: "/client", label: "My services", icon: <Home size={18} />, exact: true },
      { href: "/client/compliance", label: "Compliance", icon: <CalendarClock size={18} /> },
      { href: "/client/documents", label: "Documents", icon: <FileText size={18} /> },
      { href: "/client/messages", label: "Chat support", icon: <MessageSquare size={18} />, badge: unreadClient },
    ],
    partner: [{ href: "/partner", label: "My tasks", icon: <ListChecks size={18} />, badge: myOpenTasks }],
  };
  const items = nav[role];
  const roleLabel = { admin: "Admin Portal", client: "Client Portal", partner: "Partner Portal" }[role];

  const renderSidebar = (isMobile = false) => {
    const isCompact = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col bg-navy text-white">
        <div
          className={cn(
            "flex items-center border-b border-white/10 py-4",
            isCompact ? "justify-center px-2" : "justify-between px-4",
          )}
        >
          <div className={cn("flex items-center gap-3 min-w-0", isCompact && "justify-center")}>
            <span className="font-display grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold text-base font-bold text-navy">
              B
            </span>
            {!isCompact && (
              <div className="min-w-0 leading-tight">
                <div className="font-display truncate text-base">Book My Records</div>
                <div className="text-[10px] uppercase tracking-widest text-cyan">{roleLabel}</div>
              </div>
            )}
          </div>
          {isMobile ? (
            <button
              onClick={() => setOpen(false)}
              aria-label="Close menu"
              className="rounded-lg p-1.5 text-blue-100/70 hover:bg-white/10 hover:text-white"
            >
              <X size={18} />
            </button>
          ) : (
            !isCompact && (
              <button
                onClick={() => setCollapsed(true)}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="rounded-lg p-1.5 text-blue-100/70 hover:bg-white/10 hover:text-white"
              >
                <ChevronLeft size={16} />
              </button>
            )
          )}
        </div>

        {isCompact && (
          <div className="flex justify-center border-b border-white/10 py-2">
            <button
              onClick={() => setCollapsed(false)}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="rounded-lg p-1.5 text-blue-100/70 hover:bg-white/10 hover:text-white"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}

        <nav className="scroll-thin flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
          {items.map((it) => {
            const active = it.exact ? path === it.href : path.startsWith(it.href);
            return (
              <Link
                key={it.href}
                href={it.href}
                title={isCompact ? it.label : undefined}
                className={cn(
                  "group relative flex items-center rounded-xl py-2.5 text-sm font-medium transition",
                  isCompact ? "justify-center px-2" : "gap-3 px-3.5",
                  active ? "bg-white/10 text-white" : "text-blue-100/70 hover:bg-white/5 hover:text-white",
                )}
              >
                {active && <span className="absolute left-0 top-2 h-[calc(100%-16px)] w-1 rounded-r bg-gold" />}
                <span className={active ? "text-gold" : ""}>{it.icon}</span>
                {!isCompact && <span className="truncate">{it.label}</span>}
                {!!it.badge && !isCompact && (
                  <span className="ml-auto grid min-w-5 place-items-center rounded-full bg-gold px-1.5 text-[11px] font-bold text-navy">
                    {it.badge}
                  </span>
                )}
                {!!it.badge && isCompact && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-gold" />
                )}
              </Link>
            );
          })}
        </nav>

        {role === "admin" && !isCompact && (
          <div className="mx-3 mb-3 rounded-xl bg-white/5 p-3 text-xs text-blue-100/70">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-white">
              <ShieldCheck size={14} className="text-mint" /> Live Server Backend
            </div>
            Synced &amp; persisted on server storage.
            <button
              onClick={() => {
                if (confirm("Reset server database to default seed data?")) resetDemo();
              }}
              className="mt-2 flex items-center gap-1.5 font-semibold text-gold hover:underline"
            >
              <RotateCcw size={12} /> Reset server data
            </button>
          </div>
        )}

        <div
          className={cn(
            "flex items-center border-t border-white/10 py-3.5",
            isCompact ? "flex-col gap-2 px-2" : "gap-3 px-4",
          )}
        >
          <Avatar name={user.name} size={34} />
          {!isCompact && (
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-sm font-semibold">{user.name}</div>
              <div className="truncate text-[11px] text-blue-100/60">{user.email}</div>
            </div>
          )}
          <button
            onClick={() => {
              logout();
              router.replace("/portal");
            }}
            title="Log out"
            aria-label="Log out"
            className="rounded-lg p-2 text-blue-100/70 hover:bg-white/10 hover:text-white"
          >
            <LogOut size={17} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-surface">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden transition-all duration-200 lg:block",
          collapsed ? "w-20" : "w-64",
        )}
      >
        {renderSidebar(false)}
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="animate-fade absolute inset-0 bg-navy/60" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64 shadow-2xl">{renderSidebar(true)}</div>
        </div>
      )}

      <div className={cn("transition-all duration-200", collapsed ? "lg:pl-20" : "lg:pl-64")}>
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-white/80 px-4 py-3 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button
              className="rounded-lg p-2 hover:bg-slate-100 lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand">
              {roleLabel}
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm text-slate-500">
            {role === "client" && (
              <a href="tel:+919669693315" className="hidden font-medium text-brand sm:block">
                Helpline +91 96696 93315
              </a>
            )}
            <Bell size={18} className="text-slate-400" />
          </div>
        </header>
        <main className="mx-auto max-w-[1280px] px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
