import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from '@tanstack/react-router';
import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { loginSchema, type LoginInput } from '@finace/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { AuthFooterLink } from './auth-layout';
import { useLogin } from './hooks';

export function LoginPage() {
  const navigate = useNavigate();
  const login = useLogin();
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  async function onSubmit(values: LoginInput): Promise<void> {
    try {
      await login.mutateAsync(values);
      await navigate({ to: '/', replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        for (const [field, message] of Object.entries(error.fieldErrors())) {
          if (field === 'email' || field === 'password') setError(field, { message });
        }
        toast.error(error.problem.detail ?? error.message);
        return;
      }
      toast.error('Não foi possível entrar agora. Verifique sua conexão.');
    }
  }

  function fillDemo(): void {
    setValue('email', 'demo@finace.app');
    setValue('password', 'finace@2026');
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold tracking-tight text-fg">Entrar</h2>
        <p className="text-[13px] leading-5 text-fg-muted">
          Use seu e-mail e senha para abrir o painel.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            autoFocus
            placeholder="voce@exemplo.com"
            invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'email-error' : undefined}
            {...register('email')}
          />
          {errors.email && (
            <p id="email-error" className="text-xs text-danger">
              {errors.email.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Senha</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Sua senha"
              className="pr-9"
              invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-error' : undefined}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              className="absolute inset-y-0 right-0 grid w-9 place-items-center text-fg-muted transition-colors hover:text-fg"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden />
              ) : (
                <Eye className="size-4" aria-hidden />
              )}
            </button>
          </div>
          {errors.password && (
            <p id="password-error" className="text-xs text-danger">
              {errors.password.message}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full" loading={login.isPending || isSubmitting}>
          Entrar
        </Button>
      </form>

      {import.meta.env.DEV && (
        <div
          className={cn(
            'rounded-md border border-dashed bg-surface-2/60 px-3 py-2.5 text-xs text-fg-muted',
          )}
        >
          <p className="font-medium text-fg">Ambiente de desenvolvimento</p>
          <p className="mt-0.5">Dados de demonstração: demo@finace.app · finace@2026</p>
          <button
            type="button"
            onClick={fillDemo}
            className="mt-1.5 font-medium text-accent hover:underline"
          >
            Preencher automaticamente
          </button>
        </div>
      )}

      <AuthFooterLink prompt="Ainda não tem conta?" label="Criar conta" to="/register" />
    </div>
  );
}
