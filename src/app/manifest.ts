import type { MetadataRoute } from "next";

// Makes VoxHire installable on phones (and ready to wrap as an Android app for Google Play).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VoxHire: AI recruiting for SMEs",
    short_name: "VoxHire",
    description: "Hire and get hired by just saying it. AI agents write job posts, resumes and offers.",
    id: "/",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f5f7f8",
    theme_color: "#0f766e",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
