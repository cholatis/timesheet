import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  experimental: {
    // Excel plan uploads go through a server action.
    serverActions: { bodySizeLimit: "6mb" },
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com", pathname: "/**" },
    ],
  },
}

export default nextConfig
