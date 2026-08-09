import { redirect } from 'next/navigation';

/** Legacy URL — marketing landing now lives at `/`. */
export default function MarketingPage() {
  redirect('/');
}
