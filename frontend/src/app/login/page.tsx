'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BarChart3, ShieldCheck, Zap } from 'lucide-react';
import { homeFor, useAuth } from '@/lib/auth';
import { Button, Card, CardContent, ErrorText, Input, Label, Select } from '@/components/ui';
import { ThemeToggle } from '@/components/theme-toggle';
import { BRAND, BrandLogo } from '@/components/brand';

const FEATURES = [
  { icon: Zap,          text: 'Órdenes, caja e inventario en tiempo real desde cualquier dispositivo' },
  { icon: ShieldCheck,  text: 'Roles y permisos configurables para cada persona de tu equipo' },
  { icon: BarChart3,    text: 'Dashboard, finanzas y reportes para todos los giros de tu negocio' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [companies, setCompanies] = useState<{ slug: string; name: string }[]>([]);
  const [slug, setSlug]   = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy]   = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const r = await login(email, password, slug);
      if ('companies' in r) {
        setCompanies(r.companies);
        setSlug(r.companies[0].slug);
        setBusy(false);
        return;
      }
      router.replace(homeFor(r.user));
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">

      {/* ── Panel de marca (escritorio) ──────────────────────────────────── */}
      <aside className="brand-gradient relative hidden flex-col items-center justify-center overflow-hidden p-12 text-white lg:flex">
        {/* Destellos de fondo */}
        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-sky-300/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-16 h-[28rem] w-[28rem] rounded-full bg-blue-400/30 blur-3xl" />
        <div className="pointer-events-none absolute right-24 top-20 h-6 w-6 animate-float rounded-full bg-white/30" />
        <div className="pointer-events-none absolute bottom-40 left-20 h-4 w-4 animate-float rounded-full bg-white/25 [animation-delay:1.5s]" />
        <div className="pointer-events-none absolute left-1/3 top-12 h-3 w-3 animate-float rounded-full bg-white/20 [animation-delay:3s]" />

        {/* Logo sobre fondo blanco */}
        <div className="relative animate-fade-up rounded-[2rem] bg-white p-10 shadow-2xl shadow-blue-950/40 ring-1 ring-white/40">
          <BrandLogo isPlatform forceLight className="w-[320px] max-w-full" />
        </div>

        {/* Eslogan */}
        <p className="relative mt-6 text-center text-lg font-semibold text-white/90">
          {BRAND.tagline}
        </p>

        {/* Features */}
        <ul className="relative mt-8 max-w-md space-y-3 text-sm text-white/85">
          {FEATURES.map((f) => (
            <li key={f.text} className="flex items-center gap-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/15 ring-1 ring-white/25">
                <f.icon className="h-4 w-4" />
              </span>
              {f.text}
            </li>
          ))}
        </ul>
      </aside>

      {/* ── Formulario ───────────────────────────────────────────────────── */}
      <section className="relative flex flex-col items-center justify-center p-6">
        <div className="absolute right-4 top-4 flex items-center gap-2">
          <Link href="/" className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm transition-all hover:border-blue-200 hover:text-blue-600">
            ← Volver al inicio
          </Link>
          <ThemeToggle />
        </div>

        <div className="w-full max-w-sm animate-fade-up">

          {/* Logo mobile */}
          <div className="mx-auto mb-6 w-fit rounded-3xl bg-white p-4 shadow-lg ring-1 ring-black/5 dark:bg-card dark:ring-white/10 lg:hidden">
            <BrandLogo isPlatform forceLight className="w-48" />
          </div>

          {/* Título desktop */}
          <div className="mb-6 hidden text-center lg:block">
            <h1 className="brand-text text-3xl font-bold tracking-tight">Bienvenido</h1>
            <p className="mt-1 text-sm text-muted-foreground">Inicia sesión en {BRAND.name}</p>
          </div>

          <Card className="shadow-lg">
            <CardContent className="p-6">
              <form onSubmit={submit} className="space-y-4">

                <div>
                  <Label>Correo electrónico</Label>
                  <Input
                    type="email" required autoComplete="username"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); setCompanies([]); setSlug(''); }}
                  />
                </div>

                <div>
                  <Label>Contraseña</Label>
                  <Input
                    type="password" required autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>

                {companies.length > 0 && (
                  <div>
                    <Label>Tu cuenta existe en varias empresas. Elige una:</Label>
                    <Select value={slug} onChange={(e) => setSlug(e.target.value)}>
                      {companies.map((c) => (
                        <option key={c.slug} value={c.slug}>{c.name}</option>
                      ))}
                    </Select>
                  </div>
                )}

                <ErrorText error={error} />

                <Button size="lg" className="w-full" disabled={busy}>
                  {busy ? 'Entrando…' : companies.length ? 'Entrar a la empresa' : 'Iniciar sesión'}
                </Button>

              </form>
            </CardContent>
          </Card>

          <p className="mt-5 text-center text-sm text-muted-foreground">
            ¿Buscas tu orden?{' '}
            <Link href="/track" className="font-medium text-primary underline-offset-2 hover:underline">
              Consulta el estado aquí
            </Link>
          </p>

        </div>

        <p className="absolute bottom-4 text-xs text-muted-foreground">
          © {new Date().getFullYear()} {BRAND.name} · {BRAND.tagline}
        </p>
      </section>

    </main>
  );
}
