"use client";

// ProviderSidebar — left navigation for the provider portal.
// Replaces the top navbar with a fixed 220px sidebar.

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// ─── Inline SVG icons ──────────────────────────────────────────────────────────

function UsersIcon() {
  return (
    <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 00-3-3.87" />
      <path d="M16 3.13a4 4 0 010 7.75" />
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

// ─── Nav links config ──────────────────────────────────────────────────────────

const NAV_LINKS = [
  { href: "/provider",          label: "Patients",   Icon: UsersIcon, exact: true },
  { href: "/provider/messages", label: "Messages",   Icon: ChatIcon,  exact: false },
  { href: "/provider/profile",  label: "My Profile", Icon: UserIcon,  exact: false },
];

// ─── Component ─────────────────────────────────────────────────────────────────

export default function ProviderSidebar({ name }: { name: string }) {
  const pathname = usePathname();
  const router = useRouter();

  function isActive(href: string, exact: boolean) {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(href + "/");
  }

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  }

  return (
    <aside className="sticky top-0 hidden h-screen w-[220px] shrink-0 md:flex flex-col bg-white border-r border-gray-100 overflow-y-auto">

      {/* Logo + Provider label */}
      <div className="px-4 pt-5 pb-4 border-b border-gray-100 flex flex-col items-center">
        <Link href="/provider">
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
        <span className="mt-1.5 text-[11px] font-medium text-gray-400 tracking-wide uppercase">
          Provider
        </span>
      </div>

      {/* Main nav */}
      <nav className="flex-1 px-4 py-4 space-y-0.5">
        {NAV_LINKS.map(({ href, label, Icon, exact }) => {
          const active = isActive(href, exact);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-2.5 rounded-lg px-4 py-3 text-lg transition-colors ${
                active
                  ? "bg-rose-50 text-rose-600 font-medium"
                  : "text-gray-500 hover:text-gray-900 hover:bg-gray-50"
              }`}
            >
              <Icon />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Bottom: name + logout */}
      <div className="px-4 py-4 border-t border-gray-100 space-y-0.5">
        <div className="px-4 py-1.5">
          <p className="text-sm text-gray-400 truncate">{name}</p>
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
