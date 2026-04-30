import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // Removed-from-nav pages redirect to their new logical homes
      { source: "/dashboard/entries",      destination: "/dashboard/health",   permanent: false },
      { source: "/dashboard/trends",       destination: "/dashboard/health",   permanent: false },
      { source: "/dashboard/analysis",     destination: "/dashboard/health",   permanent: false },
      { source: "/dashboard/report",       destination: "/dashboard/health",   permanent: false },
      { source: "/dashboard/careteam",     destination: "/dashboard/messages",                    permanent: false },
      { source: "/dashboard/medications",  destination: "/dashboard/profile?tab=health",        permanent: false },
      { source: "/dashboard/appointments", destination: "/dashboard/profile?tab=appointments",   permanent: false },
      { source: "/dashboard/wearables",    destination: "/dashboard/profile?tab=wearables",      permanent: false },
    ];
  },
};

export default nextConfig;
