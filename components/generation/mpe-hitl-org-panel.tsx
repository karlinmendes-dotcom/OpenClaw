'use client';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { MpeResearchResult } from '@/lib/mpe/types';

export function MpeHitlOrgPanel(props: {
  reason: string;
  research?: MpeResearchResult;
  onConfirm: () => void;
  onBack: () => void;
  isLoading?: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  backLabel: string;
}) {
  return (
    <Card className="mx-auto w-full max-w-2xl space-y-4 p-6 text-left">
      <div className="space-y-2">
        <h2 className="text-xl font-semibold tracking-tight">{props.title}</h2>
        <p className="text-sm text-muted-foreground">{props.description}</p>
        <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-100">
          {props.reason}
        </p>
      </div>

      {props.research?.evidence?.length ? (
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Evidence</h3>
          <ul className="max-h-64 space-y-2 overflow-y-auto text-sm">
            {props.research.evidence.map((item) => (
              <li key={item.id} className="rounded-md border bg-muted/30 px-3 py-2">
                <div className="font-medium">
                  {item.title}{' '}
                  <span className="text-xs text-muted-foreground">({item.source})</span>
                </div>
                <p className="mt-1 text-muted-foreground">{item.extract.slice(0, 280)}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={props.onBack} disabled={props.isLoading}>
          {props.backLabel}
        </Button>
        <Button onClick={props.onConfirm} disabled={props.isLoading}>
          {props.confirmLabel}
        </Button>
      </div>
    </Card>
  );
}
