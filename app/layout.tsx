import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "../styles/globals.css";
import BottomTabBar from "@/components/ui/BottomTabBar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Only used through Tailwind's font-mono, which no page uses yet, so don't
// preload it on every page view.
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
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
  // Lets the page reach the screen edges; the bottom tab bar pads itself by
  // the home-indicator safe area.
  viewportFit: "cover",
};


export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}>
        {children}
        <BottomTabBar />
      </body>
    </html>
  );
}

