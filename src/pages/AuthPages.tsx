import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../context/AuthContext';
import { Button, Input, Notice } from '../components/common';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
  remember: z.boolean(),
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.'),
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(8, 'Use at least 8 characters.'),
  confirmPassword: z.string(),
}).refine((value) => value.password === value.confirmPassword, {
  path: ['confirmPassword'],
  message: 'Passwords do not match.',
});

type LoginValues = z.infer<typeof loginSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

function Brand() {
  return <div className="auth-brand"><div className="brand-mark">m</div><span className="brand-name">moneta<span>.</span></span></div>;
}

export function LoginPage() {
  const { user, ready, login } = useAuth();
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', remember: false },
  });

  if (!ready) return <div className="auth-loading">Opening your private workspace…</div>;
  if (user) return <Navigate to="/dashboard" replace />;

  const submit = async (values: LoginValues) => {
    setError('');
    try {
      await login(values.email, values.password, values.remember);
      navigate('/dashboard', { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to log in.');
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-left">
        <Brand />
        <div className="auth-message">
          <div className="auth-kicker"><span className="live-dot" /> YOUR MONEY, UNDER CONTROL</div>
          <h1>A little more<br />clarity. Every day.</h1>
          <p>A calm, private space to understand where your money goes — and make every rupee count.</p>
        </div>
        <div className="auth-art">
          <div className="art-card art-card-back"><span>MONTHLY OVERVIEW</span><strong>Income&nbsp; · &nbsp;Expenses</strong><i>YOUR SUMMARY</i></div>
          <div className="art-card art-card-front"><div className="art-top"><span>AVAILABLE BALANCE</span><span className="art-dot" /></div><strong>••••••</strong><div className="art-wave"><b /><b /><b /><b /><b /><b /><b /><b /><b /><b /><b /><b /><b /><b /><b /><b /></div></div>
          <div className="art-circle" />
        </div>
        <div className="auth-privacy"><ShieldCheck size={16} /> Private by design. Your data stays on this device.</div>
      </div>
      <div className="auth-right">
        <section className="auth-form-wrap">
          <div className="auth-form-icon"><LockKeyhole size={21} /></div>
          <div className="auth-form-heading"><h2>Welcome back</h2><p>Sign in to your local Moneta account.</p></div>
          {error && <Notice>{error}</Notice>}
          <form onSubmit={handleSubmit(submit)} className="form-stack">
            <Input label="Email address" type="email" placeholder="you@example.com" autoComplete="email" {...register('email')} />
            {errors.email && <span className="field-error">{errors.email.message}</span>}
            <label className="field">
              <span className="field-label">Password</span>
              <span className="password-wrap">
                <input className="input" type={visible ? 'text' : 'password'} placeholder="Enter your password" autoComplete="current-password" {...register('password')} />
                <button type="button" className="password-toggle" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button>
              </span>
              {errors.password && <span className="field-error">{errors.password.message}</span>}
            </label>
            <div className="form-inline"><label className="check-label"><input type="checkbox" {...register('remember')} /><span>Remember me</span></label><button type="button" className="text-button" onClick={() => window.alert('For privacy, Moneta cannot reset a forgotten local password. Restore your account data only from a backup; the password itself is not included in backups.')}>Forgot password?</button></div>
            <Button type="submit" disabled={isSubmitting} className="button-wide">{isSubmitting ? 'Signing in…' : 'Sign in'} <span>→</span></Button>
          </form>
          <div className="auth-divider"><span>NEW TO MONETA?</span></div>
          <Link className="button button-secondary button-wide create-account" to="/register">Create a local account</Link>
          <p className="local-disclaimer">This account is stored only in this browser. It is not an online or server-backed login.</p>
        </section>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { user, ready, register: createAccount } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '', confirmPassword: '' },
  });

  if (!ready) return <div className="auth-loading">Opening your private workspace…</div>;
  if (user) return <Navigate to="/dashboard" replace />;

  const submit = async (values: RegisterValues) => {
    setError('');
    try {
      await createAccount({ fullName: values.fullName, email: values.email, password: values.password });
      navigate('/dashboard', { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to create the account.');
    }
  };

  return (
    <div className="auth-screen auth-register">
      <div className="auth-left">
        <Brand />
        <div className="auth-message"><div className="auth-kicker"><span className="live-dot" /> A FRESH START</div><h1>Your money.<br />Your own terms.</h1><p>Create a private workspace for your day-to-day finances. No bank connection, no cloud account, no backend.</p></div>
        <div className="register-note"><ShieldCheck size={20} /><div><strong>Local-first by default</strong><span>Your password is protected with PBKDF2 hashing. Keep a backup of your data in Settings.</span></div></div>
        <div className="auth-privacy"><ShieldCheck size={16} /> Private by design. Your data stays on this device.</div>
      </div>
      <div className="auth-right">
        <section className="auth-form-wrap">
          <div className="auth-form-icon"><LockKeyhole size={21} /></div>
          <div className="auth-form-heading"><h2>Create your account</h2><p>Your account is stored in this browser only.</p></div>
          {error && <Notice>{error}</Notice>}
          <form onSubmit={handleSubmit(submit)} className="form-stack">
            <Input label="Full name" placeholder="Your name" autoComplete="name" {...register('fullName')} />
            {errors.fullName && <span className="field-error">{errors.fullName.message}</span>}
            <Input label="Email address" type="email" placeholder="you@example.com" autoComplete="email" {...register('email')} />
            {errors.email && <span className="field-error">{errors.email.message}</span>}
            <label className="field"><span className="field-label">Password</span><span className="password-wrap"><input className="input" type={visible ? 'text' : 'password'} placeholder="At least 8 characters" autoComplete="new-password" {...register('password')} /><button type="button" className="password-toggle" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>{errors.password && <span className="field-error">{errors.password.message}</span>}</label>
            <Input label="Confirm password" type={visible ? 'text' : 'password'} placeholder="Re-enter your password" autoComplete="new-password" {...register('confirmPassword')} />
            {errors.confirmPassword && <span className="field-error">{errors.confirmPassword.message}</span>}
            <Button type="submit" disabled={isSubmitting} className="button-wide">{isSubmitting ? 'Creating account…' : 'Create account'} <span>→</span></Button>
          </form>
          <div className="auth-bottom-link">Already have an account? <Link to="/login">Sign in</Link></div>
          <p className="local-disclaimer">There is no password recovery service. Your local backup does not include credentials.</p>
        </section>
      </div>
    </div>
  );
}
