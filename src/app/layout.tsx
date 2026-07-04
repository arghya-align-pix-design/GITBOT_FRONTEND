import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GITBOT — GitHub Webhook Automation",
  description:
    "Connect your GitHub repositories and automate issue labeling, PR workflows, and Slack notifications with intelligent webhook rules.",
  keywords: ["GitHub", "webhook", "automation", "bot", "CI/CD"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
