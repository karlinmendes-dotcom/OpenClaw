'use client';

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';

const DEMO_MAIL =
  'mailto:hola@multiversica.com?subject=Demo%20ARIADNA&body=Hola%2C%20quiero%20agendar%20una%20demo%20o%20llamada%20de%20diagn%C3%B3stico%20de%20ARIADNA.';

const MPE_URL = 'https://mpe.multiversica.com';

const navLinks: { href: string; label: string; external?: boolean }[] = [
  { href: '#como-funciona', label: 'Cómo funciona' },
  { href: '#caracteristicas', label: 'Características' },
  { href: '#precios', label: 'Precios' },
  { href: MPE_URL, label: 'MPE', external: true },
];

const pains = [
  {
    title: 'Contenidos desconectados de la realidad operativa',
    body: 'Los cursos genéricos no resuelven los desafíos reales de cada área. La frustración crece cuando un vendedor y un supervisor de planta reciben el mismo contenido irrelevante que no resuelve sus problemas diarios y termina en el olvido.',
  },
  {
    title: 'Escasa visibilidad de lo que pasa después',
    body: 'Completaron el módulo y aprobaron la evaluación, pero ¿aplicaron algo? La falta de trazabilidad te impide identificar si tu inversión en capacitación está generando retorno o solo cumpliendo un checkbox.',
  },
  {
    title: 'El síndrome "Netflix de la capacitación"',
    body: 'Un catálogo enorme de contenido que nadie consume. Horas de video acumuladas, certificados sin sentido y empleados que ven la plataforma como una obligación, no como una herramienta útil.',
  },
] as const;

const pillars = [
  {
    title: 'Alineación estratégica real',
    body: 'Las rutas se construyen a partir del ADN de tu organización (visión, misión, flujos de trabajo) con total protección de tus datos sensibles. No surgen de catálogos genéricos. Tu propia cultura e información interna dictan el itinerario de formación.',
  },
  {
    title: 'Personalización por rol profesional',
    body: 'Desde la gerencia media hasta la alta dirección, cada profesional accede a itinerarios adaptados a sus variables específicas de desempeño. Cada líder recibe el conocimiento que impulsa sus decisiones estratégicas. Es el fin del one-size-fits-all.',
  },
  {
    title: 'Control real de la estrategia de L&D',
    body: 'Telemetría de avance, retención y aplicación. Dashboards para colaboradores y reportes detallados para RR. HH. listos para alimentar tus KPI, KPR o iniciativas de Business Intelligence.',
  },
] as const;

const phases = [
  {
    n: '01',
    title: 'Definimos juntos tu mapa estratégico',
    body: 'A partir de 2 / 4 reuniones de trabajo ayudamos a tu equipo de RR. HH. o L&D a identificar la información clave de la organización y los destinos de conocimiento prioritarios. En esta etapa se decide cómo se alimentará todo el sistema.',
  },
  {
    n: '02',
    title: 'Centralizamos el conocimiento de tu empresa',
    body: 'Cargamos manuales, procedimientos y principios culturales en un repositorio de generación aumentada por recuperación (RAG) de ARIADNA para estructurar, indexar y convertir la documentación interna en itinerarios de aprendizaje automáticos y personalizados.',
  },
  {
    n: '03',
    title: 'El colaborador ingresa y la ruta se adapta a él',
    body: 'A partir de un diagnóstico inicial que mapea las variables clave del colaborador, ARIADNA construye rutas dinámicas bajo la Metodología Polimática Enfocada (MPE). Monitorea el ciclo completo de formación con telemetría en tiempo real: nivel de interacción, retención del conocimiento y transferencia efectiva al puesto.',
  },
  {
    n: '04',
    title: 'Visibilidad total en todos los niveles de la organización',
    body: 'Entrega de reportes individuales para el colaborador y tableros consolidados para la gerencia, con datos en tiempo real para optimizar itinerarios, evaluar la efectividad formativa e integrar insumos clave a tus herramientas de BI. Sustituye la intuición por analítica accionable.',
  },
] as const;

const deployPoints = [
  'ARIADNA: Plataforma online con acceso seguro (multi-tenant).',
  'Opción on-premise disponible para gobiernos, municipalidades y empresas con compliance estricto.',
  'Desarrollos a la medida que responden a requisitos regulatorios corporativos y gubernamentales.',
] as const;

