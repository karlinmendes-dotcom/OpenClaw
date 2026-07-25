'use client';

import { useState, useCallback } from 'react';
import { saveAs } from 'file-saver';
import { toast } from 'sonner';
import { useStageStore } from '@/lib/store/stage';
import { useI18n } from '@/lib/hooks/use-i18n';
import { createLogger } from '@/lib/logger';
import {
  buildClassroomZipFromStage,
  exportClassroomZipByStageId,
} from './classroom-zip-build';

const log = createLogger('ExportClassroom');

export { inlineSceneContent } from './classroom-zip-build';

export function useExportClassroom() {
  const [exporting, setExporting] = useState(false);
  const { t } = useI18n();

  const exportClassroomZip = useCallback(async () => {
    const { stage, scenes } = useStageStore.getState();
    if (!stage?.id || scenes.length === 0) return;

    setExporting(true);
    const toastId = toast.loading(t('export.exporting'));

    try {
      const result = await buildClassroomZipFromStage(stage, scenes);
      saveAs(result.blob, result.filename);

      if (result.inlineFailed.length > 0) {
        const hosts = [
          ...new Set(
            result.inlineFailed.map((f) => {
              try {
                return new URL(f.url).host;
              } catch {
                return f.url;
              }
            }),
          ),
        ];
        toast.warning(t('export.inlinePartial', { count: result.inlineFailed.length }), {
          description: hosts.join(', '),
        });
      }
      toast.success(t('export.exportSuccess'), { id: toastId });
    } catch (error) {
      log.error('Classroom ZIP export failed:', error);
      toast.error(t('export.exportFailed'), { id: toastId });
    } finally {
      setExporting(false);
    }
  }, [t]);

  const exportClassroomZipById = useCallback(
    async (stageId: string) => {
      setExporting(true);
      const toastId = toast.loading(t('export.exporting'));
      try {
        const result = await exportClassroomZipByStageId(stageId);
        if (result.inlineFailed.length > 0) {
          const hosts = [
            ...new Set(
              result.inlineFailed.map((f) => {
                try {
                  return new URL(f.url).host;
                } catch {
                  return f.url;
                }
              }),
            ),
          ];
          toast.warning(t('export.inlinePartial', { count: result.inlineFailed.length }), {
            description: hosts.join(', '),
          });
        }
        toast.success(t('export.exportSuccess'), { id: toastId });
      } catch (error) {
        log.error('Classroom ZIP export failed:', error);
        if (error instanceof Error && error.message === 'STAGE_NOT_FOUND') {
          toast.error(t('home.exportRouteMissing'), { id: toastId });
        } else {
          toast.error(t('export.exportFailed'), { id: toastId });
        }
      } finally {
        setExporting(false);
      }
    },
    [t],
  );

  return { exporting, exportClassroomZip, exportClassroomZipById };
}
