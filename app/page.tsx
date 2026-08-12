'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowUp,
  Check,
  ChevronDown,
  ImagePlus,
  LayoutDashboard,
  LogOut,
  Pencil,
  Settings,
  Shield,
  Sun,
  Moon,
  Monitor,
  ChevronUp,
  Users,
} from 'lucide-react';
import { useI18n } from '@/lib/hooks/use-i18n';
import { LanguageSwitcher } from '@/components/language-switcher';
import { createLogger } from '@/lib/logger';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Textarea as UITextarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { SettingsDialog } from '@/components/settings';
import { GenerationToolbar } from '@/components/generation/generation-toolbar';
import { BrandDnaAuthoring } from '@/components/generation/brand-dna-authoring';
import type { BrandProfile } from '@/lib/types/brand';
import { isBrandProfileConfigured } from '@/lib/types/brand';
import { useTheme } from '@/lib/hooks/use-theme';
import { useAuth } from '@/lib/hooks/use-auth';
import { canAccessAdmin, canConfigureAi, canReadClientDashboards } from '@/lib/firebase/roles';
import { isDemoMode } from '@/lib/config/feature-flags';
import { nanoid } from 'nanoid';
import { deleteDocumentBlob, storeDocumentBlob } from '@/lib/utils/image-storage';
import { normalizeDocumentMimeType } from '@/lib/document/mime';
import { dedupeCourseMaterialFiles } from '@/lib/document/course-materials';
import type {
  SelectedCourseMaterial,
  SessionDocumentSource,
  UserRequirements,
} from '@/lib/types/generation';
import { useSettingsStore } from '@/lib/store/settings';
import { hasUsableLLMProvider } from '@/lib/store/settings-validation';
import { useUserProfileStore, AVATAR_OPTIONS } from '@/lib/store/user-profile';
import { useMediaGenerationStore } from '@/lib/store/media-generation';
import { toast } from 'sonner';
import { useDraftCache } from '@/lib/hooks/use-draft-cache';
import { SpeechButton } from '@/components/audio/speech-button';
import { useImportClassroom } from '@/lib/import/use-import-classroom';
import { DestinationCatalog } from '@/components/home/destination-catalog';
import { AssignedPathsLibrary } from '@/components/home/assigned-paths-library';
import { FreeRequestPanel } from '@/components/home/free-request-panel';
import { MarketingLandingShell } from '@/components/marketing/landing-shell';
import type { KnowledgeDestination } from '@/lib/mpe/destinations';
import { LEARNING_CONTEXT_MAX_CHARS } from '@/lib/firebase/types';

const log = createLogger('Home');

const WEB_SEARCH_STORAGE_KEY = 'webSearchEnabled';
const INTERACTIVE_MODE_STORAGE_KEY = 'interactiveModeEnabled';
const MPE_MODE_STORAGE_KEY = 'mpeModeEnabled';

interface FormState {
  courseMaterials: SelectedCourseMaterial[];
  requirement: string;
  webSearch: boolean;
  interactiveMode: boolean;
  vocationalTestMode: boolean;
  mpeMode: boolean;
  destinationId?: string;
}

const initialFormState: FormState = {
  courseMaterials: [],
  requirement: '',
  webSearch: false,
  interactiveMode: false,
  vocationalTestMode: false,
  mpeMode: true,
};

