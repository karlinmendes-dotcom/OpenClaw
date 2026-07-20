'use client';

import { forwardRef, type ComponentPropsWithoutRef } from 'react';
import { Brain, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

type DataAttributes = {
  [key: `data-${string}`]: string | number | boolean | undefined;
};

type MpeModeButtonProps = Omit<ComponentPropsWithoutRef<'button'>, 'aria-pressed' | 'children'> &
  DataAttributes & {
    pressed: boolean;
    label: string;
    onPressedChange: (pressed: boolean) => void;
  };

export const MpeModeButton = forwardRef<HTMLButtonElement, MpeModeButtonProps>(
  function MpeModeButton({ pressed, label, onPressedChange, className, onClick, ...buttonProps }, ref) {
    return (
      <button
        {...buttonProps}
        ref={ref}
        type="button"
        aria-pressed={pressed}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) onPressedChange(!pressed);
        }}
        className={cn(
          'relative inline-flex h-8 shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-all active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 motion-reduce:transition-none motion-reduce:active:scale-100 dark:focus-visible:outline-amber-300',
          pressed
            ? 'border-amber-400 bg-amber-100 text-amber-950 shadow-sm shadow-amber-200/60 dark:border-amber-200 dark:bg-amber-400 dark:text-slate-950 dark:shadow-[0_0_18px_rgba(251,191,36,0.45)]'
            : 'border-amber-600 bg-transparent text-amber-800 hover:bg-amber-50 dark:border-amber-700 dark:text-amber-300 dark:hover:bg-amber-950/50',
          className,
        )}
      >
        {pressed && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[-4px] rounded-full border border-amber-300/40 dark:border-amber-300/60"
          />
        )}
        {pressed ? (
          <Check aria-hidden="true" className="relative z-10 size-3.5" />
        ) : (
          <Brain aria-hidden="true" className="relative z-10 size-3.5" />
        )}
        <span className="relative z-10">{label}</span>
      </button>
    );
  },
);
