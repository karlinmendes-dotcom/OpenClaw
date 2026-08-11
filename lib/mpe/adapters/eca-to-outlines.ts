/**
 * Adaptador ECA → SceneOutline[] (puente MPE diseño → generación OpenMAIC).
 *
 * Mapa de correlación:
 * - Antes: Designer (`runDesignerAgent` / `PROMPT_IDS.MPE_DESIGNER`) produce `MpeEca`
 *   vía el orquestador `design-graph.ts` (tras Profiler → Investigator → Curator).
 * - Este módulo: aplana capas MPE (panorámica → conceptual → focal → integrativa)
 *   en `SceneOutline[]` consumibles por el pipeline de generación de slides/actions
 *   (OpenMAIC; fuera de estos archivos).
 * - Después: generación de materiales → sesión runtime → Evaluator (`evaluator.ts`)
 *   → Auditor OCC (`auditor.ts`).
 * - No llama LLM ni prompts `MPE_*`; solo transforma el blueprint ECA.
 */

import type { SceneOutline } from '@/lib/types/generation';
import type { MpeEca, MpeLayer, MpeSceneIntent } from '@/lib/mpe/types';
import { ensureOrientationIntro } from '@/lib/generation/orientation-intro';

/** Orden canónico de capas MPE al materializar escenas. */
const LAYER_ORDER: MpeLayer[] = ['panoramica', 'conceptual', 'focal', 'integrativa'];

/**
 * Mapea el tipo preferido de una intención de escena MPE al `type` de SceneOutline.
 * @param intent Escena dentro de una capa del ECA.
 */
function mapPreferredType(intent: MpeSceneIntent): SceneOutline['type'] {
  return intent.preferredType;
}

/**
 * Traduce widgets interactivos MPE (simulation, diagram, game, etc.) a
 * `widgetType` + `widgetOutline` de OpenMAIC. Sin efecto si no es `interactive`.
 * @param intent Escena con `preferredType` y opcional `widgetType`.
 */
function mapWidget(intent: MpeSceneIntent): Pick<SceneOutline, 'widgetType' | 'widgetOutline'> {
  if (intent.preferredType !== 'interactive' || !intent.widgetType) return {};
  switch (intent.widgetType) {
    case 'simulation':
      return {
        widgetType: 'simulation',
        widgetOutline: {
          concept: intent.title,
          keyVariables: intent.keyPoints.slice(0, 3),
        },
      };
    case 'diagram':
      return {
        widgetType: 'diagram',
        widgetOutline: { diagramType: 'flowchart', nodeCount: Math.max(4, intent.keyPoints.length) },
      };
    case 'game':
      return {
        widgetType: 'game',
        widgetOutline: {
          gameType: 'strategy',
          challenge: intent.description,
          playerControls: ['choose_action', 'submit_decision'],
        },
      };
    case 'procedural-skill':
      return {
        widgetType: 'procedural-skill',
        widgetOutline: {
          procedureType: 'operation',
          task: intent.title,
          tools: ['checklist'],
          steps: intent.keyPoints,
          successCriteria: ['Completar con criterio seguro'],
          errorConsequences: ['Requiere corrección y justificación'],
        },
      };
    case 'code':
      return {
        widgetType: 'code',
        widgetOutline: { language: 'python', challengeType: 'practice' },
      };
    case 'visualization3d':
      return {
        widgetType: 'visualization3d',
        widgetOutline: {
          visualizationType: 'custom',
          objects: intent.keyPoints.slice(0, 4),
          interactions: ['orbit'],
        },
      };
    default:
      return {};
  }
}

/**
 * Convierte un ECA MPE completo en lista ordenada de `SceneOutline` para generación.
 * Propaga metadatos MPE (`mpeLayer`, justificación, evidencia, criterios) a cada outline.
 * Escenas quiz reciben `quizConfig` por defecto; FLUX enriquece description/keyPoints.
 *
 * @param eca Blueprint del Designer (o `fallbackEca`).
 * @returns Outlines listos para el generador OpenMAIC (slides/actions fuera de este archivo).
 */
export function ecaToSceneOutlines(eca: MpeEca): SceneOutline[] {
  const outlines: SceneOutline[] = [];
  let order = 1;

  const layers = [...eca.layers].sort(
    (a, b) => LAYER_ORDER.indexOf(a.layer) - LAYER_ORDER.indexOf(b.layer),
  );

  for (const layer of layers) {
    for (const scene of layer.scenes) {
      const type = mapPreferredType(scene);
      const outline: SceneOutline = {
        id: scene.id || `mpe_${layer.layer}_${order}`,
        type,
        role: 'content',
        title: scene.title,
        description: scene.description,
        keyPoints: scene.keyPoints?.length ? scene.keyPoints : [layer.purpose],
        teachingObjective: layer.purpose,
        estimatedDuration: scene.estimatedDuration,
        order,
        mpeLayer: layer.layer,
        mpeTransferJustification: layer.transferJustification,
        mpeEvidenceIds: layer.evidenceIds.length ? layer.evidenceIds : eca.evidenceIds,
        mpeValidationCriteria: layer.validationCriteria,
        ...mapWidget(scene),
        ...(type === 'quiz'
          ? {
              quizConfig: {
                questionCount: 2,
                difficulty: 'medium' as const,
                questionTypes: ['single', 'multiple'] as ('single' | 'multiple')[],
              },
            }
          : {}),
        ...(scene.fluxAmbiguity
          ? {
              description: `${scene.description} FLUX: ${scene.fluxAmbiguity}`,
              keyPoints: [...(scene.keyPoints || []), `FLUX: ${scene.fluxAmbiguity}`],
            }
          : {}),
      };
      outlines.push(outline);
      order += 1;
    }
  }

  const estimatedDurationSeconds = outlines.reduce(
    (sum, o) => sum + (o.estimatedDuration ?? 0),
    0,
  );

  return ensureOrientationIntro(outlines, {
    title: eca.title,
    operationalProblem: eca.operationalProblem,
    comprehensionCriteria: eca.comprehensionCriteria,
    applicationCriteria: eca.applicationCriteria,
    layerLabels: LAYER_ORDER.filter((layer) => layers.some((l) => l.layer === layer)).map(
      (layer) => layer,
    ),
    estimatedDurationSeconds,
  });
}

/**
 * Extrae los IDs de roles tutor del ECA (guía, retador, coach, etc.).
 * Útil al cablear agentes de tutoría en la sesión OpenMAIC generada.
 * @param eca ECA con `tutorRoles`.
 * @returns Lista de ids de tutor.
 */
export function ecaTutorAgentIds(eca: MpeEca): string[] {
  return eca.tutorRoles.map((t) => t.id);
}