function HomePage() {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const { user, enabled: authEnabled, loading: authLoading, signOut } = useAuth();
  const demoMode = isDemoMode();
  // Demo: any logged-in role (including learner) can use free-request generation
  // when providers are configured server-side / in settings.
  const showAiSettings = !authEnabled || canConfigureAi(user) || demoMode;
  const showAdmin = authEnabled && canAccessAdmin(user);
  const showDashboard = authEnabled && Boolean(user);
  const showTeamDashboard =
    authEnabled && Boolean(user?.clientId && canReadClientDashboards(user, user.clientId));
  const isLearnerView = authEnabled && user?.role === 'learner' && !demoMode;
  const showFreeRequest = demoMode ? Boolean(!authEnabled || user) : !isLearnerView;
  const [form, setForm] = useState<FormState>(initialFormState);
  const [brandProfile, setBrandProfile] = useState<BrandProfile | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<
    import('@/lib/types/settings').SettingsSection | undefined
  >(undefined);
  const [destinations, setDestinations] = useState<KnowledgeDestination[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);

  // Draft cache for requirement text
  const { cachedValue: cachedRequirement, updateCache: updateRequirementCache } =
    useDraftCache<string>({ key: 'requirementDraft' });

  // A usable LLM provider exists ⇒ a concrete model is always selected (#580
  // invariant). Gate generation on this single condition (state A vs B)
  // instead of inspecting modelId directly.
  const providersConfig = useSettingsStore((s) => s.providersConfig);
  const hasUsableProvider = hasUsableLLMProvider(providersConfig);

  // Hydrate client-only state after mount (avoids SSR mismatch)
  useEffect(() => {
    try {
      const savedWebSearch = localStorage.getItem(WEB_SEARCH_STORAGE_KEY);
      const savedInteractiveMode = localStorage.getItem(INTERACTIVE_MODE_STORAGE_KEY);
      const savedMpeMode = localStorage.getItem(MPE_MODE_STORAGE_KEY);
      const updates: Partial<FormState> = {};
      if (savedWebSearch === 'true') updates.webSearch = true;
      if (savedInteractiveMode === 'true') updates.interactiveMode = true;
      if (savedMpeMode === 'true') updates.mpeMode = true;
      if (Object.keys(updates).length > 0) {
        setForm((prev) => ({ ...prev, ...updates }));
      }
    } catch {
      /* localStorage unavailable */
    }
  }, []);

  // Restore requirement draft from localStorage on mount. The previous derived-state
  // pattern initialised `prev` from the cached value itself, so on the first client
  // render the comparison was always equal and the restore never fired. Use an effect
  // so the cache is hydrated into the form once we know the live requirement is empty.
  const draftRestoredRef = useRef(false);
  useEffect(() => {
    if (draftRestoredRef.current) return;
    if (!cachedRequirement) return;
    draftRestoredRef.current = true;
    setForm((prev) => (prev.requirement ? prev : { ...prev, requirement: cachedRequirement }));
  }, [cachedRequirement]);

  const [themeOpen, setThemeOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Close dropdowns when clicking outside
  useEffect(() => {
    if (!themeOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setThemeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [themeOpen]);

  const { importing, fileInputRef, triggerFileSelect, handleFileChange } = useImportClassroom();

  useEffect(() => {
    // Clear stale media store to prevent cross-course thumbnail contamination.
    useMediaGenerationStore.getState().revokeObjectUrls();
    useMediaGenerationStore.setState({ tasks: {} });
  }, []);

  const updateForm = <K extends keyof FormState>(field: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    try {
      if (field === 'webSearch') localStorage.setItem(WEB_SEARCH_STORAGE_KEY, String(value));
      if (field === 'interactiveMode')
        localStorage.setItem(INTERACTIVE_MODE_STORAGE_KEY, String(value));
      if (field === 'mpeMode') localStorage.setItem(MPE_MODE_STORAGE_KEY, String(value));
      if (field === 'requirement') updateRequirementCache(value as string);
    } catch {
      /* ignore */
    }
  };

  const addCourseMaterials = (files: File[]) => {
    setForm((prev) => {
      const dedupedFiles = dedupeCourseMaterialFiles(prev.courseMaterials, files);
      const startOrder = prev.courseMaterials.length + 1;
      const additions = dedupedFiles.map((file, index) => ({
        id: nanoid(8),
        file,
        name: file.name,
        size: file.size,
        lastModified: file.lastModified,
        type: file.type,
        order: startOrder + index,
      }));

      return additions.length > 0
        ? { ...prev, courseMaterials: [...prev.courseMaterials, ...additions] }
        : prev;
    });
  };

  const removeCourseMaterial = (id: string) => {
    setForm((prev) => ({
      ...prev,
      courseMaterials: prev.courseMaterials
        .filter((item) => item.id !== id)
        .map((item, index) => ({ ...item, order: index + 1 })),
    }));
  };

  const handleGenerate = async (overrides?: {
    requirement?: string;
    mpeMode?: boolean;
    destinationId?: string | null;
    brandProfile?: BrandProfile | null;
    pathId?: string;
  }) => {
    // No model/provider guard here: generation is gated by `canGenerate`
    // (requires a usable provider), and under the #580 invariant a usable
    // provider always has a concrete model. State A (no usable provider)
    // surfaces through the toolbar's single Configure-Provider affordance.
    const requirement = (overrides?.requirement ?? form.requirement).trim();
    const mpeMode = overrides?.mpeMode ?? form.mpeMode;
    const destinationId =
      overrides && 'destinationId' in overrides
        ? overrides.destinationId || undefined
        : form.destinationId;

    if (!requirement) {
      setError(t('upload.requirementRequired'));
      return;
    }

    if (!hasUsableProvider) {
      if (!showAiSettings) {
        setError('No hay rutas disponibles o la plataforma aún no está configurada.');
        return;
      }
      setError(t('home.needProvider'));
      setSettingsOpen(true);
      return;
    }

    setError(null);

    try {
      const userProfile = useUserProfileStore.getState();
      const learningContext =
        userProfile.learningContext?.trim() || userProfile.bio?.trim() || undefined;
      const requirements: UserRequirements = {
        requirement,
        userNickname: userProfile.nickname || undefined,
        userBio: learningContext,
        webSearch: form.webSearch || mpeMode || undefined,
        interactiveMode: mpeMode
          ? false
          : form.vocationalTestMode
            ? true
            : form.interactiveMode,
        ...(form.vocationalTestMode && !mpeMode ? { taskEngineMode: true } : {}),
        ...(mpeMode ? { mpeMode: true } : {}),
        ...(destinationId ? { destinationId } : {}),
      };

      let documentSources: SessionDocumentSource[] | undefined;
      let pdfProviderId: string | undefined;
      let pdfProviderConfig:
        | { apiKey?: string; baseUrl?: string; accessKeyId?: string; accessKeySecret?: string }
        | undefined;

      if (form.courseMaterials.length > 0) {
        const settings = useSettingsStore.getState();
        pdfProviderId = settings.pdfProviderId;
        const providerCfg = settings.pdfProvidersConfig?.[settings.pdfProviderId];
        if (providerCfg) {
          pdfProviderConfig = {
            apiKey: providerCfg.apiKey,
            baseUrl: providerCfg.baseUrl,
            accessKeyId: providerCfg.accessKeyId,
            accessKeySecret: providerCfg.accessKeySecret,
          };
        }

        const storedDocumentKeys: string[] = [];
        try {
          documentSources = [];
          const orderedMaterials = [...form.courseMaterials].sort((a, b) => a.order - b.order);
          for (const [index, item] of orderedMaterials.entries()) {
            const storageKey = await storeDocumentBlob(item.file);
            storedDocumentKeys.push(storageKey);
            documentSources.push({
              id: item.id,
              name: item.name,
              size: item.size,
              lastModified: item.lastModified,
              mimeType: normalizeDocumentMimeType({
                mimeType: item.file.type,
                fileName: item.file.name,
              }),
              order: index + 1,
              storageKey,
              providerId: pdfProviderId,
            });
          }
        } catch (error) {
          await Promise.allSettled(storedDocumentKeys.map((key) => deleteDocumentBlob(key)));
          throw error;
        }
      }

      const effectiveBrand =
        overrides?.brandProfile !== undefined ? overrides.brandProfile : brandProfile;

      const sessionState = {
        sessionId: nanoid(),
        requirements,
        pdfText: '',
        pdfImages: [],
        imageStorageIds: [],
        documentSources,
        // Backward-compatible single-document fields for previously saved sessions.
        pdfStorageKey: documentSources?.[0]?.storageKey,
        pdfFileName: documentSources?.[0]?.name,
        documentMimeType: documentSources?.[0]?.mimeType,
        pdfProviderId,
        pdfProviderConfig,
        sceneOutlines: null,
        currentStep: 'generating' as const,
        ...(isBrandProfileConfigured(effectiveBrand)
          ? {
              brandProfile: { ...effectiveBrand!, detected: true },
              // Confirmed in Home authoring — skip full-page brand review in preview.
              brandReviewConfirmed: true,
            }
          : {}),
        ...(overrides?.pathId || destinationId
          ? { pathId: overrides?.pathId || destinationId }
          : {}),
      };
      sessionStorage.setItem('generationSession', JSON.stringify(sessionState));

      router.push('/generation-preview');
    } catch (err) {
      log.error('Error preparing generation:', err);
      setError(err instanceof Error ? err.message : t('upload.generateFailed'));
    }
  };

  const openClassroom = (destination: KnowledgeDestination) => {
    if (destination.classroomId) {
      router.push(`/classroom/${destination.classroomId}`);
      return;
    }
    if (isLearnerView) {
      toast.error(t('home.pathNotReady'));
      return;
    }
    void handleGenerate({
      requirement: destination.requirementPrompt,
      mpeMode: true,
      destinationId: destination.id,
      pathId: destination.id,
      brandProfile: destination.brandProfile ?? null,
    });
  };

  const startFromDestination = (destination: KnowledgeDestination) => {
    openClassroom(destination);
  };

  const canGenerate = !!form.requirement.trim() && hasUsableProvider && showAiSettings;

  useEffect(() => {
    if (authLoading) return;
    // Safety: HomePage only mounts when signed in; if session drops, go to landing.
    if (authEnabled && !user) {
      router.replace('/');
    }
  }, [authLoading, authEnabled, user, router]);

  useEffect(() => {
    // Wait for AuthProvider to settle. Fetching while `user` is still null
    // races the session cookie and produces a noisy 401 on every cold load.
    if (authLoading) return;
    if (authEnabled && !user) {
      setDestinations([]);
      setCatalogLoading(false);
      return;
    }

    let cancelled = false;
    setCatalogLoading(true);
    void fetch('/api/catalog/destinations', { cache: 'no-store', credentials: 'same-origin' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error ?? 'Catalog failed');
        if (!cancelled) setDestinations(data.destinations ?? []);
      })
      .catch((err) => {
        log.error('Failed to load catalog:', err);
        if (!cancelled) setDestinations([]);
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, authEnabled, user?.uid, user?.role, user?.clientId]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (canGenerate) handleGenerate();
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-background text-foreground flex flex-col items-center p-4 pt-16 md:p-8 md:pt-16 overflow-x-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept=".zip"
        onChange={handleFileChange}
        className="hidden"
      />
      {/* ═══ Top-right pill (unchanged) ═══ */}
      <div
        ref={toolbarRef}
        className="fixed top-4 right-4 z-50 flex items-center gap-1 bg-card/80 backdrop-blur-md px-2 py-1.5 rounded-full border border-border shadow-sm"
      >
        {showDashboard && (
          <>
            <button
              onClick={() => router.push('/dashboard')}
              className="p-2 rounded-full text-muted-foreground hover:bg-background hover:text-foreground hover:shadow-sm transition-all"
              title="Mi progreso"
            >
              <LayoutDashboard className="w-4 h-4" />
            </button>
            {showTeamDashboard && (
              <button
                onClick={() => router.push('/dashboard/team')}
                className="p-2 rounded-full text-muted-foreground hover:bg-background hover:text-foreground hover:shadow-sm transition-all"
                title="Dashboard de equipo"
              >
                <Users className="w-4 h-4" />
              </button>
            )}
            <div className="w-[1px] h-4 bg-border" />
          </>
        )}
        {showAdmin && (
          <>
            <button
              onClick={() => router.push('/admin')}
              className="p-2 rounded-full text-muted-foreground hover:bg-background hover:text-foreground hover:shadow-sm transition-all"
              title="Administración"
            >
              <Shield className="w-4 h-4" />
            </button>
            <div className="w-[1px] h-4 bg-border" />
          </>
        )}

        {/* Language — not shown to end users (learners) */}
        {!isLearnerView && <LanguageSwitcher onOpen={() => setThemeOpen(false)} />}

        {!isLearnerView && <div className="w-[1px] h-4 bg-border" />}

        {/* Theme Selector */}
        <div className="relative">
          <button
            onClick={() => {
              setThemeOpen(!themeOpen);
            }}
            className="p-2 rounded-full text-muted-foreground hover:bg-background hover:text-foreground hover:shadow-sm transition-all"
          >
            {theme === 'light' && <Sun className="w-4 h-4" />}
            {theme === 'dark' && <Moon className="w-4 h-4" />}
            {theme === 'system' && <Monitor className="w-4 h-4" />}
          </button>
          {themeOpen && (
            <div className="absolute top-full mt-2 right-0 bg-popover border border-border rounded-lg shadow-lg overflow-hidden z-50 min-w-[140px]">
              <button
                onClick={() => {
                  setTheme('light');
                  setThemeOpen(false);
                }}
                className={cn(
                  'w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors flex items-center gap-2',
                  theme === 'light' && 'bg-primary/10 text-primary',
                )}
              >
                <Sun className="w-4 h-4" />
                {t('settings.themeOptions.light')}
              </button>
              <button
                onClick={() => {
                  setTheme('dark');
                  setThemeOpen(false);
                }}
                className={cn(
                  'w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors flex items-center gap-2',
                  theme === 'dark' && 'bg-primary/10 text-primary',
                )}
              >
                <Moon className="w-4 h-4" />
                {t('settings.themeOptions.dark')}
              </button>
              <button
                onClick={() => {
                  setTheme('system');
                  setThemeOpen(false);
                }}
                className={cn(
                  'w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors flex items-center gap-2',
                  theme === 'system' && 'bg-primary/10 text-primary',
                )}
              >
                <Monitor className="w-4 h-4" />
                {t('settings.themeOptions.system')}
              </button>
            </div>
          )}
        </div>

        {showAiSettings && (
          <>
            <div className="w-[1px] h-4 bg-border" />
            <button
              onClick={() => setSettingsOpen(true)}
              className="p-2 rounded-full text-muted-foreground hover:bg-background hover:text-foreground hover:shadow-sm transition-all group"
            >
              <Settings className="w-4 h-4 group-hover:rotate-90 transition-transform duration-500" />
            </button>
          </>
        )}

        {authEnabled && user && (
          <>
            <div className="w-[1px] h-4 bg-border" />
            <button
              onClick={() => void signOut().then(() => router.push('/login'))}
              className="p-2 rounded-full text-muted-foreground hover:bg-background hover:text-foreground hover:shadow-sm transition-all"
              title="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
      {showAiSettings && (
        <SettingsDialog
          open={settingsOpen}
          onOpenChange={(open) => {
            setSettingsOpen(open);
            if (!open) setSettingsSection(undefined);
          }}
          initialSection={settingsSection}
        />
      )}

      {/* ═══ Background — Multiversica atmosphere ═══ */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(255,255,255,0.06),_transparent_55%)] dark:opacity-100 opacity-40" />
        <div className="absolute -top-24 left-1/2 h-[28rem] w-[42rem] -translate-x-1/2 rounded-full bg-foreground/[0.04] blur-3xl" />
        <div className="absolute inset-0 hidden dark:block bg-[linear-gradient(to_bottom,transparent,rgba(0,0,0,0.35))]" />
      </div>

      {/* ═══ Hero: brand + destinations ═══ */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="relative z-20 w-full max-w-[880px] flex flex-col items-center mt-[6vh]"
      >
        <motion.img
          src="/logo-multiversica.png"
          alt="Multiversica"
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.08, type: 'spring', stiffness: 200, damping: 20 }}
          className="h-16 md:h-20 mb-5 invert dark:invert-0"
        />

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="font-[family-name:var(--font-mv-display)] text-center text-lg md:text-xl text-foreground tracking-tight mb-10 max-w-md"
        >
          {t('home.slogan')}
        </motion.p>

        {demoMode && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.22 }}
            className="mb-8 w-full max-w-lg rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-center"
            role="status"
          >
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
              {t('home.demoBannerTitle')}
            </p>
            <p className="mt-1 text-xs text-amber-800/90 dark:text-amber-100/80">
              {t('home.demoBannerHint')}
            </p>
          </motion.div>
        )}

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.28 }}
          className="w-full space-y-6"
        >
          {!isLearnerView && (
            <DestinationCatalog
              destinations={destinations}
              onStart={startFromDestination}
              disabled={!hasUsableProvider}
              labels={{
                sectionTitle: t('home.destinationsTitle'),
                sectionHint: catalogLoading
                  ? 'Cargando rutas…'
                  : destinations.length === 0
                    ? t('home.destinationsHint')
                    : t('home.destinationsHint'),
                evidence: t('home.destinationEvidence'),
                transfer: t('home.destinationTransfer'),
                start: t('home.destinationStart'),
                owner: t('home.destinationOwner'),
              }}
            />
          )}

          {showFreeRequest && (
            <FreeRequestPanel
              title={demoMode ? t('home.demoFreeRequestTitle') : t('home.freeRequestTitle')}
              hint={demoMode ? t('home.demoFreeRequestHint') : t('home.freeRequestHint')}
            >
              <div className="rounded-xl border border-border bg-card/80 overflow-hidden">
                <div className="px-3 pt-3">
                  <GreetingBar />
                </div>
                <div className="px-3 pt-2 space-y-1.5">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Contexto de autoría (roles, procesos, riesgos)
                  </label>
                  <AuthoringContextField />
                  <p className="text-[10px] text-muted-foreground">
                    Para crear rutas. Tras publicar, también puedes editarlo en Admin → Rutas.
                  </p>
                </div>
                <div className="px-3 pt-2">
                  <BrandDnaAuthoring value={brandProfile} onChange={setBrandProfile} />
                </div>
                <textarea
                  ref={textareaRef}
                  placeholder={t('upload.requirementPlaceholder')}
                  className="w-full resize-none border-0 bg-transparent px-4 pt-2 pb-2 text-[13px] leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none min-h-[100px] max-h-[240px]"
                  value={form.requirement}
                  onChange={(e) => updateForm('requirement', e.target.value)}
                  onKeyDown={handleKeyDown}
                  rows={3}
                />
                <div className="px-3 pb-3 flex items-end gap-2">
                  <div className="flex-1 min-w-0">
                    <GenerationToolbar
                      webSearch={form.webSearch}
                      onWebSearchChange={(v) => updateForm('webSearch', v)}
                      onSettingsOpen={(section) => {
                        if (!showAiSettings) return;
                        setSettingsSection(section);
                        setSettingsOpen(true);
                      }}
                      courseMaterials={form.courseMaterials}
                      onCourseMaterialsAdd={addCourseMaterials}
                      onCourseMaterialRemove={removeCourseMaterial}
                      onPdfError={setError}
                    />
                  </div>
                  <SpeechButton
                    size="md"
                    onTranscription={(text) => {
                      setForm((prev) => {
                        const next = prev.requirement + (prev.requirement ? ' ' : '') + text;
                        updateRequirementCache(next);
                        return { ...prev, requirement: next };
                      });
                    }}
                  />
                  <button
                    onClick={() => void handleGenerate({ mpeMode: true, destinationId: null })}
                    disabled={!canGenerate}
                    className={cn(
                      'shrink-0 h-8 rounded-lg flex items-center justify-center gap-1.5 transition-all px-3',
                      canGenerate
                        ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                        : 'bg-muted text-muted-foreground cursor-not-allowed',
                    )}
                  >
                    <span className="text-xs font-medium">{t('home.destinationStart')}</span>
                    <ArrowUp className="size-3.5" />
                  </button>
                </div>
              </div>
            </FreeRequestPanel>
          )}
        </motion.div>

        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-3 w-full p-3 bg-red-500/10 border border-red-500/30 rounded-lg"
            >
              <p className="text-sm text-red-300">{error}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Assigned paths library — search / import / export */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.35 }}
        className="relative z-10 mt-10 w-full flex flex-col items-center px-0"
      >
        <AssignedPathsLibrary
          destinations={destinations}
          loading={catalogLoading}
          canManage={!isLearnerView}
          importing={importing}
          onOpen={startFromDestination}
          onImport={triggerFileSelect}
        />
      </motion.div>

      {/* Footer — flows with content, at the very end */}
      <div className="mt-auto pt-12 pb-4 text-center text-xs text-muted-foreground">
        Multiversica
      </div>
    </div>
  );
}

