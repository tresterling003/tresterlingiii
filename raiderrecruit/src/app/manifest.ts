import type { MetadataRoute } from "next";

/** Lets players and coaches add RaiderRecruit to their home screen like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RaiderRecruit",
    short_name: "RaiderRecruit",
    description: "Free recruiting tools for Sunnyvale High School football.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0a1a33",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
