import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import './globals.css';
import { themeInitializationScript } from '../lib/theme';

export const metadata: Metadata = {
  title: 'COLLAB / ONE',
  description: '商家与达人之间的商业合作平台',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitializationScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
