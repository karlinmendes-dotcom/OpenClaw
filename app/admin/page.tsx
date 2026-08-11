'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/lib/hooks/use-auth';
import { isPlatformAdmin } from '@/lib/firebase/roles';
import type {
  ClientRecord,
  GroupRecord,
  LearningPathRecord,
  PathAssignmentRecord,
  UserRecord,
  UserRole,
} from '@/lib/firebase/types';
import { LEARNING_CONTEXT_MAX_CHARS } from '@/lib/firebase/types';
import type { StageListItem } from '@/lib/utils/stage-storage';
import { listStages, loadStageData } from '@/lib/utils/stage-storage';
import type { Scene, Stage } from '@/lib/types/stage';
import { useExportClassroom } from '@/lib/export/use-export-classroom';
import { prepareClassroomPublishPayload } from '@/lib/export/prepare-classroom-publish';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { BrandDnaPanel } from '@/components/generation/brand-dna-panel';
import type { BrandProfile } from '@/lib/types/brand';

type Tab = 'clients' | 'groups' | 'users' | 'paths' | 'assignments';

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const data = await res.json();
  if (!res.ok || data.success === false) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<Tab>('clients');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [paths, setPaths] = useState<LearningPathRecord[]>([]);
  const [assignments, setAssignments] = useState<PathAssignmentRecord[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('');

  const platform = isPlatformAdmin(user);

  const refresh = useCallback(async () => {
    setError(null);
    const clientList = await api<{ clients: ClientRecord[] }>('/api/admin/clients');
    setClients(clientList.clients);
    const clientId =
      selectedClientId ||
      clientList.clients[0]?.id ||
      (user?.clientId ?? '');
    if (clientId && clientId !== selectedClientId) setSelectedClientId(clientId);

    const pathList = await api<{ paths: LearningPathRecord[] }>('/api/admin/paths');
    setPaths(pathList.paths);

    if (platform) {
      const userList = await api<{ users: UserRecord[] }>('/api/admin/users');
      setUsers(userList.users);
    }

    if (clientId) {
      const [g, a] = await Promise.all([
        api<{ groups: GroupRecord[] }>(`/api/admin/groups?clientId=${clientId}`),
        api<{ assignments: PathAssignmentRecord[] }>(
          `/api/admin/assignments?clientId=${clientId}`,
        ),
      ]);
      setGroups(g.groups);
      setAssignments(a.assignments);
      if (!platform) {
        const userList = await api<{ users: UserRecord[] }>(
          `/api/admin/users?clientId=${clientId}`,
        );
        setUsers(userList.users);
      }
    }
  }, [platform, selectedClientId, user?.clientId]);

  useEffect(() => {
    if (authLoading || !user) return;
    void refresh().catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [authLoading, user, refresh]);

  const tabs = useMemo(
    () =>
      (
        [
          { id: 'clients' as const, label: 'Clientes', show: platform || Boolean(user?.clientId) },
          { id: 'groups' as const, label: 'Grupos', show: true },
          { id: 'users' as const, label: 'Usuarios', show: true },
          { id: 'paths' as const, label: 'Rutas', show: true },
          { id: 'assignments' as const, label: 'Asignaciones', show: true },
        ] as const
      ).filter((t) => t.show),
    [platform, user?.clientId],
  );

  if (authLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-[family-name:var(--font-mv-display)] text-2xl tracking-tight">
            Panel de administración
          </h1>
          <a
            href="/dashboard/team"
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Dashboard de equipo
          </a>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          Clientes, grupos, rutas de aprendizaje y asignaciones. La configuración de modelos de IA
          también vive aquí (en Settings, solo visible para admins).
        </p>
      </div>

      {clients.length > 0 && tab !== 'clients' && tab !== 'paths' && (
        <div className="flex items-center gap-3">
          <Label className="text-xs text-muted-foreground">Cliente</Label>
          <select
            className="h-9 rounded-lg border border-border bg-background px-3 text-sm"
            value={selectedClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
            disabled={!platform}
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'px-3 py-1.5 text-sm rounded-lg transition-colors',
              tab === t.id
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      {tab === 'clients' && (platform || clients.length > 0) && (
        <ClientsPanel
          clients={
            platform
              ? clients
              : clients.filter((c) => c.id === selectedClientId || c.id === user?.clientId)
          }
          busy={busy}
          canCreate={platform}
          onCreate={async (name) => {
            setBusy(true);
            try {
              await api('/api/admin/clients', {
                method: 'POST',
                body: JSON.stringify({ name }),
              });
              await refresh();
            } finally {
              setBusy(false);
            }
          }}
          onUpdate={async (payload) => {
            setBusy(true);
            try {
              await api('/api/admin/clients', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
              await refresh();
              toast.success('Fuente de conocimiento actualizada');
            } catch (e) {
              toast.error(e instanceof Error ? e.message : 'Error al actualizar');
            } finally {
              setBusy(false);
            }
          }}
        />
      )}

      {tab === 'groups' && (
        <GroupsPanel
          groups={groups}
          clientId={selectedClientId}
          busy={busy}
          onCreate={async (name) => {
            if (!selectedClientId) return;
            setBusy(true);
            try {
              await api('/api/admin/groups', {
                method: 'POST',
                body: JSON.stringify({ clientId: selectedClientId, name }),
              });
              await refresh();
            } finally {
              setBusy(false);
            }
          }}
        />
      )}

      {tab === 'users' && (
        <UsersPanel
          users={users}
          clients={clients}
          groups={groups}
          platform={platform}
          defaultClientId={selectedClientId}
          busy={busy}
          onCreate={async (payload) => {
            setBusy(true);
            setError(null);
            try {
              await api('/api/admin/users', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
              await refresh();
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
              throw e;
            } finally {
              setBusy(false);
            }
          }}
          onUpdate={async (uid, patch) => {
            setBusy(true);
            try {
              await api('/api/admin/users', {
                method: 'PATCH',
                body: JSON.stringify({ uid, ...patch }),
              });
              await refresh();
            } finally {
              setBusy(false);
            }
          }}
        />
      )}

      {tab === 'paths' && (
        <PathsPanel
          paths={paths}
          busy={busy}
          onPublish={async (payload) => {
            setBusy(true);
            setError(null);
            try {
              const result = await api<{ packagePath?: string; assetCount?: number }>(
                '/api/admin/paths/publish',
                {
                  method: 'POST',
                  body: JSON.stringify(payload),
                },
              );
              await refresh();
              const assetCount =
                typeof payload.preUploadedAssetCount === 'number'
                  ? payload.preUploadedAssetCount
                  : result.assetCount;
              const assetsNote =
                typeof assetCount === 'number' && assetCount > 0
                  ? ` · ${assetCount} archivos de media`
                  : '';
              toast.success(
                result.packagePath
                  ? `Ruta publicada en Firebase Storage${assetsNote}`
                  : 'Ruta publicada (Storage no disponible; solo disco local)',
              );
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
              toast.error(e instanceof Error ? e.message : 'Error al publicar');
              throw e;
            } finally {
              setBusy(false);
            }
          }}
          onSave={async (payload) => {
            setBusy(true);
            setError(null);
            try {
              await api('/api/admin/paths', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
              await refresh();
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
              throw e;
            } finally {
              setBusy(false);
            }
          }}
          onDelete={async (id) => {
            setBusy(true);
            setError(null);
            try {
              await api(`/api/admin/paths?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
              await refresh();
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(false);
            }
          }}
        />
      )}

      {tab === 'assignments' && (
        <AssignmentsPanel
          assignments={assignments}
          paths={paths}
          groups={groups}
          users={users}
          clientId={selectedClientId}
          busy={busy}
          onCreate={async (payload) => {
            setBusy(true);
            try {
              await api('/api/admin/assignments', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
              await refresh();
            } finally {
              setBusy(false);
            }
          }}
          onDelete={async (id) => {
            setBusy(true);
            try {
              await api(`/api/admin/assignments?id=${id}`, { method: 'DELETE' });
              await refresh();
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
    </div>
  );
}

function ClientsPanel({
  clients,
  busy,
  canCreate = true,
  onCreate,
  onUpdate,
}: {
  clients: ClientRecord[];
  busy: boolean;
  canCreate?: boolean;
  onCreate: (name: string) => Promise<void>;
  onUpdate: (payload: {
    id: string;
    knowledgeSource: NonNullable<ClientRecord['knowledgeSource']>;
  }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [ksType, setKsType] = useState<'none' | 'http' | 'gcs'>('none');
  const [ksEndpoint, setKsEndpoint] = useState('');
  const [ksPrefix, setKsPrefix] = useState('');
  const [ksLabel, setKsLabel] = useState('');

  return (
    <section className="space-y-4">
      {canCreate && (
        <form
          className="flex flex-wrap gap-2 items-end"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            void onCreate(name.trim()).then(() => setName(''));
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="client-name">Nuevo cliente</Label>
            <Input
              id="client-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Acme Corp"
            />
          </div>
          <Button type="submit" disabled={busy || !name.trim()}>
            <Plus className="size-4" /> Crear
          </Button>
        </form>
      )}
      <ul className="divide-y divide-border rounded-xl border border-border">
        {clients.map((c) => (
          <li key={c.id} className="px-4 py-3 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <div>
                <div className="font-medium">{c.name}</div>
                <div className="text-xs text-muted-foreground font-mono">{c.slug}</div>
                <div className="text-xs text-muted-foreground mt-1">
                  Knowledge:{' '}
                  {c.knowledgeSource?.type && c.knowledgeSource.type !== 'none'
                    ? `${c.knowledgeSource.type}${c.knowledgeSource.label ? ` · ${c.knowledgeSource.label}` : ''}`
                    : 'none'}
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setEditingId(c.id);
                  setKsType(c.knowledgeSource?.type || 'none');
                  setKsEndpoint(c.knowledgeSource?.endpoint || '');
                  setKsPrefix(c.knowledgeSource?.prefix || '');
                  setKsLabel(c.knowledgeSource?.label || '');
                }}
              >
                Fuente de datos
              </Button>
            </div>
            {editingId === c.id && (
              <div className="grid gap-2 md:grid-cols-2 rounded-lg border border-border p-3 bg-muted/20">
                <div className="space-y-1">
                  <Label>Tipo</Label>
                  <select
                    className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm"
                    value={ksType}
                    onChange={(e) => setKsType(e.target.value as 'none' | 'http' | 'gcs')}
                  >
                    <option value="none">none</option>
                    <option value="http">http (JSON/text)</option>
                    <option value="gcs">gcs (Storage prefix)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Label</Label>
                  <Input value={ksLabel} onChange={(e) => setKsLabel(e.target.value)} />
                </div>
                {ksType === 'http' && (
                  <div className="space-y-1 md:col-span-2">
                    <Label>Endpoint URL</Label>
                    <Input
                      value={ksEndpoint}
                      onChange={(e) => setKsEndpoint(e.target.value)}
                      placeholder="https://…"
                    />
                  </div>
                )}
                {ksType === 'gcs' && (
                  <div className="space-y-1 md:col-span-2">
                    <Label>Storage prefix</Label>
                    <Input
                      value={ksPrefix}
                      onChange={(e) => setKsPrefix(e.target.value)}
                      placeholder="clients/acme/knowledge/"
                    />
                  </div>
                )}
                <div className="md:col-span-2 flex gap-2 justify-end">
                  <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                    Cancelar
                  </Button>
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void onUpdate({
                        id: c.id,
                        knowledgeSource: {
                          type: ksType,
                          endpoint: ksEndpoint || undefined,
                          prefix: ksPrefix || undefined,
                          label: ksLabel || undefined,
                        },
                      }).then(() => setEditingId(null))
                    }
                  >
                    Guardar
                  </Button>
                </div>
              </div>
            )}
          </li>
        ))}
        {clients.length === 0 && (
          <li className="px-4 py-8 text-center text-sm text-muted-foreground">
            Aún no hay clientes. Crea el primero para asignar rutas.
          </li>
        )}
      </ul>
    </section>
  );
}

function GroupsPanel({
  groups,
  clientId,
  busy,
  onCreate,
}: {
  groups: GroupRecord[];
  clientId: string;
  busy: boolean;
  onCreate: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  if (!clientId) {
    return <p className="text-sm text-muted-foreground">Crea un cliente primero.</p>;
  }
  return (
    <section className="space-y-4">
      <form
        className="flex flex-wrap gap-2 items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          void onCreate(name.trim()).then(() => setName(''));
        }}
      >
        <div className="space-y-1.5">
          <Label>Nuevo grupo</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Turno A" />
        </div>
        <Button type="submit" disabled={busy || !name.trim()}>
          <Plus className="size-4" /> Crear
        </Button>
      </form>
      <ul className="divide-y divide-border rounded-xl border border-border">
        {groups.map((g) => (
          <li key={g.id} className="px-4 py-3 text-sm font-medium">
            {g.name}
          </li>
        ))}
        {groups.length === 0 && (
          <li className="px-4 py-8 text-center text-sm text-muted-foreground">Sin grupos.</li>
        )}
      </ul>
    </section>
  );
}

function UsersPanel({
  users,
  clients,
  groups,
  platform,
  defaultClientId,
  busy,
  onCreate,
  onUpdate,
}: {
  users: UserRecord[];
  clients: ClientRecord[];
  groups: GroupRecord[];
  platform: boolean;
  defaultClientId: string;
  busy: boolean;
  onCreate: (payload: {
    email: string;
    password: string;
    displayName?: string;
    role: UserRole;
    clientId?: string | null;
    groupIds?: string[];
  }) => Promise<void>;
  onUpdate: (
    uid: string,
    patch: { role?: UserRole; clientId?: string | null; groupIds?: string[] },
  ) => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('learner');
  const [clientId, setClientId] = useState(defaultClientId);
  const [groupId, setGroupId] = useState('');

  useEffect(() => {
    if (defaultClientId) setClientId(defaultClientId);
  }, [defaultClientId]);

  const clientGroups = groups.filter((g) => g.clientId === clientId);

  return (
    <section className="space-y-4">
      <form
        className="rounded-xl border border-border p-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!email.trim() || password.length < 6) return;
          void onCreate({
            email: email.trim(),
            password,
            displayName: displayName.trim() || undefined,
            role,
            clientId: role === 'platform_admin' ? null : clientId || null,
            groupIds: groupId ? [groupId] : [],
          }).then(() => {
            setEmail('');
            setPassword('');
            setDisplayName('');
            setRole('learner');
            setGroupId('');
          });
        }}
      >
        <div className="text-sm font-medium">Agregar usuario</div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="new-user-email">Correo</Label>
            <Input
              id="new-user-email"
              type="email"
              autoComplete="off"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="usuario@empresa.com"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-user-password">Contraseña temporal</Label>
            <Input
              id="new-user-password"
              type="text"
              autoComplete="new-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="mín. 6 caracteres"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-user-name">Nombre (opcional)</Label>
            <Input
              id="new-user-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ana Pérez"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Rol</Label>
            <select
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              <option value="learner">learner</option>
              <option value="manager">manager</option>
              <option value="client_admin">client_admin</option>
              {platform && <option value="platform_admin">platform_admin</option>}
            </select>
          </div>
          {role !== 'platform_admin' && (
            <>
              <div className="space-y-1.5">
                <Label>Cliente</Label>
                <select
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm"
                  value={clientId}
                  onChange={(e) => {
                    setClientId(e.target.value);
                    setGroupId('');
                  }}
                  disabled={!platform}
                  required
                >
                  <option value="">Seleccionar…</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Grupo (opcional)</Label>
                <select
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm"
                  value={groupId}
                  onChange={(e) => setGroupId(e.target.value)}
                  disabled={!clientId}
                >
                  <option value="">— sin grupo —</option>
                  {clientGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>
        <Button type="submit" disabled={busy || !email.trim() || password.length < 6}>
          <Plus className="size-4" /> Crear usuario
        </Button>
      </form>

      <p className="text-xs text-muted-foreground">
        Tras cambiar el rol de un usuario existente, debe cerrar sesión y volver a entrar.
      </p>
      <ul className="divide-y divide-border rounded-xl border border-border">
        {users.map((u) => (
          <li key={u.uid} className="px-4 py-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-medium">{u.email ?? u.uid}</div>
                <div className="text-xs text-muted-foreground font-mono">{u.uid}</div>
              </div>
              <select
                className="h-8 rounded-md border border-border bg-background px-2 text-xs"
                value={u.role}
                disabled={busy}
                onChange={(e) =>
                  void onUpdate(u.uid, {
                    role: e.target.value as UserRole,
                    clientId: u.clientId,
                    groupIds: u.groupIds,
                  })
                }
              >
                <option value="learner">learner</option>
                <option value="manager">manager</option>
                <option value="client_admin">client_admin</option>
                {platform && <option value="platform_admin">platform_admin</option>}
              </select>
            </div>
            {platform && u.role !== 'platform_admin' && (
              <div className="flex flex-wrap gap-2 items-center">
                <Label className="text-xs text-muted-foreground">Cliente</Label>
                <select
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs"
                  value={u.clientId ?? ''}
                  disabled={busy}
                  onChange={(e) =>
                    void onUpdate(u.uid, {
                      role: u.role,
                      clientId: e.target.value || null,
                      groupIds: [],
                    })
                  }
                >
                  <option value="">— sin cliente —</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {u.clientId && groups.length > 0 && (
                  <select
                    className="h-8 rounded-md border border-border bg-background px-2 text-xs"
                    value={u.groupIds[0] ?? ''}
                    disabled={busy}
                    onChange={(e) =>
                      void onUpdate(u.uid, {
                        role: u.role,
                        clientId: u.clientId,
                        groupIds: e.target.value ? [e.target.value] : [],
                      })
                    }
                  >
                    <option value="">— sin grupo —</option>
                    {groups
                      .filter((g) => g.clientId === u.clientId)
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                  </select>
                )}
              </div>
            )}
          </li>
        ))}
        {users.length === 0 && (
          <li className="px-4 py-8 text-center text-sm text-muted-foreground">
            No hay usuarios todavía. Crea el primero arriba.
          </li>
        )}
      </ul>
    </section>
  );
}

function PathsPanel({
  paths,
  busy,
  onPublish,
  onSave,
  onDelete,
}: {
  paths: LearningPathRecord[];
  busy: boolean;
  onPublish: (payload: {
    stage: Stage;
    scenes: Scene[];
    title?: string;
    summary?: string;
    status?: 'draft' | 'published' | 'archived';
    assets?: Array<{ path: string; contentType: string; base64: string }>;
    preUploadedAssetCount?: number;
    authoringContext?: string;
  }) => Promise<void>;
  onSave: (payload: Partial<LearningPathRecord>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [localStages, setLocalStages] = useState<StageListItem[]>([]);
  const [loadingLocal, setLoadingLocal] = useState(true);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const { exportClassroomZipById } = useExportClassroom();

  const publishedClassroomIds = useMemo(
    () => new Set(paths.map((p) => p.classroomId).filter(Boolean) as string[]),
    [paths],
  );

  const refreshLocal = useCallback(async () => {
    setLoadingLocal(true);
    try {
      setLocalStages(await listStages());
    } finally {
      setLoadingLocal(false);
    }
  }, []);

  useEffect(() => {
    void refreshLocal();
  }, [refreshLocal]);

  const publishLocal = async (item: StageListItem) => {
    const data = await loadStageData(item.id);
    if (!data?.stage || !data.scenes?.length) {
      throw new Error('No se pudo cargar el aula local');
    }
    const prepared = await prepareClassroomPublishPayload(item.id, data.stage, data.scenes);
    // Seed path authoring context from the staff profile draft used during generation.
    let authoringContext: string | undefined;
    try {
      const { getEffectiveLearningContext } = await import('@/lib/store/user-profile');
      authoringContext = getEffectiveLearningContext() || undefined;
    } catch {
      /* optional */
    }
    const basePayload = {
      stage: prepared.stage,
      scenes: prepared.scenes,
      title: item.name,
      summary: item.description,
      status: 'published' as const,
      assets: [] as Array<{ path: string; contentType: string; base64: string }>,
      ...(authoringContext ? { authoringContext } : {}),
    };
    // Upload media/audio in chunks first — a single POST with all base64 assets
    // exceeds Vercel’s ~4.5MB body limit (HTTP 413).
    if (prepared.assets.length) {
      const { uploadClassroomAssetsInChunks } = await import(
        '@/lib/classroom/upload-classroom-assets'
      );
      const { uploaded, errors } = await uploadClassroomAssetsInChunks(item.id, prepared.assets);
      if (errors.length && uploaded === 0) {
        throw new Error(errors[0] || 'No se pudieron subir los archivos de media');
      }
      await onPublish({
        ...basePayload,
        preUploadedAssetCount: uploaded,
      });
      return;
    }
    await onPublish(basePayload);
  };

  const exportByClassroomId = async (classroomId: string) => {
    setExportingId(classroomId);
    try {
      await exportClassroomZipById(classroomId);
    } catch {
      toast.error('No se pudo exportar la ruta. ¿Está disponible en este dispositivo?');
    } finally {
      setExportingId(null);
    }
  };

  return (
    <section className="space-y-6">
      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-medium">Aulas creadas (este dispositivo)</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Genera o importa una ruta, publícala aquí (se sube a Firebase Storage) y asígnala a
            clientes. La exportación ZIP solo está disponible en este panel de administración.
          </p>
        </div>
        {loadingLocal ? (
          <div className="flex justify-center py-8">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {localStages.map((item) => {
              const already = publishedClassroomIds.has(item.id);
              const exporting = exportingId === item.id;
              return (
                <li
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{item.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {item.sceneCount} escenas
                      {item.mpeMode ? ' · MPE' : ''}
                      {already ? ' · ya publicada' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={busy || exporting}
                      title="Exportar ZIP"
                      onClick={() => void exportByClassroomId(item.id)}
                    >
                      {exporting ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Download className="size-4" />
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant={already ? 'outline' : 'default'}
                      disabled={busy}
                      onClick={() =>
                        void publishLocal(item).catch(() => {
                          /* error surfaced by parent */
                        })
                      }
                    >
                      {already ? 'Republicar' : 'Publicar'}
                    </Button>
                  </div>
                </li>
              );
            })}
            {localStages.length === 0 && (
              <li className="px-4 py-8 text-center text-sm text-muted-foreground">
                No hay aulas locales. Genera una ruta desde el home (staff) y vuelve aquí para
                publicarla.
              </li>
            )}
          </ul>
        )}
      </div>

      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-medium">Rutas publicadas (asignables)</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Estas son las que aparecen en Asignaciones y en el catálogo de learners. El contexto de
            autoría (roles, procesos, problema operativo) se define aquí — no lo pide el cliente
            final. Si dice &quot;falta sincronizar&quot;, republica desde el aula local de este
            dispositivo.
          </p>
        </div>
        <ul className="divide-y divide-border rounded-xl border border-border">
          {paths.map((p) => {
            const exporting = p.classroomId ? exportingId === p.classroomId : false;
            return (
              <li key={p.id} className="px-4 py-3 text-sm flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="font-medium">{p.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {p.classroomId
                      ? `Aula ${p.classroomId}`
                      : 'Sin aula vinculada (solo brief)'}
                    {' · '}
                    {p.status}
                    {p.packagePath
                      ? ' · en Storage'
                      : p.classroomId
                        ? ' · falta sincronizar a Storage'
                        : ''}
                  </div>
                  <Label className="text-[10px] text-muted-foreground">
                    Brief / requisito de generación
                  </Label>
                  <textarea
                    className="w-full min-h-[64px] rounded-md border border-border bg-background px-2 py-1.5 text-xs"
                    defaultValue={p.requirementPrompt}
                    disabled={busy}
                    onBlur={(e) => {
                      const next = e.target.value.trim();
                      if (next && next !== p.requirementPrompt) {
                        void onSave({ ...p, requirementPrompt: next });
                      }
                    }}
                  />
                  <Label className="text-[10px] text-muted-foreground">
                    Problema operativo
                  </Label>
                  <textarea
                    className="w-full min-h-[48px] rounded-md border border-border bg-background px-2 py-1.5 text-xs"
                    defaultValue={p.operationalProblem || ''}
                    disabled={busy}
                    placeholder="Qué falla hoy en operación que esta ruta debe corregir…"
                    onBlur={(e) => {
                      const next = e.target.value.trim();
                      if (next !== (p.operationalProblem || '')) {
                        void onSave({ ...p, operationalProblem: next });
                      }
                    }}
                  />
                  <Label className="text-[10px] text-muted-foreground">
                    Contexto de autoría (roles, procesos, riesgos)
                  </Label>
                  <textarea
                    className="w-full min-h-[88px] rounded-md border border-border bg-background px-2 py-1.5 text-xs"
                    defaultValue={p.authoringContext || ''}
                    disabled={busy}
                    maxLength={LEARNING_CONTEXT_MAX_CHARS}
                    placeholder="Roles objetivo, SOPs, excepciones, riesgos y criterios de transferencia…"
                    onBlur={(e) => {
                      const next = e.target.value.trim().slice(0, LEARNING_CONTEXT_MAX_CHARS);
                      if (next !== (p.authoringContext || '')) {
                        void onSave({ ...p, authoringContext: next });
                      }
                    }}
                  />
                  <Label className="text-[10px] text-muted-foreground">
                    Texto de autoría / manual de marca (extraído)
                  </Label>
                  <textarea
                    className="w-full min-h-[72px] rounded-md border border-border bg-background px-2 py-1.5 text-xs"
                    defaultValue={p.authoringExtractedText || ''}
                    disabled={busy}
                    placeholder="Pega el texto del manual de marca o SOPs…"
                    onBlur={(e) => {
                      const next = e.target.value.trim();
                      if (next !== (p.authoringExtractedText || '')) {
                        void onSave({ ...p, authoringExtractedText: next });
                      }
                    }}
                  />
                  <PathBrandSection path={p} busy={busy} onSave={onSave} />
                  <Label className="text-[10px] text-muted-foreground">
                    Referencias de evidencia / SOP (coma-separados)
                  </Label>
                  <Input
                    className="h-8 text-xs"
                    defaultValue={(p.evidenceRefs || []).join(', ')}
                    disabled={busy}
                    onBlur={(e) => {
                      const refs = e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      const prev = (p.evidenceRefs || []).join('|');
                      if (refs.join('|') !== prev) {
                        void onSave({ ...p, evidenceRefs: refs });
                      }
                    }}
                  />
                  <Label className="text-[10px] text-muted-foreground">
                    Criterios de transferencia (coma-separados)
                  </Label>
                  <Input
                    className="h-8 text-xs"
                    defaultValue={(p.transferCriteria || []).join(', ')}
                    disabled={busy}
                    onBlur={(e) => {
                      const criteria = e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      const prev = (p.transferCriteria || []).join('|');
                      if (criteria.join('|') !== prev) {
                        void onSave({ ...p, transferCriteria: criteria });
                      }
                    }}
                  />
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {p.classroomId && !p.packagePath && publishedClassroomIds.has(p.classroomId) && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      title="Vuelve a subir el paquete desde este dispositivo a Firebase Storage"
                      onClick={() => {
                        const local = localStages.find((s) => s.id === p.classroomId);
                        if (!local) {
                          toast.error(
                            'Esta ruta no está en IndexedDB de este dispositivo. Ábrela o impórtala y republica.',
                          );
                          return;
                        }
                        void publishLocal(local).catch(() => {
                          /* parent toasts */
                        });
                      }}
                    >
                      Sincronizar
                    </Button>
                  )}
                  {p.classroomId && (
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={busy || exporting}
                      title="Exportar ZIP"
                      onClick={() => void exportByClassroomId(p.classroomId!)}
                    >
                      {exporting ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Download className="size-4" />
                      )}
                    </Button>
                  )}
                  <select
                    className="h-8 rounded-md border border-border bg-background px-2 text-xs"
                    value={p.status}
                    disabled={busy}
                    onChange={(e) =>
                      void onSave({
                        ...p,
                        status: e.target.value as LearningPathRecord['status'],
                      })
                    }
                  >
                    <option value="draft">draft</option>
                    <option value="published">published</option>
                    <option value="archived">archived</option>
                  </select>
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => {
                      if (confirm(`¿Quitar “${p.title}” de la biblioteca asignable?`)) {
                        void onDelete(p.id);
                      }
                    }}
                    title="Eliminar de la biblioteca"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </li>
            );
          })}
          {paths.length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-muted-foreground">
              Todavía no hay rutas publicadas. Publica un aula de arriba.
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}

function PathBrandSection({
  path,
  busy,
  onSave,
}: {
  path: LearningPathRecord;
  busy: boolean;
  onSave: (payload: Partial<LearningPathRecord>) => Promise<void>;
}) {
  const [open, setOpen] = useState(Boolean(path.brandProfile?.detected));
  const [draft, setDraft] = useState<BrandProfile | null>(path.brandProfile ?? null);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(path.brandProfile ?? null);
    if (path.brandProfile?.detected) setOpen(true);
  }, [path.id, path.brandProfile]);

  const extract = async (force: boolean) => {
    const text = path.authoringExtractedText?.trim() || path.authoringContext?.trim() || '';
    if (!text) {
      toast.error('Añade texto de autoría o manual de marca antes de extraer.');
      return;
    }
    setExtracting(true);
    try {
      const res = await fetch('/api/document/extract-brand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, force }),
        credentials: 'same-origin',
      });
      const data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.error || 'Extract failed');
      }
      if (data.brandProfile?.detected) {
        setDraft(data.brandProfile);
        setOpen(true);
        toast.success('ADN de marca extraído');
      } else {
        toast.message('No se detectó identidad de marca en el texto');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al extraer marca');
    } finally {
      setExtracting(false);
    }
  };

  const saveBrand = async (profile: BrandProfile | undefined) => {
    setSaving(true);
    try {
      await onSave({ ...path, brandProfile: profile });
      setDraft(profile ?? null);
      toast.success(profile ? 'ADN de marca guardado en la ruta' : 'ADN de marca omitido');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          ADN de marca
          {path.brandProfile?.detected ? (
            <span className="ml-2 rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300">
              guardado
            </span>
          ) : null}
        </div>
        <div className="flex gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={busy || extracting}
            onClick={() => void extract(false)}
          >
            {extracting ? <Loader2 className="size-3 animate-spin" /> : null}
            Extraer
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            disabled={busy || extracting}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? 'Ocultar' : 'Editar'}
          </Button>
        </div>
      </div>
      {open && (
        <BrandDnaPanel
          value={
            draft || {
              detected: true,
              primaryColor: '#5B9BD5',
              backgroundColor: '#FFFFFF',
              fontColor: '#333333',
            }
          }
          onChange={setDraft}
          onConfirm={(next) => void saveBrand(next)}
          onSkip={() => void saveBrand(undefined)}
          onReExtract={() => void extract(true)}
          isExtracting={extracting}
          isSaving={saving || busy}
          className="max-w-none border-0 bg-transparent p-0 shadow-none"
          title="Identidad visual de la ruta"
          description="Se usará al generar el aula desde el catálogo."
        />
      )}
    </div>
  );
}

function AssignmentsPanel({
  assignments,
  paths,
  groups,
  users,
  clientId,
  busy,
  onCreate,
  onDelete,
}: {
  assignments: PathAssignmentRecord[];
  paths: LearningPathRecord[];
  groups: GroupRecord[];
  users: UserRecord[];
  clientId: string;
  busy: boolean;
  onCreate: (payload: {
    pathId: string;
    clientId: string;
    scope: 'client' | 'group' | 'user';
    groupId?: string;
    uid?: string;
  }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [pathId, setPathId] = useState('');
  const [scope, setScope] = useState<'client' | 'group' | 'user'>('client');
  const [groupId, setGroupId] = useState('');
  const [uid, setUid] = useState('');

  if (!clientId) {
    return <p className="text-sm text-muted-foreground">Crea un cliente primero.</p>;
  }

  const published = paths.filter((p) => p.status === 'published');

  return (
    <section className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Solo aparecen rutas publicadas (aulas que publicaste en la pestaña Rutas).
      </p>
      <form
        className="grid gap-3 md:grid-cols-4 items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (!pathId) return;
          void onCreate({
            pathId,
            clientId,
            scope,
            groupId: scope === 'group' ? groupId : undefined,
            uid: scope === 'user' ? uid : undefined,
          }).then(() => {
            setPathId('');
          });
        }}
      >
        <div className="space-y-1.5">
          <Label>Ruta</Label>
          <select
            className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm"
            value={pathId}
            onChange={(e) => setPathId(e.target.value)}
          >
            <option value="">Seleccionar…</option>
            {published.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label>Alcance</Label>
          <select
            className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm"
            value={scope}
            onChange={(e) => setScope(e.target.value as 'client' | 'group' | 'user')}
          >
            <option value="client">Todo el cliente</option>
            <option value="group">Grupo</option>
            <option value="user">Usuario</option>
          </select>
        </div>
        {scope === 'group' && (
          <div className="space-y-1.5">
            <Label>Grupo</Label>
            <select
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm"
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
            >
              <option value="">Seleccionar…</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {scope === 'user' && (
          <div className="space-y-1.5">
            <Label>Usuario</Label>
            <select
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm"
              value={uid}
              onChange={(e) => setUid(e.target.value)}
            >
              <option value="">Seleccionar…</option>
              {users
                .filter((u) => u.clientId === clientId)
                .map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.email ?? u.uid}
                  </option>
                ))}
            </select>
          </div>
        )}
        <Button type="submit" disabled={busy || !pathId}>
          <Plus className="size-4" /> Asignar
        </Button>
      </form>

      <ul className="divide-y divide-border rounded-xl border border-border">
        {assignments.map((a) => {
          const path = paths.find((p) => p.id === a.pathId);
          return (
            <li key={a.id} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
              <div>
                <div className="font-medium">{path?.title ?? a.pathId}</div>
                <div className="text-xs text-muted-foreground">
                  scope={a.scope}
                  {a.groupId ? ` · group=${a.groupId}` : ''}
                  {a.uid ? ` · uid=${a.uid}` : ''}
                </div>
              </div>
              <Button
                size="icon"
                variant="ghost"
                disabled={busy}
                onClick={() => void onDelete(a.id)}
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          );
        })}
        {assignments.length === 0 && (
          <li className="px-4 py-8 text-center text-sm text-muted-foreground">
            Sin asignaciones. Los learners de este cliente no verán rutas en el home.
          </li>
        )}
      </ul>
    </section>
  );
}
