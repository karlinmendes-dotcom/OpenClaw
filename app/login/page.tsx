'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/lib/hooks/use-auth';
import { cn } from '@/lib/utils';

type Mode = 'signin' | 'signup';

/** Maps Firebase Auth error codes to messages a learner can act on. */
function describeAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Correo o contraseña incorrectos.';
    case 'auth/email-already-in-use':
      return 'Ese correo ya tiene una cuenta. Inicia sesión.';
    case 'auth/weak-password':
      return 'La contraseña debe tener al menos 6 caracteres.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos. Espera un momento e inténtalo de nuevo.';
    case 'auth/popup-closed-by-user':
      return 'Cerraste la ventana de Google antes de terminar.';
    case 'auth/unauthorized-domain':
      return 'Este dominio no está autorizado en Firebase Authentication.';
    case 'auth/operation-not-allowed':
      return 'Ese método de acceso no está habilitado en Firebase Authentication.';
    default:
      return error instanceof Error ? error.message : 'No se pudo iniciar sesión.';
  }
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { enabled, loading, user, signInWithEmail, signUpWithEmail, signInWithGoogle } = useAuth();

  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const nextPath = searchParams.get('next') || '/';

  useEffect(() => {
    if (!loading && user) router.replace(nextPath);
  }, [loading, user, nextPath, router]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        await signUpWithEmail(email, password);
      } else {
        await signInWithEmail(email, password);
      }
      router.replace(nextPath);
    } catch (err) {
      setError(describeAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
      router.replace(nextPath);
    } catch (err) {
      setError(describeAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (!enabled) {
    return (
      <div className="max-w-sm text-center space-y-2">
        <p className="text-sm font-medium text-foreground">Firebase no está configurado</p>
        <p className="text-xs text-muted-foreground">
          Define las variables <code className="font-mono">NEXT_PUBLIC_FIREBASE_*</code> en
          <code className="font-mono"> .env.local</code> para habilitar el acceso.
        </p>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="w-full max-w-sm"
    >
      <div className="flex flex-col items-center mb-8">
        <img
          src="/logo-multiversica.png"
          alt="Multiversica"
          className="h-12 mb-4 invert dark:invert-0"
        />
        <p className="font-[family-name:var(--font-mv-display)] text-center text-base text-foreground tracking-tight">
          {mode === 'signin' ? 'Entra a tu ruta de aprendizaje' : 'Crea tu cuenta'}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Correo</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@empresa.com"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Contraseña</Label>
          <Input
            id="password"
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2">
            <p className="text-xs text-destructive">{error}</p>
          </div>
        )}

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting && <Loader2 className="size-4 animate-spin" />}
          {mode === 'signin' ? 'Entrar' : 'Crear cuenta'}
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <div className="flex-1 h-px bg-border" />
        <span className="text-[11px] uppercase tracking-wide text-muted-foreground">o</span>
        <div className="flex-1 h-px bg-border" />
      </div>

      <Button variant="outline" className="w-full" onClick={handleGoogle} disabled={submitting}>
        Continuar con Google
      </Button>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        {mode === 'signin' ? '¿No tienes cuenta?' : '¿Ya tienes cuenta?'}{' '}
        <button
          type="button"
          onClick={() => {
            setMode(mode === 'signin' ? 'signup' : 'signin');
            setError(null);
          }}
          className={cn('font-medium text-foreground underline-offset-4 hover:underline')}
        >
          {mode === 'signin' ? 'Crear una' : 'Iniciar sesión'}
        </button>
      </p>
    </motion.div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-[100dvh] w-full bg-background text-foreground flex flex-col items-center justify-center p-6">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(255,255,255,0.06),_transparent_55%)] dark:opacity-100 opacity-40" />
        <div className="absolute -top-24 left-1/2 h-[28rem] w-[42rem] -translate-x-1/2 rounded-full bg-foreground/[0.04] blur-3xl" />
      </div>

      <div className="relative z-10 w-full flex justify-center">
        <Suspense fallback={<Loader2 className="size-5 animate-spin text-muted-foreground" />}>
          <LoginForm />
        </Suspense>
      </div>

      <div className="relative z-10 mt-auto pt-12 text-center text-xs text-muted-foreground">
        Multiversica
      </div>
    </div>
  );
}
