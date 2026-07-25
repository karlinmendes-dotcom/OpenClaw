'use client';

import { useMemo, useRef, useState, useDeferredValue } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  FileDown,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useI18n } from '@/lib/hooks/use-i18n';
import { InputGroup, InputGroupInput, InputGroupButton } from '@/components/ui/input-group';
import { cn } from '@/lib/utils';
import type { KnowledgeDestination } from '@/lib/mpe/destinations';

export function AssignedPathsLibrary(props: {
  destinations: KnowledgeDestination[];
  loading?: boolean;
  canManage?: boolean;
  importing?: boolean;
  onOpen: (destination: KnowledgeDestination) => void;
  onImport?: () => void;
}) {
  const { t } = useI18n();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const deferredQuery = useDeferredValue(searchQuery);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return props.destinations;
    return props.destinations.filter((d) => {
      const hay = `${d.title} ${d.summary} ${d.ownerLabel} ${(d.tags ?? []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [props.destinations, deferredQuery]);

  return (
    <div className="relative z-10 w-full max-w-6xl flex flex-col items-center">
      <div className="group w-full flex items-center gap-4 py-2">
        <div className="flex-1 h-px bg-border group-hover:bg-muted-foreground/40 transition-colors" />
        <div className="shrink-0 flex items-center gap-3 text-[13px] text-muted-foreground select-none">
          <div className="flex items-center gap-2">
            <FileDown className="size-3.5" />
            <span className="text-foreground/80">{t('home.assignedRoutes')}</span>
            <span className="text-[11px] tabular-nums opacity-60">
              {props.loading ? '…' : props.destinations.length}
            </span>
          </div>

          <AnimatePresence initial={false}>
            {!searchOpen ? (
              <motion.button
                key="search-icon"
                ref={searchButtonRef}
                type="button"
                aria-label={t('home.searchPathsAria')}
                onClick={() => {
                  setSearchOpen(true);
                  requestAnimationFrame(() => searchInputRef.current?.focus());
                }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12, ease: 'easeOut' }}
                className="flex items-center justify-center size-6 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <Search className="size-3.5" />
              </motion.button>
            ) : (
              <motion.div
                key="search-input"
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 220 }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.18, ease: [0.25, 0.1, 0.25, 1] }}
                className="overflow-hidden"
              >
                <InputGroup
                  className={cn(
                    'h-7 text-[12px] rounded-full bg-muted border-transparent shadow-none',
                    'transition-colors',
                    'hover:bg-muted/70',
                    'has-[[data-slot=input-group-control]:focus-visible]:bg-muted/70',
                    'has-[[data-slot=input-group-control]:focus-visible]:border-transparent',
                    'has-[[data-slot=input-group-control]:focus-visible]:ring-0',
                  )}
                >
                  <InputGroupInput
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        if (searchQuery) {
                          setSearchQuery('');
                        } else {
                          setSearchOpen(false);
                          requestAnimationFrame(() => searchButtonRef.current?.focus());
                        }
                      }
                    }}
                    onBlur={() => {
                      if (!searchQuery) setSearchOpen(false);
                    }}
                    placeholder={t('home.searchPaths')}
                    aria-label={t('home.searchPathsAria')}
                    className="h-7 pl-3 text-foreground placeholder:text-muted-foreground"
                  />
                  {searchQuery && (
                    <InputGroupButton
                      size="icon-xs"
                      aria-label={t('classroom.clearSearch')}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setSearchQuery('');
                        searchInputRef.current?.focus();
                      }}
                    >
                      <X />
                    </InputGroupButton>
                  )}
                </InputGroup>
              </motion.div>
            )}
          </AnimatePresence>

          {props.canManage && props.onImport && (
            <button
              type="button"
              onClick={props.onImport}
              disabled={props.importing}
              className="group/import grid grid-cols-[auto_0fr] hover:grid-cols-[auto_1fr] items-center gap-1 rounded-full px-1.5 py-0.5 text-[12px] text-muted-foreground hover:text-foreground hover:bg-muted transition-all duration-200 cursor-pointer disabled:opacity-50"
            >
              <Upload className="size-3" />
              <span className="overflow-hidden opacity-0 group-hover/import:opacity-100 transition-opacity duration-200 whitespace-nowrap">
                {t('import.classroom')}
              </span>
            </button>
          )}
        </div>
        <div className="flex-1 h-px bg-border group-hover:bg-muted-foreground/40 transition-colors" />
      </div>

      <p className="mt-2 text-center text-[12px] text-muted-foreground max-w-lg">
        {t('home.assignedRoutesHint')}
      </p>

      <div className="w-full pt-6">
        {props.loading ? (
          <div className="py-10 text-center text-[13px] text-muted-foreground">
            {t('common.loading')}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-muted-foreground">
            {searchQuery.trim()
              ? t('home.searchPathsEmpty')
              : t('home.assignedRoutesEmpty')}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map((destination, i) => {
              return (
                <motion.div
                  key={destination.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03, duration: 0.3 }}
                  className="group relative rounded-xl border border-border bg-card/80 hover:border-foreground/40 hover:bg-accent transition-all"
                >
                  <button
                    type="button"
                    onClick={() => props.onOpen(destination)}
                    className="w-full text-left px-4 py-4"
                  >
                    <div className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground mb-2">
                      {destination.ownerLabel}
                    </div>
                    <div className="text-[15px] font-semibold text-foreground leading-snug">
                      {destination.title}
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed line-clamp-2">
                      {destination.summary}
                    </p>
                    <div className="mt-3 flex items-center gap-1 text-[11px] text-foreground/80 opacity-0 group-hover:opacity-100 transition-opacity">
                      {t('home.destinationStart')}
                      <ArrowRight className="size-3" />
                    </div>
                  </button>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
