"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Clock,
  Inbox,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Plug,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { LeadPulseLogo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import type { Business } from "@/types/database";

const NAV_ITEMS = [
  { href: "/app/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/app/leads", label: "Leads", icon: Users },
  { href: "/app/inbox", label: "Inbox", icon: Inbox },
  { href: "/app/follow-ups", label: "Follow-ups", icon: Clock },
  { href: "/app/payments/verification", label: "Payment Verification", icon: ShieldCheck },
  { href: "/app/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/app/campaign-studio", label: "Campaign Studio", icon: Megaphone },
  { href: "/app/integrations", label: "Integrations", icon: Plug },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  children,
  business,
  userEmail,
  unreadInboxCount = 0,
  dueFollowUpCount = 0,
}: {
  children: React.ReactNode;
  business: Business;
  userEmail?: string;
  unreadInboxCount?: number;
  dueFollowUpCount?: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (searchTerm.trim()) {
      router.push(`/app/leads?q=${encodeURIComponent(searchTerm.trim())}`);
    } else {
      router.push("/app/leads");
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-[#E4E7EC]">
      <div>
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#F2F4F7]">
          <Link href="/app/dashboard" onClick={() => setMobileOpen(false)}>
            <LeadPulseLogo showTagline />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7] lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-4 space-y-1 px-3">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const badgeCount =
              item.href === "/app/inbox"
                ? unreadInboxCount
                : item.href === "/app/follow-ups"
                ? dueFollowUpCount
                : 0;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-[#101828] text-white shadow-sm"
                    : "text-[#475467] hover:bg-[#F2F4F7] hover:text-[#101828]"
                )}
              >
                <span className="flex items-center gap-3">
                  <item.icon
                    className={cn("h-4 w-4", active ? "text-[#22D3EE]" : "text-[#667085]")}
                  />
                  {item.label}
                </span>
                {badgeCount > 0 && (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                      active ? "bg-[#14B8A6] text-white" : "bg-teal-50 text-teal-700"
                    )}
                  >
                    {badgeCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#F2F4F7] p-4">
        <div className="rounded-xl bg-[#F9FAFB] p-3 border border-[#E4E7EC]">
          <p className="text-xs font-semibold text-[#101828] truncate">{business.name}</p>
          <p className="text-[11px] text-[#667085] truncate">{business.industry}</p>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="mt-3 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#667085] hover:bg-[#F2F4F7] hover:text-[#101828] transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F8FB]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#101828]/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E4E7EC] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 flex-1">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-[#475467] hover:bg-[#F2F4F7] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form onSubmit={handleSearch} className="relative hidden sm:block w-full max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search leads by name, service, or city..."
                className="h-9 w-full rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] pl-9 pr-3 text-sm text-[#101828] placeholder:text-[#98A2B3] focus:border-[#14B8A6] focus:bg-white focus:outline-none"
              />
            </form>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/app/follow-ups"
              className="relative rounded-lg p-2 text-[#475467] hover:bg-[#F2F4F7]"
              title="Due follow-ups"
            >
              <Bell className="h-5 w-5" />
              {dueFollowUpCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500" />
              )}
            </Link>

            <div className="hidden md:flex items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] px-3 py-1.5">
              <span className="h-2 w-2 rounded-full bg-[#14B8A6]" />
              <span className="text-xs font-semibold text-[#101828]">{business.name}</span>
              <span className="text-[11px] text-[#667085]">({business.currency})</span>
            </div>

            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#101828] text-xs font-semibold text-white" title={userEmail}>
              {(userEmail?.[0] ?? "U").toUpperCase()}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
