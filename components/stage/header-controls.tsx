'use client';

import { useState } from 'react';
import {
  Monitor,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { useI18n } from '@/lib/hooks/use-i18n';
import { useTheme } from '@/lib/hooks/use-theme';
import { LanguageSwitcher } from '../language-switcher';
import { SettingsDialog } from '../settings';
import { useAuth } from '@/lib/hooks/use-auth';
import { canConfigureAi } from '@/lib/firebase/roles';
import { isDemoMode } from '@/lib/config/feature-flags';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { StageMode } from '@/lib/types/stage';

interface HeaderControlsProps {
  readonly mode?: StageMode;
  readonly canEdit?: boolean;
  readonly onToggleEditMode?: () => void;
  /**
   * `default` — the chunky h-9 pill used in the playback Stage Header.
   * `compact` — slightly tighter padding for embedding in CommandBar's
   * right slot (Pro mode chrome already eats height, so the pill backs
   * off ring weight / blur to keep the CommandBar quiet).
   */
  readonly variant?: 'default' | 'compact';
}

/**
 * Stage-level global controls: language picker, theme picker, settings
 * modal trigger, and the Pro Switch. Path downloads (PPTX / ZIP) are
 * intentionally absent — they live only in the admin panel.
 */
export function HeaderControls({
  mode,
  canEdit,
  onToggleEditMode,
  variant = 'default',
}: HeaderControlsProps) {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const { user, enabled: authEnabled } = useAuth();
  const demoMode = isDemoMode();
  const showAiSettings = !authEnabled || canConfigureAi(user) || demoMode;
  const showLanguageSwitcher =
    !authEnabled || demoMode || (user != null && user.role !== 'learner');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const compact = variant === 'compact';

  return (
    <div className="flex items-center gap-4">
      <div
        className={cn(
          'shrink-0 flex items-center gap-1 backdrop-blur-md shadow-sm rounded-full',
          compact
            ? 'bg-muted/70 border border-border/60 px-1.5 py-1'
            : 'bg-card/60 border border-border/50 px-2 py-1.5',
        )}
      >
        {showLanguageSwitcher && <LanguageSwitcher />}

        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button
              className="p-2 rounded-full text-muted-foreground hover:bg-background hover:text-foreground hover:shadow-sm transition-all group"
              aria-label={t('settings.theme')}
            >
              {theme === 'light' && <Sun className="w-4 h-4" />}
              {theme === 'dark' && <Moon className="w-4 h-4" />}
              {theme === 'system' && <Monitor className="w-4 h-4" />}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8} className="min-w-[140px]">
            <DropdownMenuItem
              onSelect={() => setTheme('light')}
              className={cn(
                'cursor-pointer gap-2',
                theme === 'light' && 'bg-primary/10 text-primary',
              )}
            >
              <Sun className="w-4 h-4" />
              {t('settings.themeOptions.light')}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => setTheme('dark')}
              className={cn(
                'cursor-pointer gap-2',
                theme === 'dark' && 'bg-primary/10 text-primary',
              )}
            >
              <Moon className="w-4 h-4" />
              {t('settings.themeOptions.dark')}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => setTheme('system')}
              className={cn(
                'cursor-pointer gap-2',
                theme === 'system' && 'bg-primary/10 text-primary',
              )}
            >
              <Monitor className="w-4 h-4" />
              {t('settings.themeOptions.system')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {showAiSettings && (
          <button
            onClick={() => setSettingsOpen(true)}
            className="p-2 rounded-full text-muted-foreground hover:bg-background hover:text-foreground hover:shadow-sm transition-all group"
            aria-label={t('settings.title')}
          >
            <Settings className="w-4 h-4 group-hover:rotate-90 transition-transform duration-500" />
          </button>
        )}
      </div>

      {onToggleEditMode && showAiSettings && (
        <label
          className={cn(
            'shrink-0 inline-flex items-center gap-2.5 rounded-full border shadow-sm transition-colors duration-200',
            'bg-card/60 backdrop-blur-md',
            compact ? 'h-8 px-2.5' : 'h-9 px-3',
            mode === 'edit' ? 'border-primary/60' : 'border-border/50',
            !canEdit && mode !== 'edit'
              ? 'opacity-60 cursor-not-allowed'
              : 'cursor-pointer hover:border-primary/60',
          )}
          title={
            !canEdit && mode !== 'edit'
              ? t('stage.proModeDisabledHint')
              : mode === 'edit'
                ? t('stage.doneEditing')
                : t('stage.editCourse')
          }
        >
          <span
            className={cn(
              'text-[11px] font-bold uppercase tracking-[0.14em] tabular-nums select-none transition-colors duration-200',
              mode === 'edit' ? 'text-primary' : 'text-muted-foreground',
            )}
          >
            {t('edit.proMode')}
          </span>
          <Switch
            checked={mode === 'edit'}
            onCheckedChange={onToggleEditMode}
            disabled={!canEdit && mode !== 'edit'}
            aria-label={mode === 'edit' ? t('stage.doneEditing') : t('stage.editCourse')}
            className="data-[state=checked]:bg-primary"
          />
        </label>
      )}

      {showAiSettings && (
        <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      )}
    </div>
  );
}
