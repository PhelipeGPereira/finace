import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from '@tanstack/react-router';
import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { registerSchema, type RegisterInput } from '@finace/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api';
import { AuthFooterLink } from './auth-layout';
import { useRegister } from './hooks';

export function RegisterPage() {
  const navigate = useNavigate();
  const registerMutation = useRegister();
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  async function onSubmit(values: RegisterInput): Promise<void> {
    try {
      await registerMutation.mutateAsync(values);
      toast.success('Conta criada. Bem-vindo ao Finace.');
      await navigate({ to: '/', replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        for (const [field, message] of Object.entries(error.fieldErrors())) {
          if (field === 'name' || field === 'email' || field === 'password') {
            setError(field, { message });
          }
        }
        toast.error(error.problem.detail ?? error.message);
        return;
      }
      toast.error('Não foi possível criar a conta agora. Tente novamente.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold tracking-tight text-fg">Criar conta</h2>
        <p className="text-[13px] leading-5 text-fg-muted">
          Comece com um espaço só seu. Você pode convidar outras pessoas depois.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="name">Nome</Label>
          <Input
            id="name"
            autoComplete="name"
            autoFocus
            placeholder="Como devemos te chamar"
            invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'name-error' : undefined}
            {...register('name')}
          />
          {errors.name && (
            <p id="name-error" className="text-xs text-danger">
              {errors.name.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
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
              autoComplete="new-password"
              placeholder="Ao menos 10 caracteres"
              className="pr-9"
              invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-error' : 'password-hint'}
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
          {errors.password ? (
            <p id="password-error" className="text-xs text-danger">
              {errors.password.message}
            </p>
          ) : (
            <p id="password-hint" className="text-xs text-fg-muted">
              Use uma frase longa que só você saiba.
            </p>
          )}
        </div>

        <Button
          type="submit"
          className="w-full"
          loading={registerMutation.isPending || isSubmitting}
        >
          Criar conta
        </Button>
      </form>

      <AuthFooterLink prompt="Já tem conta?" label="Entrar" to="/login" />
    </div>
  );
}
