import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "../styles/globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "WorkoutPR",
  description: "Track your workouts, sets and personal records.",
  applicationName: "WorkoutPR",
  // iOS "Add to Home Screen": open full screen with WorkoutPR as the name.
  // The "black" status bar keeps content below the notch without safe-area padding.
  appleWebApp: {
    capable: true,
    title: "WorkoutPR",
    statusBarStyle: "black",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#030712",
};


export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

