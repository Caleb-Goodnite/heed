import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "heed — sermon notes",
    short_name: "heed",
    description: "A quiet notebook for sermon notes.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#EBE4D8",
    theme_color: "#EBE4D8",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
