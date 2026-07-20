'use client';

import { useMpeSimulator, getMpeLayerLabel, MPE_LAYER_ORDER } from '@/lib/mpe/runtime/simulator';
import { cn } from '@/lib/utils';

export function MpeLayerRail({ locale = 'es' }: { locale?: string }) {
  const enabled = useMpeSimulator((s) => s.enabled);
  const currentLayer = useMpeSimulator((s) => s.currentLayer);
  const completedLayers = useMpeSimulator((s) => s.completedLayers);

  if (!enabled) return null;

  return (
    <div className="pointer-events-none absolute left-1/2 top-3 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border bg-background/80 px-2 py-1 text-[11px] shadow-sm backdrop-blur">
      {MPE_LAYER_ORDER.map((layer) => {
        const done = completedLayers.includes(layer);
        const active = currentLayer === layer;
        return (
          <span
            key={layer}
            className={cn(
              'rounded-full px-2 py-0.5 font-medium',
              done && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
              active && !done && 'bg-amber-500/20 text-amber-900 dark:text-amber-100',
              !done && !active && 'text-muted-foreground',
            )}
          >
            {getMpeLayerLabel(layer, locale)}
          </span>
        );
      })}
    </div>
  );
}
