'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { KnowledgeDestination } from '@/lib/mpe/destinations';

export function DestinationCatalog(props: {
  destinations: KnowledgeDestination[];
  onStart: (destination: KnowledgeDestination) => void;
  disabled?: boolean;
  labels: {
    sectionTitle: string;
    sectionHint: string;
    evidence: string;
    transfer: string;
    start: string;
    owner: string;
  };
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = props.destinations.find((d) => d.id === selectedId) || null;

  return (
    <div className="w-full space-y-5">
      <div className="space-y-1.5 text-center md:text-left">
        <h2 className="font-[family-name:var(--font-mv-display)] text-xl md:text-2xl tracking-tight text-foreground">
          {props.labels.sectionTitle}
        </h2>
        <p className="text-sm text-muted-foreground max-w-xl">{props.labels.sectionHint}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {props.destinations.map((dest, index) => {
          const active = selectedId === dest.id;
          return (
            <motion.button
              key={dest.id}
              type="button"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 * index, duration: 0.35 }}
              onClick={() => setSelectedId(dest.id)}
              className={cn(
                'group relative text-left rounded-xl border px-4 py-4 transition-all duration-200',
                'bg-card/80 border-border hover:border-foreground/40 hover:bg-accent',
                active && 'border-foreground/50 ring-1 ring-foreground/20 bg-accent',
              )}
            >
              <div className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground mb-2">
                {dest.ownerLabel}
              </div>
              <div className="text-[15px] font-semibold text-foreground leading-snug">
                {dest.title}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed line-clamp-2">
                {dest.summary}
              </p>
              <div className="mt-3 flex items-center gap-1 text-[11px] text-foreground/80 opacity-0 group-hover:opacity-100 transition-opacity">
                Ver destino
                <ArrowRight className="size-3" />
              </div>
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="rounded-2xl border border-border bg-card p-5 md:p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  {props.labels.owner}: {selected.ownerLabel}
                </div>
                <h3 className="mt-1 text-lg md:text-xl font-semibold text-foreground tracking-tight">
                  {selected.title}
                </h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                  {selected.operationalProblem}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-full p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted"
                aria-label="Cerrar"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">
                  {props.labels.evidence}
                </div>
                <ul className="space-y-1.5 text-sm text-foreground/80">
                  {selected.evidenceRefs.map((ref) => (
                    <li key={ref} className="flex gap-2">
                      <span className="text-muted-foreground">·</span>
                      <span>{ref}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">
                  {props.labels.transfer}
                </div>
                <ul className="space-y-1.5 text-sm text-foreground/80">
                  {selected.transferCriteria.map((c) => (
                    <li key={c} className="flex gap-2">
                      <span className="text-muted-foreground">·</span>
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                disabled={props.disabled}
                onClick={() => props.onStart(selected)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-all',
                  props.disabled
                    ? 'bg-muted text-muted-foreground cursor-not-allowed'
                    : 'bg-primary text-primary-foreground hover:opacity-90 active:scale-[0.98]',
                )}
              >
                {props.labels.start}
                <ArrowRight className="size-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
