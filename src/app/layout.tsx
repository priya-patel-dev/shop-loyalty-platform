import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Shop Loyalty Points Platform',
  description:
    'Multi-shop loyalty points web platform with personal QR codes, per-shop point wallets, camera scanning, and OTP-verified rewards.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f4f7f6] text-[#10211d]">{children}</body>
    </html>
  );
}
