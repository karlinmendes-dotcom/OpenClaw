/**
 * Adapt an MPE ECA blueprint into OpenMAIC SceneOutline[] for materialization.
 */

import type { SceneOutline } from '@/lib/types/generation';
import type { MpeEca, MpeLayer, MpeSceneIntent } from '@/lib/mpe/types';

const LAYER_ORDER: MpeLayer[] = ['panoramica', 'conceptual', 'focal', 'integrativa'];

function mapPreferredType(intent: MpeSceneIntent): SceneOutline['type'] {
  return intent.preferredType;
}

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

  return outlines;
}

export function ecaTutorAgentIds(eca: MpeEca): string[] {
  return eca.tutorRoles.map((t) => t.id);
}
