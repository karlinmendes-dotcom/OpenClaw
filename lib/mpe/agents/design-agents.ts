import { nanoid } from 'nanoid';
import type { LanguageModel } from 'ai';
import { callLLM, type ThinkingConfig } from '@/lib/ai/llm';
import { buildPrompt, PROMPT_IDS } from '@/lib/prompts';
import type {
  MpeConceptCore,
  MpeEca,
  MpeProfileResult,
  MpeResearchResult,
} from '@/lib/mpe/types';

function stripCodeFences(text: string): string {
  let cleaned = text.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?```\s*$/, '');
  }
  return cleaned.trim();
}

function parseJsonObject<T>(text: string): T | null {
  try {
    return JSON.parse(stripCodeFences(text)) as T;
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function runJsonAgent<T>(
  promptId: (typeof PROMPT_IDS)[keyof typeof PROMPT_IDS],
  variables: Record<string, string>,
  model: LanguageModel,
  thinkingConfig?: ThinkingConfig | null,
  source = 'mpe-agent',
): Promise<T | null> {
  const prompts = buildPrompt(promptId, variables);
  if (!prompts) return null;
  const result = await callLLM(
    {
      model,
      system: prompts.system,
      prompt: prompts.user,
    },
    source,
    undefined,
    thinkingConfig ?? undefined,
  );
  return parseJsonObject<T>(result.text);
}

export function fallbackProfile(requirement: string): MpeProfileResult {
  return {
    competenceGap: `Actuar con criterio ante: ${requirement.slice(0, 160)}`,
    cognitiveLoad: 'medium',
    recommendedGranularity: 'standard',
    observableSignals: ['decisiones correctas en escenarios situados', 'justificación explícita de la acción'],
    restrictions: ['intervención breve', 'enfocada en transferencia laboral'],
  };
}

export function fallbackResearch(
  requirement: string,
  pdfContent?: string,
  researchContext?: string,
): MpeResearchResult {
  const evidence = [];
  if (pdfContent?.trim()) {
    evidence.push({
      id: 'ev_pdf_1',
      title: 'Material organizacional',
      source: 'pdf',
      extract: pdfContent.slice(0, 800),
      criticalValidation: /seguridad|compliance|ética|ethic|safety|regulated/i.test(pdfContent),
    });
  }
  if (researchContext?.trim()) {
    evidence.push({
      id: 'ev_web_1',
      title: 'Contexto externo',
      source: 'web',
      extract: researchContext.slice(0, 800),
    });
  }
  if (evidence.length === 0) {
    evidence.push({
      id: 'ev_req_1',
      title: 'Requerimiento del usuario',
      source: 'org',
      extract: requirement.slice(0, 800),
    });
  }
  const requiresHitlOrg = evidence.some((e) => e.criticalValidation);
  return {
    evidence,
    adversarialNotes: ['Contrastar supuestos del requerimiento con condiciones reales del puesto'],
    requiresHitlOrg,
    hitlReason: requiresHitlOrg
      ? 'La evidencia toca seguridad/compliance/ética y requiere validación humana organizacional'
      : undefined,
    researchContext:
      researchContext?.trim() ||
      pdfContent?.slice(0, 1200) ||
      `Contexto derivado del requerimiento: ${requirement.slice(0, 400)}`,
  };
}

export function fallbackConcept(requirement: string): MpeConceptCore {
  return {
    mentalModels: [`Modelo operativo para: ${requirement.slice(0, 80)}`],
    vitalKnowledge: ['Regla general aplicable', 'Señales de riesgo', 'Criterio de éxito observable'],
    causalRelations: ['Decisión incorrecta → fallo operativo / riesgo'],
    discrepancies: ['Excepciones FLUX donde la regla general no basta'],
    conceptualBridges: ['De conocimiento declarado a acción situada'],
  };
}

export function fallbackEca(input: {
  requirement: string;
  profile: MpeProfileResult;
  research: MpeResearchResult;
  conceptCore: MpeConceptCore;
}): MpeEca {
  const evidenceIds = input.research.evidence.map((e) => e.id);
  const topic = input.requirement.trim().slice(0, 40) || 'Transferencia operativa';
  return {
    id: `eca_${nanoid(8)}`,
    title: topic.slice(0, 30),
    languageDirective:
      'Entregar la experiencia en el idioma del requerimiento del usuario. Mantener términos técnicos estándar.',
    operationalProblem: input.profile.competenceGap,
    evidenceIds,
    comprehensionCriteria: ['Explica el modelo mental y las excepciones clave'],
    applicationCriteria: ['Decide y justifica en un caso situado con variables cambiantes'],
    profile: input.profile,
    conceptCore: input.conceptCore,
    layers: [
      {
        layer: 'panoramica',
        purpose: 'Situar el problema, actores, riesgos y dependencias',
        transferJustification: 'Sin mapa del sistema, la práctica queda descontextualizada',
        validationCriteria: ['Identifica actores y riesgos principales'],
        evidenceIds,
        scenes: [
          {
            id: 'scene_pan_1',
            title: 'Mapa del problema operativo',
            description: 'Panorama de actores, riesgos y dependencias del puesto.',
            keyPoints: ['Actores', 'Riesgos', 'Dependencias'],
            preferredType: 'slide',
            estimatedDuration: 90,
          },
        ],
      },
      {
        layer: 'conceptual',
        purpose: 'Entregar principios y relaciones causales mínimas',
        transferJustification: 'El criterio se apoya en un núcleo conceptual validado',
        validationCriteria: ['Distingue reglas, excepciones y fundamentos'],
        evidenceIds,
        scenes: [
          {
            id: 'scene_con_1',
            title: 'Núcleo enseñable',
            description: 'Principios, modelos mentales y relaciones causales.',
            keyPoints: input.conceptCore.vitalKnowledge.slice(0, 3),
            preferredType: 'slide',
            estimatedDuration: 120,
          },
          {
            id: 'scene_con_2',
            title: 'Puentes conceptuales',
            description: 'Relaciones y discrepancias críticas.',
            keyPoints: input.conceptCore.discrepancies.slice(0, 3),
            preferredType: 'interactive',
            widgetType: 'diagram',
            estimatedDuration: 120,
          },
        ],
      },
      {
        layer: 'focal',
        purpose: 'Práctica deliberada en micro-retos situados',
        transferJustification: 'La transferencia requiere decidir, corregir y justificar',
        validationCriteria: ['Completa micro-reto con justificación'],
        evidenceIds,
        scenes: [
          {
            id: 'scene_foc_1',
            title: 'Micro-reto situado',
            description: 'Práctica deliberada con feedback inmediato.',
            keyPoints: ['Decidir', 'Corregir', 'Justificar'],
            preferredType: 'interactive',
            widgetType: 'game',
            estimatedDuration: 180,
          },
          {
            id: 'scene_foc_2',
            title: 'Chequeo de comprensión',
            description: 'Evaluación breve de criterio aplicado.',
            keyPoints: ['Comprensión', 'Aplicación'],
            preferredType: 'quiz',
            estimatedDuration: 90,
          },
        ],
      },
      {
        layer: 'integrativa',
        purpose: 'Ambigüedad, cambios de variables y excepciones FLUX',
        transferJustification: 'En el trabajo real la regla general deja de bastar',
        validationCriteria: ['Adapta criterio ante variables cambiantes'],
        evidenceIds,
        scenes: [
          {
            id: 'scene_int_1',
            title: 'Escenario FLUX',
            description: 'Caso con ambigüedad y cambio de variables.',
            keyPoints: ['Ambigüedad', 'Excepción', 'Adaptación'],
            preferredType: 'interactive',
            widgetType: 'simulation',
            fluxAmbiguity: 'Una variable crítica cambia y la regla general deja de ser suficiente',
            estimatedDuration: 180,
          },
        ],
      },
    ],
    interventionRules: [
      {
        trigger: 'Error en micro-reto sin justificación',
        tutorAction: 'Pedir justificación y señalar la relación causal relevante',
        layer: 'focal',
      },
      {
        trigger: 'Congelamiento ante ambigüedad FLUX',
        tutorAction: 'Ofrecer andamiaje mínimo y exigir una decisión provisional',
        layer: 'integrativa',
      },
    ],
    tutorRoles: [
      {
        id: 'mpe-guide',
        name: 'Guía',
        role: 'guide',
        persona: 'Orienta el panorama y el núcleo conceptual sin dar la respuesta final.',
      },
      {
        id: 'mpe-challenger',
        name: 'Retador',
        role: 'challenger',
        persona: 'Cuestiona supuestos y fuerza justificación en micro-retos.',
      },
      {
        id: 'mpe-coach',
        name: 'Coach',
        role: 'coach',
        persona: 'Ayuda a adaptar criterio bajo ambigüedad y planear transferencia al puesto.',
      },
    ],
  };
}

export async function runProfilerAgent(
  input: {
    requirement: string;
    userNickname?: string;
    userBio?: string;
    pdfContent?: string;
    researchContext?: string;
  },
  model: LanguageModel,
  thinkingConfig?: ThinkingConfig | null,
): Promise<MpeProfileResult> {
  const parsed = await runJsonAgent<MpeProfileResult>(
    PROMPT_IDS.MPE_PROFILER,
    {
      requirement: input.requirement,
      userNickname: input.userNickname || '',
      userBio: input.userBio || '',
      pdfContent: input.pdfContent || '',
      researchContext: input.researchContext || '',
    },
    model,
    thinkingConfig,
  );
  return parsed?.competenceGap ? { ...fallbackProfile(input.requirement), ...parsed } : fallbackProfile(input.requirement);
}

export async function runInvestigatorAgent(
  input: {
    requirement: string;
    profile: MpeProfileResult;
    pdfContent?: string;
    researchContext?: string;
  },
  model: LanguageModel,
  thinkingConfig?: ThinkingConfig | null,
): Promise<MpeResearchResult> {
  const parsed = await runJsonAgent<MpeResearchResult>(
    PROMPT_IDS.MPE_INVESTIGATOR,
    {
      requirement: input.requirement,
      profileJson: JSON.stringify(input.profile, null, 2),
      pdfContent: input.pdfContent || '',
      researchContext: input.researchContext || '',
    },
    model,
    thinkingConfig,
  );
  if (parsed?.evidence?.length) {
    return {
      ...fallbackResearch(input.requirement, input.pdfContent, input.researchContext),
      ...parsed,
      evidence: parsed.evidence,
    };
  }
  return fallbackResearch(input.requirement, input.pdfContent, input.researchContext);
}

export async function runCuratorAgent(
  input: {
    requirement: string;
    profile: MpeProfileResult;
    research: MpeResearchResult;
  },
  model: LanguageModel,
  thinkingConfig?: ThinkingConfig | null,
): Promise<MpeConceptCore> {
  const parsed = await runJsonAgent<MpeConceptCore>(
    PROMPT_IDS.MPE_CURATOR,
    {
      requirement: input.requirement,
      profileJson: JSON.stringify(input.profile, null, 2),
      evidenceJson: JSON.stringify(input.research.evidence, null, 2),
    },
    model,
    thinkingConfig,
  );
  return parsed?.mentalModels?.length
    ? { ...fallbackConcept(input.requirement), ...parsed }
    : fallbackConcept(input.requirement);
}

export async function runDesignerAgent(
  input: {
    requirement: string;
    profile: MpeProfileResult;
    research: MpeResearchResult;
    conceptCore: MpeConceptCore;
  },
  model: LanguageModel,
  thinkingConfig?: ThinkingConfig | null,
): Promise<MpeEca> {
  const fallback = fallbackEca(input);
  const parsed = await runJsonAgent<Omit<MpeEca, 'id' | 'profile' | 'conceptCore'> & Partial<MpeEca>>(
    PROMPT_IDS.MPE_DESIGNER,
    {
      requirement: input.requirement,
      profileJson: JSON.stringify(input.profile, null, 2),
      conceptJson: JSON.stringify(input.conceptCore, null, 2),
      evidenceJson: JSON.stringify(input.research.evidence, null, 2),
    },
    model,
    thinkingConfig,
  );
  if (!parsed?.layers?.length) return fallback;
  return {
    ...fallback,
    ...parsed,
    id: parsed.id || fallback.id,
    profile: input.profile,
    conceptCore: input.conceptCore,
    layers: parsed.layers,
    tutorRoles: parsed.tutorRoles?.length ? parsed.tutorRoles : fallback.tutorRoles,
    interventionRules: parsed.interventionRules?.length
      ? parsed.interventionRules
      : fallback.interventionRules,
  };
}
