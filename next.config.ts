import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* pdfkit must not be bundled: it reads its own AFM font data files at runtime */
  serverExternalPackages: ["pdfkit", "fontkit", "linebreak"],
  reactStrictMode: false,
};

export default nextConfig;
