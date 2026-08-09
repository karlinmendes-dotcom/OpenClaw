import type { Metadata } from 'next';
import { Sora } from 'next/font/google';
import './marketing.css';

const sora = Sora({
  subsets: ['latin'],
  variable: '--font-mk-body',
  weight: ['400', '500', '600', '700'],
});

export const metadata: Metadata = {
  title: 'ARIADNA — Rutas de aprendizaje corporativo que generan resultados',
  description:
    'Supera la saturación de contenido y la baja adopción. ARIADNA diseña rutas alineadas con tus objetivos de negocio, personalizadas por rol y totalmente medibles.',
  icons: {
    icon: '/ariadna-favicon.png',
  },
};

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return <div className={`mk-root ${sora.variable}`}>{children}</div>;
}