function AuthoringContextField() {
  const { enabled: authEnabled, user } = useAuth();
  const learningContext = useUserProfileStore((s) => s.learningContext);
  const bio = useUserProfileStore((s) => s.bio);
  const setLearningContext = useUserProfileStore((s) => s.setLearningContext);
  const effectiveContext = learningContext || bio;
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleSync = (text: string) => {
    if (!authEnabled || !user) return;
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      void fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ learningContext: text }),
      }).catch(() => undefined);
    }, 800);
  };

  return (
    <>
      <UITextarea
        value={effectiveContext}
        onChange={(e) => {
          const next = e.target.value.slice(0, LEARNING_CONTEXT_MAX_CHARS);
          setLearningContext(next);
          scheduleSync(next);
        }}
        placeholder="Roles objetivo, procesos, riesgos, excepciones y criterios de transferencia que debe cubrir la ruta…"
        maxLength={LEARNING_CONTEXT_MAX_CHARS}
        rows={5}
        className="text-xs min-h-[100px] max-h-[220px]"
      />
      <div className="text-[10px] text-muted-foreground text-right">
        {effectiveContext.length}/{LEARNING_CONTEXT_MAX_CHARS}
      </div>
    </>
  );
}

// ─── Greeting Bar — avatar + "Hi, Name", click to edit in-place ────
const MAX_AVATAR_SIZE = 5 * 1024 * 1024;

