"use client";

// Sidebar — left navigation for the patient dashboard.

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// ─── Inline SVG icons ──────────────────────────────────────────────────────────

function HomeIcon() {
  return (
    <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  );
}

function ActivityIcon() {
  return (
    <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </svg>
  );
}

function ClipboardIcon() {
  return (
    <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
      <line x1="12" y1="11" x2="12" y2="17" />
      <line x1="9" y1="14" x2="15" y2="14" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

// ─── Component ─────────────────────────────────────────────────────────────────

export default function Sidebar({ email, checkedInToday }: { email: string; checkedInToday: boolean }) {
  const pathname = usePathname();
  const router = useRouter();

  function isActive(href: string) {
    if (href === "/dashboard") return pathname === "/dashboard";
    return pathname === href || pathname.startsWith(href + "/");
  }

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  }

  return (
    <aside className="sticky top-0 hidden h-screen w-[220px] shrink-0 md:flex flex-col bg-white border-r border-gray-100 overflow-y-auto">

      {/* Logo */}
      <div className="px-4 pt-5 pb-4 border-b border-gray-100 flex justify-center">
        <Link href="/dashboard">
          <Image
            src="/stacked-logo.png"
            alt="Know by Heart"
            height={140}
            width={160}
            style={{ height: "140px", width: "85%" }}
            className="mix-blend-multiply mx-auto"
            priority
          />
        </Link>
      </div>

      {/* Main nav */}
      <nav className="flex-1 px-4 py-4 space-y-0.5">

        {/* Home */}
        <Link
          href="/dashboard"
          className={`flex items-center gap-2.5 rounded-lg px-4 py-3 text-lg transition-colors ${
            isActive("/dashboard")
              ? "bg-rose-50 text-rose-600 font-medium"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-50"
          }`}
        >
          <HomeIcon />
          Home
        </Link>

        {/* My Health */}
        <Link
          href="/dashboard/health"
          className={`flex items-center gap-2.5 rounded-lg px-4 py-3 text-lg transition-colors ${
            isActive("/dashboard/health")
              ? "bg-rose-50 text-rose-600 font-medium"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-50"
          }`}
        >
          <ActivityIcon />
          My Health
        </Link>

        {/* Check-in — shows a dot badge when the patient hasn't checked in today */}
        <Link
          href="/dashboard/checkin"
          className={`flex items-center gap-2.5 rounded-lg px-4 py-3 text-lg transition-colors mt-1 ${
            isActive("/dashboard/checkin")
              ? "bg-rose-50 text-rose-600 font-medium"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-50"
          }`}
        >
          <ClipboardIcon />
          Check-in
          {!checkedInToday && (
            <span className="ml-auto h-2 w-2 rounded-full bg-rose-500 shrink-0" />
          )}
        </Link>

        {/* Messages */}
        <Link
          href="/dashboard/messages"
          className={`flex items-center gap-2.5 rounded-lg px-4 py-3 text-lg transition-colors mt-1 ${
            isActive("/dashboard/messages")
              ? "bg-rose-50 text-rose-600 font-medium"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-50"
          }`}
        >
          <ChatIcon />
          Messages
        </Link>

        {/* Profile */}
        <Link
          href="/dashboard/profile"
          className={`flex items-center gap-2.5 rounded-lg px-4 py-3 text-lg transition-colors ${
            isActive("/dashboard/profile")
              ? "bg-rose-50 text-rose-600 font-medium"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-50"
          }`}
        >
          <UserIcon />
          Profile
        </Link>

      </nav>

      {/* Bottom: email + logout */}
      <div className="px-4 py-4 border-t border-gray-100 space-y-0.5">
        <div className="px-4 py-1.5">
          <p className="text-sm text-gray-400 truncate">{email}</p>
        </div>
        <button
          onClick={handleLogout}
          className="w-full text-left flex items-center gap-2.5 rounded-lg px-4 py-3 text-lg text-gray-500 hover:text-gray-900 hover:bg-gray-50 transition-colors"
        >
          Log out
        </button>
      </div>
    </aside>
  );
}
