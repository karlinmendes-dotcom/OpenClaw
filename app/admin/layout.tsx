import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser } from '@/lib/firebase/session';
import { canAccessAdmin } from '@/lib/firebase/roles';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin');
  if (!canAccessAdmin(user)) redirect('/');

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
              ← Multiversica
            </Link>
            <span className="text-sm font-semibold tracking-tight truncate">Administración</span>
          </div>
          <div className="text-xs text-muted-foreground truncate">
            {user.email} · {user.role}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