function isCustomAvatar(src: string) {
  return src.startsWith('data:');
}

function GreetingBar() {
  const { t } = useI18n();
  const avatar = useUserProfileStore((s) => s.avatar);
  const nickname = useUserProfileStore((s) => s.nickname);
  const setAvatar = useUserProfileStore((s) => s.setAvatar);
  const setNickname = useUserProfileStore((s) => s.setNickname);

  const [open, setOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const displayName = nickname || t('profile.defaultNickname');

  // Click-outside to collapse
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setEditingName(false);
        setAvatarPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const startEditName = () => {
    setNameDraft(nickname);
    setEditingName(true);
    setTimeout(() => nameInputRef.current?.focus(), 50);
  };

  const commitName = () => {
    setNickname(nameDraft.trim());
    setEditingName(false);
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_AVATAR_SIZE) {
      toast.error(t('profile.fileTooLarge'));
      return;
    }
    if (!file.type.startsWith('image/')) {
      toast.error(t('profile.invalidFileType'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const ctx = canvas.getContext('2d')!;
        const scale = Math.max(128 / img.width, 128 / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (128 - w) / 2, (128 - h) / 2, w, h);
        setAvatar(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div ref={containerRef} className="relative pl-4 pr-2 pt-3.5 pb-1 w-auto">
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleAvatarUpload}
      />

      {/* ── Collapsed pill (always in flow) ── */}
      {!open && (
        <div
          className="flex items-center gap-2.5 cursor-pointer transition-all duration-200 group rounded-full px-2.5 py-1.5 border border-border text-muted-foreground hover:text-foreground hover:bg-muted/80 active:scale-[0.97]"
          onClick={() => setOpen(true)}
        >
          <div className="shrink-0 relative">
            <div className="size-8 rounded-full overflow-hidden ring-[1.5px] ring-border group-hover:ring-muted-foreground/50 transition-all duration-300">
              <img src={avatar} alt="" className="size-full object-cover" />
            </div>
            <div className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full bg-muted border border-border flex items-center justify-center opacity-60 group-hover:opacity-100 transition-opacity">
              <Pencil className="size-[7px] text-muted-foreground" />
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="leading-none select-none flex items-center gap-1">
                  <span className="text-[13px] font-semibold text-foreground group-hover:text-foreground transition-colors">
                    {t('home.greetingWithName', { name: displayName })}
                  </span>
                  <ChevronDown className="size-3 text-muted-foreground/70 group-hover:text-muted-foreground transition-colors shrink-0" />
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={4}>
                {t('profile.editTooltip')}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      )}

      {/* ── Expanded panel (absolute, floating) ── */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
            className="absolute left-4 top-3.5 z-50 w-64"
          >
            <div className="rounded-2xl bg-popover/95 backdrop-blur-sm ring-1 ring-black/[0.04] dark:ring-white/[0.06] shadow-[0_1px_8px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_1px_8px_-2px_rgba(0,0,0,0.3)] px-2.5 py-2">
              {/* ── Row: avatar + name ── */}
              <div
                className="flex items-center gap-2.5 cursor-pointer transition-all duration-200"
                onClick={() => {
                  setOpen(false);
                  setEditingName(false);
                  setAvatarPickerOpen(false);
                }}
              >
                {/* Avatar */}
                <div
                  className="shrink-0 relative cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    setAvatarPickerOpen(!avatarPickerOpen);
                  }}
                >
                  <div className="size-8 rounded-full overflow-hidden ring-[1.5px] ring-primary/50 transition-all duration-300">
                    <img src={avatar} alt="" className="size-full object-cover" />
                  </div>
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full bg-popover border border-border/60 flex items-center justify-center"
                  >
                    <ChevronDown
                      className={cn(
                        'size-2 text-muted-foreground/70 transition-transform duration-200',
                        avatarPickerOpen && 'rotate-180',
                      )}
                    />
                  </motion.div>
                </div>

                {/* Text */}
                <div className="flex-1 min-w-0">
                  {editingName ? (
                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        ref={nameInputRef}
                        value={nameDraft}
                        onChange={(e) => setNameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitName();
                          if (e.key === 'Escape') {
                            setEditingName(false);
                          }
                        }}
                        onBlur={commitName}
                        maxLength={80}
                        placeholder={t('profile.defaultNickname')}
                        className="flex-1 min-w-0 h-6 bg-transparent border-b border-border/80 text-[13px] font-semibold text-foreground outline-none placeholder:text-muted-foreground/40"
                      />
                      <button
                        onClick={commitName}
                        className="shrink-0 size-5 rounded flex items-center justify-center text-primary hover:bg-primary/10"
                      >
                        <Check className="size-3" />
                      </button>
                    </div>
                  ) : (
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        startEditName();
                      }}
                      className="group/name inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span className="text-[13px] font-semibold text-foreground/85 group-hover/name:text-foreground transition-colors">
                        {displayName}
                      </span>
                      <Pencil className="size-2.5 text-muted-foreground/30 opacity-0 group-hover/name:opacity-100 transition-opacity" />
                    </span>
                  )}
                </div>

                {/* Collapse arrow */}
                <motion.div
                  initial={{ opacity: 0, y: -2 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="shrink-0 size-6 rounded-full flex items-center justify-center hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
                >
                  <ChevronUp className="size-3.5 text-muted-foreground/50" />
                </motion.div>
              </div>

              {/* ── Expandable content ── */}
              <div className="pt-2" onClick={(e) => e.stopPropagation()}>
                {/* Avatar picker */}
                <AnimatePresence>
                  {avatarPickerOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.15, ease: 'easeInOut' }}
                      className="overflow-hidden"
                    >
                      <div className="p-1 pb-2.5 flex items-center gap-1.5 flex-wrap">
                        {AVATAR_OPTIONS.map((url) => (
                          <button
                            key={url}
                            onClick={() => setAvatar(url)}
                            className={cn(
                              'size-7 rounded-full overflow-hidden bg-muted cursor-pointer transition-all duration-150',
                              'hover:scale-110 active:scale-95',
                              avatar === url
                                ? 'ring-2 ring-primary ring-offset-0'
                                : 'hover:ring-1 hover:ring-muted-foreground/30',
                            )}
                          >
                            <img src={url} alt="" className="size-full" />
                          </button>
                        ))}
                        <label
                          className={cn(
                            'size-7 rounded-full flex items-center justify-center cursor-pointer transition-all duration-150 border border-dashed',
                            'hover:scale-110 active:scale-95',
                            isCustomAvatar(avatar)
                              ? 'ring-2 ring-primary ring-offset-0 border-primary/50 bg-primary/10'
                              : 'border-muted-foreground/30 text-muted-foreground/50 hover:border-muted-foreground/50',
                          )}
                          onClick={() => avatarInputRef.current?.click()}
                          title={t('profile.uploadAvatar')}
                        >
                          <ImagePlus className="size-3" />
                        </label>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function Page() {
  const { user, enabled: authEnabled, loading: authLoading } = useAuth();

  // Signed-out visitors see the public marketing landing at `/`.
  // Local/dev without Firebase auth keeps the app home.
  if (authEnabled && authLoading) {
    return <div className="min-h-screen bg-[#0b1c24]" aria-busy="true" />;
  }
  if (authEnabled && !user) {
    return <MarketingLandingShell />;
  }

  return <HomePage />;
}
