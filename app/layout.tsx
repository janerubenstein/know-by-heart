// Root layout — wraps every page in the app.
// Sets the HTML lang attribute, loads Tailwind base styles via globals.css,
// and defines the shared <head> metadata.

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Know by Heart",
  description: "Daily symptom logging for heart disease patients",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-white text-gray-900 antialiased">{children}</body>
    </html>
  );
}
