'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, LayoutDashboard, Loader2, Users } from 'lucide-react';
import { useAuth } from '@/lib/hooks/use-auth';
import { canReadClientDashboards } from '@/lib/firebase/roles';
import type { CriterionScore, ScorecardRecord } from '@/lib/firebase/types';
import { cn } from '@/lib/utils';

type ScorecardRow = ScorecardRecord & { pathTitle?: string };

function formatDuration(ms: number): string {
  if (!ms || ms < 0) return '—';
  const mins = Math.round(ms / 60_000);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function StatusBadge({ status }: { status: ScorecardRecord['status'] }) {
  const label =
    status === 'completed' ? 'Completado' : status === 'in_progress' ? 'En curso' : 'Sin empezar';
  return (
    <span
      className={cn(
        'inline-flex rounded-md px-2 py-0.5 text-xs font-medium',
        status === 'completed' && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        status === 'in_progress' && 'bg-amber-500/15 text-amber-800 dark:text-amber-200',
        status === 'not_started' && 'bg-muted text-muted-foreground',
      )}
    >
      {label}
    </span>
  );
}

function CriteriaList({ criteria }: { criteria: CriterionScore[] }) {
  if (!criteria?.length) return null;
  return (
    <ul className="mt-3 space-y-2">
      {criteria.map((c) => (
        <li key={c.criterion} className="text-sm">
          <div className="mb-1 flex justify-between gap-2">
            <span className="text-muted-foreground">{c.criterion}</span>
            <span className="font-medium tabular-nums">{c.score}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-foreground/70"
              style={{ width: `${Math.max(0, Math.min(100, c.score))}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function LearnerDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [rows, setRows] = useState<ScorecardRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const showTeam = Boolean(user?.clientId && canReadClientDashboards(user, user.clientId));

  useEffect(() => {
    if (authLoading || !user) return;
    let cancelled = false;
    setLoading(true);
    fetch('/api/dashboard/me', { credentials: 'same-origin' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || data.success === false) {
          throw new Error(data.error || `Error ${res.status}`);
        }
        if (!cancelled) {
          setRows((data.scorecards || []) as ScorecardRow[]);
          setSelectedId(data.scorecards?.[0]?.id ?? null);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  const selected = useMemo(
    () => rows.find((r) => r.id === selectedId) || rows[0] || null,
    [rows, selectedId],
  );

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 p-6">
        <p className="text-sm text-muted-foreground">Inicia sesión para ver tu progreso.</p>
        <Link href="/login" className="text-sm underline">
          Ir a login
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="border-b border-border px-4 py-4 md:px-8">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              Inicio
            </Link>
            <div className="flex items-center gap-2">
              <LayoutDashboard className="h-4 w-4" />
              <h1 className="text-lg font-semibold tracking-tight">Mi progreso</h1>
            </div>
          </div>
          {showTeam && (
            <Link
              href="/dashboard/team"
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted"
            >
              <Users className="h-4 w-4" />
              Equipo
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8 md:grid-cols-[240px_1fr] md:px-8">
        {error && (
          <p className="md:col-span-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
            {error}
          </p>
        )}

        {!rows.length && !error ? (
          <p className="md:col-span-2 text-sm text-muted-foreground">
            Aún no hay scorecards. Completa escenas o quizzes en una ruta asignada para ver datos
            acumulativos aquí.
          </p>
        ) : (
          <>
            <aside className="space-y-1">
              {rows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setSelectedId(row.id)}
                  className={cn(
                    'w-full rounded-md border px-3 py-2 text-left text-sm transition-colors',
                    selected?.id === row.id
                      ? 'border-foreground/30 bg-muted'
                      : 'border-transparent hover:bg-muted/60',
                  )}
                >
                  <div className="font-medium leading-snug">{row.pathTitle || row.pathId}</div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>{row.overallScore}%</span>
                    <StatusBadge status={row.status} />
                  </div>
                </button>
              ))}
            </aside>

            {selected && (
              <section className="rounded-lg border border-border p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold tracking-tight">
                      {selected.pathTitle || selected.pathId}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Actualizado{' '}
                      {selected.updatedAt
                        ? new Date(selected.updatedAt).toLocaleString()
                        : '—'}
                    </p>
                  </div>
                  <StatusBadge status={selected.status} />
                </div>

                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">Score</div>
                    <div className="mt-1 text-3xl font-semibold tabular-nums">
                      {selected.overallScore}
                      <span className="text-lg text-muted-foreground">%</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      Progreso
                    </div>
                    <div className="mt-1 text-3xl font-semibold tabular-nums">
                      {selected.progress}
                      <span className="text-lg text-muted-foreground">%</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">Tiempo</div>
                    <div className="mt-1 text-3xl font-semibold tabular-nums">
                      {formatDuration(selected.timeSpentMs)}
                    </div>
                  </div>
                </div>

                <div className="mt-2 text-xs text-muted-foreground">
                  {selected.occEventCount} eventos OCC
                  {selected.quizSummary
                    ? ` · Quiz ${selected.quizSummary.correct}/${selected.quizSummary.attempted}`
                    : ''}
                </div>

                <h3 className="mt-6 text-sm font-medium">Criterios</h3>
                <CriteriaList criteria={selected.criteria || []} />

                {!!selected.insights?.length && (
                  <>
                    <h3 className="mt-6 text-sm font-medium">Insights</h3>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                      {selected.insights.map((insight) => (
                        <li key={insight}>{insight}</li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