const quotes = [
  {
    text: 'Antes teníamos cursos que nadie terminaba. Hoy vemos datos de retención por área y podemos vincular la capacitación con nuestras metas trimestrales.',
    role: 'Director de RRHH',
    sector: 'Empresa de retail',
  },
  {
    text: 'El proceso de setup fue muy distinto. No nos dejaron solos con la plataforma. En 3 reuniones ya teníamos alineada la estrategia con las rutas.',
    role: 'Jefe de L&D',
    sector: 'Sector manufactura',
  },
  {
    text: 'Por primera vez siento que la capacitación no es un gasto, es una inversión con retorno medible.',
    role: 'Gerente General',
    sector: 'Sector financiero',
  },
] as const;

const plans = [
  {
    name: 'Esencial',
    blurb: 'Organizaciones hasta 200 empleados que quieren ordenar su capacitación.',
    items: [
      'Plataforma online',
      '1 repositorio de documentos',
      'Rutas básicas por rol',
      'Dashboard de RRHH',
      'Soporte estándar',
    ],
    note: 'Desde montos accesibles para medianas empresas.',
    featured: false,
  },
  {
    name: 'Profesional',
    blurb: 'Empresas de 200 a 2,000 empleados con áreas de L&D activas.',
    items: [
      'Plataforma multi-tenant',
      'Múltiples repositorios',
      'Rutas generativas avanzadas',
      'Dashboards de BI',
      'Acompañamiento estratégico en setup',
      'Soporte prioritario',
    ],
    note: 'El plan más solicitado. Incluye las 2-4 reuniones de definición estratégica.',
    featured: true,
  },
  {
    name: 'Enterprise / Gobierno',
    blurb: 'Grandes corporaciones, gobiernos y municipalidades con compliance estricto.',
    items: [
      'Todo lo anterior',
      'Despliegue on-premise',
      'Desarrollos a la medida',
      'Cumplimiento normativo sectorial',
      'Integraciones con sistemas internos',
      'Acompañamiento continuo',
    ],
    note: 'Diseñado para organizaciones donde la seguridad no es negociable.',
    featured: false,
  },
] as const;

function fadeUp(delay = 0, reduce = false) {
  if (reduce) return {};
  return {
    initial: { opacity: 0, y: 22 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: '-60px' },
    transition: { duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] as const },
  };
}

