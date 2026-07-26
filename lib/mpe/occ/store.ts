/**
 * OCC client store — IndexedDB-backed event log.
 * The Orquestador is the canonical writer for phase transitions.
 */

'use client';

import Dexie, { type EntityTable } from 'dexie';
import { nanoid } from 'nanoid';
import type { OccEvent, OccEventType } from './types';
import type { MpeLayer, MpePhase } from '@/lib/mpe/types';

class OccDatabase extends Dexie {
  events!: EntityTable<OccEvent, 'id'>;

  constructor() {
    super('openmaic-mpe-occ');
    this.version(1).stores({
      events: 'id, sessionId, ecaId, stageId, type, timestamp',
    });
  }
}

const db = typeof indexedDB !== 'undefined' ? new OccDatabase() : null;

export async function appendOccEvent(input: {
  sessionId: string;
  type: OccEventType;
  payload?: Record<string, unknown>;
  ecaId?: string;
  stageId?: string;
  phase?: MpePhase;
  layer?: MpeLayer;
}): Promise<OccEvent> {
  const event: OccEvent = {
    id: nanoid(12),
    sessionId: input.sessionId,
    ecaId: input.ecaId,
    stageId: input.stageId,
    type: input.type,
    phase: input.phase,
    layer: input.layer,
    timestamp: Date.now(),
    payload: input.payload ?? {},
  };

  if (db) {
    await db.events.add(event);
  }

  // Fire-and-forget tenancy sync when we know the classroom/stage id.
  if (input.stageId) {
    void import('@/lib/analytics/client-sync')
      .then((m) =>
        m.enqueueAnalyticsSync({
          classroomId: input.stageId,
          events: [event],
        }),
      )
      .catch(() => undefined);
  }

  return event;
}

export async function listOccEvents(sessionId: string): Promise<OccEvent[]> {
  if (!db) return [];
  return db.events.where('sessionId').equals(sessionId).sortBy('timestamp');
}

export async function listOccEventsByStage(stageId: string): Promise<OccEvent[]> {
  if (!db) return [];
  return db.events.where('stageId').equals(stageId).sortBy('timestamp');
}

export async function listOccEventsByEca(ecaId: string): Promise<OccEvent[]> {
  if (!db) return [];
  return db.events.where('ecaId').equals(ecaId).sortBy('timestamp');
}

export async function exportOccSession(sessionId: string): Promise<{
  sessionId: string;
  exportedAt: number;
  events: OccEvent[];
}> {
  const events = await listOccEvents(sessionId);
  return { sessionId, exportedAt: Date.now(), events };
}

export async function clearOccSession(sessionId: string): Promise<number> {
  if (!db) return 0;
  return db.events.where('sessionId').equals(sessionId).delete();
}
