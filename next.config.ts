import type { NextConfig } from "next";

// D-029: the app is built as plain files for GitHub Pages. There is no server: the browser talks
// straight to Supabase, and the database's Row Level Security does all the access control.
// GitHub Pages serves the site under /<repo>/, so the Pages build sets NEXT_PUBLIC_BASE_PATH.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true, // /contacts/ → contacts/index.html, which GitHub Pages serves
  ...(basePath ? { basePath } : {}),
  images: { unoptimized: true },
  poweredByHeader: false,
};

export default nextConfig;
