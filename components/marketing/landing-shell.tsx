'use client';

import { Sora } from 'next/font/google';
import { AriadnaLanding } from '@/components/marketing/ariadna-landing';
import '@/app/marketing/marketing.css';

const sora = Sora({
  subsets: ['latin'],
  variable: '--font-mk-body',
  weight: ['400', '500', '600', '700'],
});

/** Public marketing surface (used as `/` for signed-out visitors). */
export function MarketingLandingShell() {
  return (
    <div className={`mk-root ${sora.variable}`}>
      <AriadnaLanding />
    </div>
  );
}
