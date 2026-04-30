"use client";

// PatientTabNav — sticky header for the provider's individual patient view.
// Uses usePathname to determine the active tab so the active style
// updates on navigation without a full page reload.

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function PatientTabNav({
  patientId,
  patientName,
}: {
  patientId: string;
  patientName: string;
}) {
  const pathname = usePathname();
  const base = `/provider/patients/${patientId}`;

  const tabs = [
    { label: "Patient",   href: `${base}/patient`   },
    { label: "Analytics", href: `${base}/analytics` },
    { label: "Calendar",  href: `${base}/calendar`  },
  ];

  return (
    <div>
      {/* Patient name */}
      <div className="flex items-center gap-3">
        <Link
          href="/provider"
          className="text-base text-gray-400 hover:text-gray-600 transition-colors shrink-0"
          aria-label="Back to all patients"
        >
          ←
        </Link>
        <h1 className="text-xl font-bold text-gray-900 truncate">{patientName}</h1>
      </div>

      {/* Tab links */}
      <nav className="flex gap-1 mt-3">
        {tabs.map((tab) => {
          // A tab is active if the path starts with its href (handles sub-routes)
          const active = pathname.startsWith(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`rounded-full px-4 py-1.5 text-base font-medium transition-colors ${
                active
                  ? "bg-rose-500 text-white"
                  : "text-gray-500 hover:text-gray-800 hover:bg-gray-100"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
