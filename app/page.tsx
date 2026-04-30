// Landing page — the first page visitors see at the root URL "/".

import Link from "next/link";
import Image from "next/image";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8 bg-white">
      {/* Stacked logo — heart icon above wordmark */}
      <Image
        src="/stacked-logo.png"
        alt="Know by Heart"
        height={120}
        width={240}
        style={{ height: "120px", width: "auto" }}
        className="mix-blend-multiply"
        priority
      />

      <p className="max-w-md text-center text-gray-600">
        Track your daily symptoms, diet, sleep, stress, and exercise.
        Get AI-generated clinical summaries for your cardiology appointments.
      </p>

      {/* Primary call-to-action buttons */}
      <div className="flex gap-4">
        <Link
          href="/signup"
          className="rounded-lg bg-rose-600 px-6 py-3 text-white hover:bg-rose-700"
        >
          Get started
        </Link>
        <Link
          href="/login"
          className="rounded-lg border border-gray-300 px-6 py-3 hover:bg-gray-50"
        >
          Log in
        </Link>
      </div>
    </main>
  );
}
