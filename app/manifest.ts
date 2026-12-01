import type { MetadataRoute } from "next";

// Web app manifest: lets phones install WorkoutPR to the home screen and open
// it full screen. Colours match the app's dark background (Tailwind gray-950).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "WorkoutPR",
    short_name: "WorkoutPR",
    description: "Track your workouts, sets and personal records.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#030712",
    theme_color: "#030712",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
