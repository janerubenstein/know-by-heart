"use client";

// ProviderNavbar — navigation header for the provider portal.

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ProviderNavbar({ name }: { name: string }) {
  const pathname = usePathname();
  const router = useRouter();

  const links = [
    { href: "/provider",          label: "Patients"   },
    { href: "/provider/messages", label: "Messages"   },
    { href: "/provider/profile",  label: "My Profile" },
  ];

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  }

  return (
    <header className="sticky top-0 z-10 border-b border-gray-100 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">

        {/* Logo + Provider badge */}
        <Link href="/provider" className="flex items-center gap-2 shrink-0">
          <Image
            src="/horizontal-logo.png"
            alt="Know by Heart"
            height={32}
            width={160}
            priority
          />
          <span className="text-sm font-medium text-gray-400 bg-gray-100 rounded-full px-2 py-0.5">
            Provider
          </span>
        </Link>

        {/* Nav links */}
        <nav className="flex items-center gap-1">
          {links.map(({ href, label }) => {
            const active =
              href === "/provider"
                ? pathname === "/provider"
                : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`rounded-lg px-4 py-1.5 text-base font-medium transition-colors ${
                  active
                    ? "bg-rose-50 text-rose-600"
                    : "text-gray-500 hover:text-gray-900 hover:bg-gray-50"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        {/* Right side */}
        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden lg:block text-sm text-gray-400 truncate max-w-[160px]">
            {name}
          </span>
          <button
            onClick={handleLogout}
            className="rounded-lg border border-gray-200 px-4 py-1.5 text-sm text-gray-500 hover:bg-gray-50 transition-colors"
          >
            Log out
          </button>
        </div>
      </div>
    </header>
  );
}