export function AriadnaLanding() {
  const reduce = useReducedMotion();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="mk-atmosphere text-[var(--mk-ink)] overflow-x-hidden">
      {/* Nav */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
          scrolled ? 'mk-nav-scrolled' : ''
        }`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#inicio" className="flex items-center gap-3" aria-label="ARIADNA">
            <img src="/logo-ariadna.png" alt="ARIADNA" className="h-8 w-auto sm:h-9" />
          </a>

          <nav className="hidden items-center gap-7 md:flex">
            {navLinks.map((link) =>
              'external' in link && link.external ? (
                <a
                  key={link.label}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-[var(--mk-ink-soft)] transition-colors hover:text-[var(--mk-ink)]"
                >
                  {link.label}
                </a>
              ) : (
                <a
                  key={link.label}
                  href={link.href}
                  className="text-sm text-[var(--mk-ink-soft)] transition-colors hover:text-[var(--mk-ink)]"
                >
                  {link.label}
                </a>
              ),
            )}
            <a
              href={DEMO_MAIL}
              className="mk-btn-primary rounded-lg px-4 py-2 text-sm font-semibold"
            >
              Solicitar demo
            </a>
          </nav>

          <button
            type="button"
            className="md:hidden rounded-lg border border-[var(--mk-line)] px-3 py-2 text-sm"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-label="Menú"
          >
            Menú
          </button>
        </div>

        {menuOpen && (
          <div className="border-t border-[var(--mk-line)] bg-[var(--mk-paper)] px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3">
              {navLinks.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  {...('external' in link && link.external
                    ? { target: '_blank', rel: 'noopener noreferrer' }
                    : {})}
                  className="text-sm font-medium"
                  onClick={() => setMenuOpen(false)}
                >
                  {link.label}
                </a>
              ))}
              <a
                href={DEMO_MAIL}
                className="mk-btn-primary inline-flex justify-center rounded-lg px-4 py-2.5 text-sm font-semibold"
                onClick={() => setMenuOpen(false)}
              >
                Solicitar demo
              </a>
            </div>
          </div>
        )}
      </header>

      {/* Hero — brand, one headline, one support, CTA group, dominant visual */}
      <section
        id="inicio"
        className="relative min-h-[100dvh] pt-16"
      >
        <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden>
          <HeroThread reduce={!!reduce} />
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[var(--mk-paper)] to-transparent" />
        </div>

        <div className="relative z-10 mx-auto flex min-h-[calc(100dvh-4rem)] max-w-6xl flex-col justify-center px-4 pb-16 pt-10 sm:px-6 lg:px-8">
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-3xl"
          >
            <p className="mk-display text-sm font-semibold uppercase tracking-[0.22em] text-[var(--mk-signal)] mb-5">
              ARIADNA
              <span className="mx-2 text-[var(--mk-thread)]">·</span>
              Multiversica
            </p>

            <h1 className="mk-display text-[2.15rem] leading-[1.12] font-semibold sm:text-5xl lg:text-[3.35rem]">
              Diseña rutas de aprendizaje personalizadas que tus colaboradores realmente apliquen en
              su día a día
            </h1>

            <p className="mt-6 max-w-2xl text-base leading-relaxed text-[var(--mk-ink-soft)] sm:text-lg">
              Supera la saturación de contenido y la baja adopción. Evoluciona del contenido masivo
              a la formación estratégica.
              <br className="hidden sm:block" />
              <span className="mt-2 block sm:mt-1">
                ARIADNA utiliza aprendizaje generativo para diseñar rutas alineadas con tus
                objetivos de negocio; adaptando la capacitación a la realidad de cada rol para
                garantizar itinerarios relevantes, dinámicos y totalmente medibles.
              </span>
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <a
                href={DEMO_MAIL}
                className="mk-btn-primary inline-flex items-center justify-center rounded-xl px-7 py-3.5 text-base font-semibold"
              >
                Solicitar una demo
              </a>
              <a
                href="#como-funciona"
                className="mk-btn-secondary inline-flex items-center justify-center rounded-xl px-7 py-3.5 text-base font-semibold"
              >
                Ver cómo funciona
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Problem */}
      <section className="relative py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.h2
            {...fadeUp(0, !!reduce)}
            className="mk-display mx-auto max-w-3xl text-center text-3xl font-semibold sm:text-4xl"
          >
            La capacitación corporativa actual se siente como un laberinto en el que tu equipo se
            pierde
          </motion.h2>

          <div className="mt-14 grid gap-10 md:grid-cols-3">
            {pains.map((pain, i) => (
              <motion.div key={pain.title} {...fadeUp(0.08 * i, !!reduce)} className="space-y-3">
                <div className="h-px w-12 bg-[var(--mk-thread)]" />
                <h3 className="mk-display text-xl font-semibold leading-snug">{pain.title}</h3>
                <p className="text-sm leading-relaxed text-[var(--mk-ink-soft)] sm:text-[15px]">
                  {pain.body}
                </p>
              </motion.div>
            ))}
          </div>

          <motion.div
            {...fadeUp(0.2, !!reduce)}
            className="mk-box mx-auto mt-14 max-w-3xl rounded-2xl px-6 py-5 text-center text-[15px] leading-relaxed text-[var(--mk-ink-soft)] sm:text-base"
          >
            Está bien. Eso es exactamente lo que la mayoría enfrenta. Hay una forma distinta de
            hacerlo.
          </motion.div>
        </div>
      </section>

      {/* Solution bridge — more highlighted */}
      <section id="caracteristicas" className="mk-section-alt py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.div
            {...fadeUp(0, !!reduce)}
            className="mk-highlight mx-auto max-w-4xl rounded-r-2xl px-6 py-7 sm:px-10 sm:py-9"
          >
            <p className="mk-display text-2xl font-semibold leading-snug sm:text-3xl">
              Simplifica la experiencia de capacitación con rutas claras que mantienen el foco, la
              motivación y la efectividad
            </p>
          </motion.div>

          <motion.div {...fadeUp(0.1, !!reduce)} className="mx-auto mt-14 max-w-3xl text-center">
            <h2 className="mk-display text-3xl font-semibold sm:text-4xl">
              Conecta a tu gente con tu estrategia, paso a paso
            </h2>
            <p className="mt-6 text-base leading-relaxed text-[var(--mk-ink-soft)] sm:text-lg">
              Frente a catálogos masivos e impersonales, ARIADNA aplica la{' '}
              <a
                href={MPE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--mk-signal)] underline decoration-[var(--mk-thread)] underline-offset-4"
              >
                Metodología Polimática Enfocada (MPE)
              </a>{' '}
              para diseñar rutas de desarrollo hiperpersonalizadas. Eliminamos el contenido de
              relleno para ofrecer a cada colaborador una formación concisa, relevante y
              directamente vinculada a las metas de la organización.
            </p>
            <p className="mt-4 text-base font-semibold text-[var(--mk-signal)] sm:text-lg">
              Supera la infoxicación en la formación corporativa. ARIADNA entrega el contenido
              exacto, en el momento oportuno y adaptado al rol específico de cada colaborador.
            </p>
          </motion.div>

          <div className="mt-16 grid gap-12 md:grid-cols-3">
            {pillars.map((item, i) => (
              <motion.div key={item.title} {...fadeUp(0.08 * i, !!reduce)}>
                <p className="mk-display text-sm font-semibold text-[var(--mk-thread)]">
                  {String(i + 1).padStart(2, '0')}
                </p>
                <h3 className="mk-display mt-2 text-xl font-semibold">{item.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-[var(--mk-ink-soft)] sm:text-[15px]">
                  {item.body}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="como-funciona" className="py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.h2
            {...fadeUp(0, !!reduce)}
            className="mk-display mx-auto max-w-3xl text-center text-3xl font-semibold sm:text-4xl"
          >
            Desde tu estrategia hacia cada colaborador en cuatro fases
          </motion.h2>

          <div className="relative mt-16 space-y-10">
            <div
              className="absolute left-[1.15rem] top-3 bottom-3 w-px bg-gradient-to-b from-[var(--mk-thread)] via-[var(--mk-signal)] to-transparent md:left-1/2 md:-translate-x-px"
              aria-hidden
            />
            {phases.map((phase, i) => (
              <motion.div
                key={phase.n}
                {...fadeUp(0.05 * i, !!reduce)}
                className={`relative grid gap-4 md:grid-cols-2 md:gap-12 ${
                  i % 2 === 1 ? 'md:text-right' : ''
                }`}
              >
                <div className={i % 2 === 1 ? 'md:col-start-2' : ''}>
                  <div
                    className={`flex items-start gap-4 ${i % 2 === 1 ? 'md:flex-row-reverse' : ''}`}
                  >
                    <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--mk-ink)] text-xs font-bold text-[var(--mk-paper)]">
                      {phase.n}
                    </span>
                    <div>
                      <h3 className="mk-display text-xl font-semibold">{phase.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-[var(--mk-ink-soft)] sm:text-[15px]">
                        {phase.body}
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          <motion.p
            {...fadeUp(0.15, !!reduce)}
            className="mx-auto mt-14 max-w-2xl text-center text-[15px] leading-relaxed text-[var(--mk-ink-soft)]"
          >
            Es un ciclo que se repite y se construye como capas de conocimiento. Cada evaluación,
            cada ruta, cada dato. Un edificio de LEGO que crece con tu organización.
          </motion.p>
        </div>
      </section>

      {/* Ecosystem — only deployment (PDF: drop redundant blocks) */}
      <section className="mk-section-alt py-20 sm:py-24">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <motion.h2
            {...fadeUp(0, !!reduce)}
            className="mk-display text-center text-3xl font-semibold sm:text-4xl"
          >
            Evoluciona hacia un ecosistema de formación alineado a tu estrategia
          </motion.h2>
          <motion.ul {...fadeUp(0.1, !!reduce)} className="mt-12 space-y-5">
            {deployPoints.map((point) => (
              <li key={point} className="flex items-start gap-3 text-[15px] leading-relaxed">
                <span
                  className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--mk-thread)]"
                  aria-hidden
                />
                <span className="text-[var(--mk-ink-soft)]">{point}</span>
              </li>
            ))}
          </motion.ul>
        </div>
      </section>

      {/* Social proof */}
      <section className="py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.h2
            {...fadeUp(0, !!reduce)}
            className="mk-display text-center text-3xl font-semibold sm:text-4xl"
          >
            Lo que dicen de ARIADNA
          </motion.h2>

          <div className="mt-14 grid gap-10 md:grid-cols-3">
            {quotes.map((q, i) => (
              <motion.blockquote
                key={q.role}
                {...fadeUp(0.08 * i, !!reduce)}
                className="border-t border-[var(--mk-line)] pt-6"
              >
                <p className="text-[15px] leading-relaxed text-[var(--mk-ink-soft)]">
                  &ldquo;{q.text}&rdquo;
                </p>
                <footer className="mt-5">
                  <p className="text-sm font-semibold">{q.role}</p>
                  <p className="text-xs text-[var(--mk-ink-soft)]">{q.sector}</p>
                </footer>
              </motion.blockquote>
            ))}
          </div>

          <motion.div
            {...fadeUp(0.2, !!reduce)}
            className="mx-auto mt-14 max-w-3xl rounded-2xl bg-[var(--mk-deep)] px-7 py-8 text-[var(--mk-paper)] sm:px-10"
          >
            <p className="mk-display text-sm font-semibold uppercase tracking-[0.16em] text-[var(--mk-thread-soft)]">
              Caso práctico
            </p>
            <p className="mt-3 text-base leading-relaxed sm:text-lg">
              Empresa del sector financiero en Colombia redujo en un{' '}
              <span className="font-bold text-[var(--mk-thread-soft)]">40%</span> el tiempo de
              onboarding de gerencia media implementando rutas ARIADNA alineadas a su modelo de
              liderazgo interno. El equipo de L&amp;D pasó de un catálogo genérico a itinerarios por
              rol con telemetría de retención y transferencia, priorizando destinos de conocimiento
              vinculados a metas trimestrales y liberando horas de formación que no se aplicaban en
              el puesto.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Pricing */}
      <section id="precios" className="mk-section-alt py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.h2
            {...fadeUp(0, !!reduce)}
            className="mk-display text-center text-3xl font-semibold sm:text-4xl"
          >
            Inversión en datos reales
          </motion.h2>

          <div className="mt-14 grid gap-6 lg:grid-cols-3">
            {plans.map((plan, i) => (
              <motion.div
                key={plan.name}
                {...fadeUp(0.08 * i, !!reduce)}
                className={`flex flex-col rounded-2xl border p-7 ${
                  plan.featured
                    ? 'border-[var(--mk-ink)] bg-[var(--mk-deep)] text-[var(--mk-paper)] shadow-sm'
                    : 'border-[var(--mk-line)] bg-[var(--mk-elevated)]'
                }`}
              >
                {plan.featured && (
                  <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[var(--mk-thread-soft)]">
                    Recomendado
                  </p>
                )}
                <h3 className="mk-display text-xl font-semibold">{plan.name}</h3>
                <p
                  className={`mt-2 text-sm ${
                    plan.featured ? 'text-white/70' : 'text-[var(--mk-ink-soft)]'
                  }`}
                >
                  {plan.blurb}
                </p>
                <ul className="mt-6 flex-1 space-y-2.5 border-t border-current/10 pt-6 text-sm">
                  {plan.items.map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="text-[var(--mk-thread)]" aria-hidden>
                        ✓
                      </span>
                      <span className={plan.featured ? 'text-white/85' : 'text-[var(--mk-ink-soft)]'}>
                        {item}
                      </span>
                    </li>
                  ))}
                </ul>
                <p
                  className={`mt-6 text-sm italic ${
                    plan.featured ? 'text-[var(--mk-thread-soft)]' : 'text-[var(--mk-ink-soft)]'
                  }`}
                >
                  {plan.note}
                </p>
              </motion.div>
            ))}
          </div>

          <motion.div {...fadeUp(0.15, !!reduce)} className="mt-12 text-center">
            <p className="mx-auto max-w-2xl text-sm italic text-[var(--mk-ink-soft)]">
              Los montos exactos se definen en reunión de diagnóstico. No creemos en precios de
              catálogo para productos que dependen de tu estructura organizacional
            </p>
            <a
              href={DEMO_MAIL}
              className="mk-btn-primary mt-6 inline-flex rounded-xl px-7 py-3 text-sm font-semibold"
            >
              Agendar llamada de diagnóstico
            </a>
          </motion.div>
        </div>
      </section>

      {/* Final CTA */}
      <section id="demo" className="relative overflow-hidden py-20 sm:py-28">
        <div
          className="absolute inset-0 bg-[var(--mk-deep)]"
          aria-hidden
        />
        <div
          className="absolute inset-0 opacity-40"
          style={{
            background:
              'radial-gradient(ellipse 60% 50% at 20% 20%, rgba(184,134,45,0.35), transparent 55%), radial-gradient(ellipse 50% 40% at 90% 80%, rgba(47,106,92,0.35), transparent 50%)',
          }}
          aria-hidden
        />
        <div className="relative z-10 mx-auto max-w-3xl px-4 text-center text-[var(--mk-paper)] sm:px-6">
          <motion.h2
            {...fadeUp(0, !!reduce)}
            className="mk-display text-3xl font-semibold sm:text-4xl lg:text-[2.75rem] leading-tight"
          >
            Tu organización posee la visión y el conocimiento técnico: ARIADNA proporciona la
            infraestructura para activarlos
          </motion.h2>
          <motion.p
            {...fadeUp(0.08, !!reduce)}
            className="mt-6 text-base leading-relaxed text-white/75 sm:text-lg"
          >
            Transforma el conocimiento acumulado en tu empresa en capacidad instalada. Ya cuentas
            con la estrategia y la información; solo falta conectarlas con tu equipo. Solicita una
            demo o agenda una llamada de diagnóstico y descubre cómo ARIADNA y MPE transforman tu
            documentación en rutas de aprendizaje dinámicas, hiperpersonalizadas y medibles.
          </motion.p>
          <motion.p
            {...fadeUp(0.12, !!reduce)}
            className="mt-4 text-base font-semibold text-[var(--mk-thread-soft)]"
          >
            Tu gente está lista para rendir al máximo. Dale la formación precisa que su rol exige.
          </motion.p>
          <motion.div {...fadeUp(0.16, !!reduce)} className="mt-10">
            <a
              href={DEMO_MAIL}
              className="inline-flex rounded-xl bg-[var(--mk-thread)] px-9 py-4 text-base font-bold text-[var(--mk-deep)] transition hover:bg-[var(--mk-thread-soft)]"
            >
              Quiero una demo de ARIADNA
            </a>
            <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-white/55">
              Nuestra demo muestra cómo se vería tu contenido organizacional convertido en rutas de
              aprendizaje reales. Sin compromisos y con total garantía de confidencialidad y
              protección de datos sensibles.
            </p>
            <p className="mt-8 text-sm text-white/50">
              ¿Prefieres hablar primero? Escríbenos a{' '}
              <a
                href="mailto:hola@multiversica.com"
                className="text-[var(--mk-thread-soft)] underline underline-offset-2"
              >
                hola@multiversica.com
              </a>
            </p>
          </motion.div>
        </div>
      </section>

      <footer className="border-t border-white/10 bg-[var(--mk-deep)] py-10 text-sm text-white/50">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-5 px-4 sm:flex-row sm:px-6 lg:px-8">
          <img src="/logo-ariadna.png" alt="ARIADNA" className="h-6 w-auto brightness-0 invert" />
          <p>
            Producto de{' '}
            <a
              href="https://multiversica.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-white/70 hover:text-white"
            >
              Multiversica
            </a>{' '}
            +{' '}
            <a
              href={MPE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-white/70 hover:text-white"
            >
              MPE
            </a>
          </p>
          <div className="flex items-center gap-4">
            <Link href="/login" className="text-white/70 hover:text-white">
              Acceder a la plataforma
            </Link>
            <span>© 2026 ARIADNA</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function HeroThread({ reduce }: { reduce: boolean }) {
  return (
    <svg
      className={`absolute inset-0 h-full w-full ${reduce ? '' : 'mk-float'}`}
      viewBox="0 0 1200 800"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="xMidYMid slice"
    >
      <path
        d="M80 620 C220 520, 280 420, 420 380 C560 340, 620 480, 760 440 C900 400, 960 220, 1120 180"
        stroke="url(#mkThreadGrad)"
        strokeWidth="3"
        strokeLinecap="round"
        className={reduce ? '' : 'mk-thread-stroke'}
        opacity="0.85"
      />
      <path
        d="M140 700 C300 640, 340 540, 480 500 C640 450, 700 560, 840 520 C980 480, 1040 300, 1180 260"
        stroke="rgba(47,106,92,0.28)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="1120" cy="180" r="8" fill="#b8862d" opacity="0.9" />
      <circle cx="420" cy="380" r="4" fill="#2f6a5c" />
      <circle cx="760" cy="440" r="4" fill="#b8862d" />
      <defs>
        <linearGradient id="mkThreadGrad" x1="80" y1="620" x2="1120" y2="180">
          <stop stopColor="#b8862d" />
          <stop offset="0.55" stopColor="#2f6a5c" />
          <stop offset="1" stopColor="#b8862d" />
        </linearGradient>
      </defs>
    </svg>
  );
}
