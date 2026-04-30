"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const NAV_LINKS = [
  { href: "/dashboard/checkin",      label: "Check-in"     },
  { href: "/dashboard/entries",      label: "Entries"      },
  { href: "/dashboard/trends",       label: "Trends"       },
  { href: "/dashboard/medications",  label: "Medications"  },
  { href: "/dashboard/appointments", label: "Appointments" },
  { href: "/dashboard/report",       label: "Report"       },
  { href: "/dashboard/careteam",     label: "Care Team"    },
  { href: "/dashboard/messages",     label: "Messages"     },
];

export default function Navbar({ email }: { email: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  }

  function isActive(href: string) {
    return pathname === href || pathname.startsWith(href + "/");
  }

  return (
    <header className="border-b border-gray-100 bg-white sticky top-0 z-10">
      <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">

        {/* Logo — links to dashboard home */}
        <Link href="/dashboard" className="shrink-0">
          <Image
            src="/horizontal-logo.png"
            alt="Know by Heart"
            height={32}
            width={160}
            priority
          />
        </Link>

        {/* Desktop nav — hidden on small screens */}
        <nav className="hidden md:flex items-center gap-3">
          {NAV_LINKS.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={`text-[13px] transition-colors ${
                isActive(href)
                  ? "text-rose-600 font-medium"
                  : "text-gray-500 hover:text-gray-900"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>

        {/* Right side */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Email — only visible on large screens */}
          <span className="hidden lg:block text-sm text-gray-400 max-w-[140px] truncate">
            {email}
          </span>
          {/* Log out — desktop only; also appears in the mobile menu */}
          <button
            onClick={handleLogout}
            className="hidden md:block rounded-lg border border-gray-200 px-4 py-1.5 text-sm font-medium text-gray-600 hover:border-gray-300 hover:text-gray-900 transition-colors"
          >
            Log out
          </button>
          {/* Hamburger — mobile only */}
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="md:hidden rounded-lg p-2 text-gray-500 hover:bg-gray-100 transition-colors"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
          >
            {menuOpen ? (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile dropdown — full nav + email + log out */}
      {menuOpen && (
        <div className="md:hidden border-t border-gray-100 bg-white px-4 pb-4 pt-2 space-y-0.5">
          {NAV_LINKS.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setMenuOpen(false)}
              className={`block rounded-lg px-4 py-3 text-base transition-colors ${
                isActive(href)
                  ? "bg-rose-50 text-rose-600 font-medium"
                  : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              {label}
            </Link>
          ))}
          <div className="flex items-center justify-between border-t border-gray-100 pt-3 mt-2">
            <span className="text-sm text-gray-400 truncate max-w-[180px]">{email}</span>
            <button
              onClick={handleLogout}
              className="rounded-lg border border-gray-200 px-4 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors"
            >
              Log out
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
