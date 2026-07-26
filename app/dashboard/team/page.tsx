'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, Users } from 'lucide-react';
import { useAuth } from '@/lib/hooks/use-auth';
import { canReadClientDashboards } from '@/lib/firebase/roles';
import type { CriterionScore, GroupRecord, ScorecardRecord } from '@/lib/firebase/types';
import { cn } from '@/lib/utils';

type TeamRow = ScorecardRecord & {
  pathTitle?: string;
  userEmail?: string;
  userDisplayName?: string | null;
};

function formatDuration(ms: number): string {
  if (!ms || ms < 0) return '—';
  const mins = Math.round(ms / 60_000);
  if (mins < 60) return `${mins}m`;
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

export default function TeamDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [rows, setRows] = useState<TeamRow[]>([]);
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [groupId, setGroupId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<TeamRow | null>(null);

  const clientId = user?.clientId || '';
  const allowed = Boolean(clientId && canReadClientDashboards(user, clientId));

  useEffect(() => {
    if (authLoading || !user || !allowed) return;
    let cancelled = false;
    fetch(`/api/admin/groups?clientId=${encodeURIComponent(clientId)}`, {
      credentials: 'same-origin',
    })
      .then(async (res) => {
        const data = await res.json();
        if (res.ok && data.success !== false && !cancelled) {
          setGroups((data.groups || []) as GroupRecord[]);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, allowed, clientId]);

  useEffect(() => {
    if (authLoading || !user || !allowed) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams({ clientId });
    if (groupId) qs.set('groupId', groupId);
    fetch(`/api/dashboard/team?${qs}`, { credentials: 'same-origin' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || data.success === false) {
          throw new Error(data.error || `Error ${res.status}`);
        }
        if (!cancelled) {
          const next = (data.scorecards || []) as TeamRow[];
          setRows(next);
          setSelected((prev) => next.find((r) => r.id === prev?.id) || next[0] || null);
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
  }, [authLoading, user, allowed, clientId, groupId]);

  const summary = useMemo(() => {
    if (!rows.length) return { avgScore: 0, avgProgress: 0, completed: 0 };
    const avgScore = Math.round(rows.reduce((s, r) => s + r.overallScore, 0) / rows.length);
    const avgProgress = Math.round(rows.reduce((s, r) => s + r.progress, 0) / rows.length);
    const completed = rows.filter((r) => r.status === 'completed').length;
    return { avgScore, avgProgress, completed };
  }, [rows]);

  if (authLoading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (!user || !allowed) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 p-6">
        <p className="text-sm text-muted-foreground">
          Necesitas rol manager o superior en un cliente para ver el dashboard de equipo.
        </p>
        <Link href="/dashboard" className="text-sm underline">
          Ir a mi progreso
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="border-b border-border px-4 py-4 md:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              Mi progreso
            </Link>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              <h1 className="text-lg font-semibold tracking-tight">Dashboard de equipo</h1>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Grupo</span>
            <select
              className="rounded-md border border-border bg-background px-2 py-1.5 text-sm"
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
            >
              <option value="">Todos</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 md:px-8">
        {error && (
          <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
            {error}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-border p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Score medio</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{summary.avgScore}%</div>
          </div>
          <div className="rounded-lg border border-border p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">
              Progreso medio
            </div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{summary.avgProgress}%</div>
          </div>
          <div className="rounded-lg border border-border p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Completados</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">
              {summary.completed}/{rows.length}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-12 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : !rows.length ? (
          <p className="text-sm text-muted-foreground">
            No hay scorecards todavía para este cliente/grupo.
          </p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Learner</th>
                    <th className="px-3 py-2 font-medium">Ruta</th>
                    <th className="px-3 py-2 font-medium">Progreso</th>
                    <th className="px-3 py-2 font-medium">Score</th>
                    <th className="px-3 py-2 font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr
                      key={row.id}
                      className={cn(
                        'cursor-pointer border-b border-border/70 hover:bg-muted/40',
                        selected?.id === row.id && 'bg-muted/60',
                      )}
                      onClick={() => setSelected(row)}
                    >
                      <td className="px-3 py-2">
                        <div className="font-medium">
                          {row.userDisplayName || row.userEmail || row.uid.slice(0, 8)}
                        </div>
                        {row.userEmail && row.userDisplayName ? (
                          <div className="text-xs text-muted-foreground">{row.userEmail}</div>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">{row.pathTitle || row.pathId}</td>
                      <td className="px-3 py-2 tabular-nums">{row.progress}%</td>
                      <td className="px-3 py-2 tabular-nums">{row.overallScore}%</td>
                      <td className="px-3 py-2">
                        <StatusBadge status={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selected && (
              <section className="rounded-lg border border-border p-5">
                <h2 className="text-lg font-semibold tracking-tight">
                  {selected.userDisplayName || selected.userEmail || selected.uid}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {selected.pathTitle || selected.pathId}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-xs text-muted-foreground">Score</div>
                    <div className="text-xl font-semibold tabular-nums">{selected.overallScore}%</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Progreso</div>
                    <div className="text-xl font-semibold tabular-nums">{selected.progress}%</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Tiempo</div>
                    <div className="font-medium tabular-nums">
                      {formatDuration(selected.timeSpentMs)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">OCC</div>
                    <div className="font-medium tabular-nums">{selected.occEventCount}</div>
                  </div>
                </div>

                <h3 className="mt-5 text-sm font-medium">Criterios</h3>
                <ul className="mt-2 space-y-2">
                  {(selected.criteria || []).map((c: CriterionScore) => (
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

                {!!selected.insights?.length && (
                  <>
                    <h3 className="mt-5 text-sm font-medium">Insights</h3>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                      {selected.insights.map((insight) => (
                        <li key={insight}>{insight}</li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
