import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Resta in node_modules dell'immagine Docker: serve a scripts/apply-sql.mjs all'avvio.
  serverExternalPackages: ["mysql2"],
  images: {
    qualities: [75, 90, 100],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 2560, 3840],
  },
};

export default nextConfig;
