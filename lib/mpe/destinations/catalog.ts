import type { KnowledgeDestination } from './types';

/**
 * Seed catalog — provisional HR / L&D destinations.
 * Later: replace with admin API / GICE-backed catalog.
 */
export const KNOWLEDGE_DESTINATION_CATALOG: KnowledgeDestination[] = [
  {
    id: 'dest-loto',
    title: 'Aislamiento LOTO',
    summary: 'Bloqueo y etiquetado seguro antes de intervenir equipos energizados.',
    operationalProblem:
      'Evitar energización accidental durante mantenimiento eléctrico o mecánico.',
    evidenceRefs: ['SOP-SEG-12 Aislamiento de energías', 'Norma corporativa LOTO'],
    transferCriteria: [
      'Identifica todas las fuentes de energía del equipo',
      'Aplica LOTO completo antes de intervenir',
      'Decide GO/STOP ante residual o evidencia incompleta',
    ],
    owner: 'seguridad',
    ownerLabel: 'Seguridad industrial',
    tags: ['seguridad', 'mantenimiento'],
    priority: 100,
    requirementPrompt:
      'Destino de conocimiento organizacional: Aislamiento LOTO. El colaborador debe transferir al puesto la capacidad de aislar energías peligrosas con LOTO, justificar GO/STOP y completar el procedimiento con evidencia observable. Enfocar en práctica situada, riesgos reales y excepciones FLUX (energía residual, evidencia incompleta, presión de producción).',
  },
  {
    id: 'dest-feedback',
    title: 'Conversaciones de desempeño',
    summary: 'Dar feedback difícil con criterio, empatía y foco en el resultado.',
    operationalProblem:
      'Evitar que las conversaciones de desempeño se diluyan o se vuelvan punitivas sin plan de acción.',
    evidenceRefs: ['Guía RRHH de feedback efectivo', 'Modelo GROW adaptado'],
    transferCriteria: [
      'Prepara hechos observables antes de la conversación',
      'Separa persona de comportamiento',
      'Cierra con acuerdos verificables y fecha de seguimiento',
    ],
    owner: 'rrhh',
    ownerLabel: 'Recursos humanos',
    tags: ['liderazgo', 'rrhh'],
    priority: 90,
    requirementPrompt:
      'Destino de conocimiento organizacional: Conversaciones de desempeño. El líder debe poder conducir una conversación difícil basada en hechos observables, escuchar activamente y cerrar con acuerdos de mejora medibles. Incluir ambigüedad (defensividad, falta de datos, presión de tiempo) y validar aplicación en el rol real.',
  },
  {
    id: 'dest-onboarding-sop',
    title: 'Lectura crítica de SOP',
    summary: 'Interpretar procedimientos y detectar cuándo la regla general no alcanza.',
    operationalProblem:
      'Operadores siguen SOP de memoria sin detectar excepciones ni riesgos de contexto.',
    evidenceRefs: ['Manual de calidad QC-04', 'Biblioteca de SOP vigentes'],
    transferCriteria: [
      'Localiza el paso crítico y su criterio de aceptación',
      'Identifica una excepción FLUX y qué hacer',
      'Escalamiento correcto cuando el SOP no cubre el caso',
    ],
    owner: 'calidad',
    ownerLabel: 'Calidad',
    tags: ['operaciones', 'calidad'],
    priority: 80,
    requirementPrompt:
      'Destino de conocimiento organizacional: Lectura crítica de SOP. El colaborador debe interpretar procedimientos operativos, distinguir regla vs excepción, y decidir cuándo escalar. Entrenar con casos situados donde el SOP es incompleto o el contexto cambia.',
  },
  {
    id: 'dest-handoff',
    title: 'Handoff de turno',
    summary: 'Transferir el estado operativo sin pérdida de información crítica.',
    operationalProblem:
      'Fallos en el cambio de turno por handoffs incompletos o ambiguos.',
    evidenceRefs: ['Protocolo de relevo OPS-08', 'Checklist de handoff'],
    transferCriteria: [
      'Reporta estado, riesgos abiertos y pendientes con criterio',
      'Confirma recepción y comprensión del relevo',
      'Registra evidencia mínima del handoff',
    ],
    owner: 'operaciones',
    ownerLabel: 'Operaciones',
    tags: ['operaciones', 'comunicación'],
    priority: 85,
    requirementPrompt:
      'Destino de conocimiento organizacional: Handoff de turno. El colaborador debe transferir el estado operativo de forma completa, priorizando riesgos abiertos y pendientes críticos. Incluir presión de tiempo y ambigüedad de información.',
  },
  {
    id: 'dest-cliente-critico',
    title: 'Cliente crítico',
    summary: 'Contener y resolver una escalada comercial sin romper la relación.',
    operationalProblem:
      'Escaladas de cliente se gestionan a la defensiva o se promete sin capacidad de cumplir.',
    evidenceRefs: ['Playbook comercial CX-03', 'Política de escalamiento'],
    transferCriteria: [
      'Diagnostica el problema real detrás del reclamo',
      'Propone opción viable con límites claros',
      'Documenta compromiso y next step observable',
    ],
    owner: 'comercial',
    ownerLabel: 'Comercial',
    tags: ['cliente', 'comercial'],
    priority: 70,
    requirementPrompt:
      'Destino de conocimiento organizacional: Gestión de cliente crítico. El colaborador debe contener una escalada, aclarar hechos, ofrecer opciones realistas y cerrar con un compromiso verificable. Entrenar con ambigüedad emocional y restricciones comerciales.',
  },
  {
    id: 'dest-seguridad-datos',
    title: 'Datos sensibles en el puesto',
    summary: 'Manejar información sensible sin filtraciones ni atajos inseguros.',
    operationalProblem:
      'Filtraciones o malas prácticas al compartir datos por presión de velocidad.',
    evidenceRefs: ['Política de datos personales', 'Guía TI de clasificación'],
    transferCriteria: [
      'Clasifica el dato antes de compartirlo',
      'Elige el canal autorizado',
      'Rechaza o escala pedidos inseguros con justificación',
    ],
    owner: 'tecnologia',
    ownerLabel: 'Tecnología / Compliance',
    tags: ['seguridad', 'compliance'],
    priority: 75,
    requirementPrompt:
      'Destino de conocimiento organizacional: Manejo de datos sensibles en el puesto. El colaborador debe clasificar información, usar canales autorizados y decidir STOP ante pedidos inseguros, incluso bajo presión operativa.',
  },
];

export function listKnowledgeDestinations(): KnowledgeDestination[] {
  return [...KNOWLEDGE_DESTINATION_CATALOG].sort(
    (a, b) => (b.priority ?? 0) - (a.priority ?? 0),
  );
}

export function getKnowledgeDestination(id: string): KnowledgeDestination | undefined {
  return KNOWLEDGE_DESTINATION_CATALOG.find((d) => d.id === id);
}
