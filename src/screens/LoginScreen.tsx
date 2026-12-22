/* ============================================================
   Login — email and password, new account, forgotten password
   ============================================================ */

import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { Icon } from '../components/icons/Icon';
import { Logo } from '../components/brand/Logo';
import { BRAND } from '../branding/brand';
import { AppError, errorText, recoveryClient } from '../lib/backend';
import { clearBlocked, resendCode, sendReset, signIn, signUp, useSession } from '../lib/session';
import { showToast } from '../state/toastStore';
import { validators } from '../utils/validation';
import './LoginScreen.css';

export function LoginFrame({ back, children }: { back?: string; children: ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className="login">
      {back ? (
        <button className="login__back" onClick={() => navigate(back)} aria-label="Back">
          <Icon name="chevron-left" size={22} />
        </button>
      ) : null}
      <div className="login__body">{children}</div>
    </div>
  );
}

function PasswordField({ label, value, onChange, error, isNew }: { label: string; value: string; onChange: (v: string) => void; error?: string | null; isNew?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="login__password">
      <TextField
        label={label}
        type={show ? 'text' : 'password'}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        maxLength={72}
        placeholder={isNew ? 'At least 8 characters' : 'Your password'}
        value={value}
        error={error}
        onChange={(e) => onChange(e.target.value)}
      />
      <button type="button" className="login__eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
        <Icon name="eye" size={18} />
      </button>
    </div>
  );
}

/** Runs a request, shows the button as busy and puts any problem under the form. */
function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };
  return { busy, error, run, clear: () => setError(null) };
}

const Problem = ({ text }: { text: string | null }) => (text ? <p className="login__error" role="alert"><Icon name="info" size={15} /> {text}</p> : null);

export function LoginScreen() {
  const navigate = useNavigate();
  const { blockedBy, notice } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null }>({});
  const s = useSubmit();

  function submit(ev: FormEvent) {
    ev.preventDefault();
    const e = { email: validators.email(email), password: password ? null : 'Enter your password' };
    setErrors(e);
    if (e.email || e.password) return;
    void s.run(async () => {
      try {
        await signIn(email, password);
      } catch (err) {
        if (!(err instanceof AppError) || err.code !== 'UNCONFIRMED') throw err;
        await resendCode(email);
        navigate('/account/otp', { state: { email: email.trim() } });
      }
    });
  }

  if (blockedBy) {
    return (
      <LoginFrame>
        <div className="login__icon"><Icon name="phone" size={28} /></div>
        <div className="login__copy">
          <h1>Already in use on another device</h1>
          <p>
            Your account is logged in on <strong>{blockedBy.label}</strong>. {BRAND.APP_NAME} works on one device at a time,
            so this device was not logged in.
          </p>
          <p>On the other device, open Account, then Settings, and tap Log out. Then log in here.</p>
        </div>
        <Button block size="lg" onClick={clearBlocked}>Back to login</Button>
      </LoginFrame>
    );
  }

  return (
    <LoginFrame>
      <Logo size={40} withWordmark />
      <div className="login__copy">
        <h1>Welcome aboard</h1>
        <p>Log in to continue your {BRAND.APP_NAME} journey.</p>
      </div>
      {notice && <p className="login__notice">{notice}</p>}
      <form className="login__form" noValidate onSubmit={submit}>
        <TextField label="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="you@example.com" value={email} error={errors.email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordField label="Password" value={password} error={errors.password} onChange={setPassword} />
        <Link className="login__link login__link--end" to="/forgot">Forgot password?</Link>
        <Problem text={s.error} />
        <Button block size="lg" type="submit" loading={s.busy}>Log in</Button>
      </form>
      <p className="login__resend">New to {BRAND.APP_NAME}? <Link className="login__link" to="/signup">Create account</Link></p>
    </LoginFrame>
  );
}

export function SignupScreen() {
  const navigate = useNavigate();
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const s = useSubmit();
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  function submit(ev: FormEvent) {
    ev.preventDefault();
    const e = {
      name: validators.name(f.name),
      email: validators.email(f.email),
      password: f.password.length < 8 ? 'Use at least 8 characters' : null,
      agree: agree ? null : 'Please tick the box to continue',
    };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    void s.run(async () => {
      if ((await signUp({ ...f, code: '' })) === 'confirm') navigate('/account/otp', { state: { email: f.email.trim() } });
    });
  }

  return (
    <LoginFrame back="/account/login">
      <Logo size={40} withWordmark />
      <div className="login__copy">
        <h1>Create your account</h1>
        <p>We'll email you a 6-digit code to verify it's you.</p>
      </div>
      <form className="login__form" noValidate onSubmit={submit}>
        <TextField label="Full name" autoComplete="name" maxLength={120} placeholder="Your name" value={f.name} error={errors.name} onChange={(e) => set('name')(e.target.value)} />
        <TextField label="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="you@example.com" value={f.email} error={errors.email} onChange={(e) => set('email')(e.target.value)} />
        <PasswordField isNew label="Password" value={f.password} error={errors.password} onChange={set('password')} />
        <label className="login__check">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>I am 18 or older, and I have read the <Link className="login__link" to="/privacy">Privacy Policy</Link>.</span>
        </label>
        <Problem text={(!agree && errors.agree) || s.error} />
        <Button block size="lg" type="submit" loading={s.busy}>Create account</Button>
      </form>
      <p className="login__resend">Already have an account? <Link className="login__link" to="/account/login">Log in</Link></p>
    </LoginFrame>
  );
}

export function ForgotScreen() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const s = useSubmit();
  return (
    <LoginFrame back="/account/login">
      <div className="login__icon"><Icon name={sent ? 'mail' : 'lock'} size={28} /></div>
      <div className="login__copy">
        <h1>{sent ? 'Check your email' : 'Forgot password?'}</h1>
        <p>{sent ? `If ${email.trim()} has an account, we sent a link to choose a new password.` : 'Enter your email and we will send you a link to choose a new one.'}</p>
      </div>
      {!sent && (
        <form
          className="login__form"
          noValidate
          onSubmit={(ev) => {
            ev.preventDefault();
            const e = validators.email(email);
            setError(e);
            if (!e) void s.run(async () => { await sendReset(email); setSent(true); });
          }}
        >
          <TextField label="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="you@example.com" value={email} error={error} onChange={(e) => setEmail(e.target.value)} />
          <Problem text={s.error} />
          <Button block size="lg" type="submit" loading={s.busy}>Send link</Button>
        </form>
      )}
    </LoginFrame>
  );
}

/** Opened from the emailed link. Uses a separate client, so it never takes the device slot. */
export function ResetScreen() {
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [tokens] = useState(() => {
    const h = new URLSearchParams(hash.slice(1));
    const t = { access_token: h.get('access_token') ?? '', refresh_token: h.get('refresh_token') ?? '' };
    if (t.access_token) window.history.replaceState(null, '', window.location.pathname);
    return t;
  });
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const s = useSubmit();
  if (!tokens.access_token) {
    return (
      <LoginFrame back="/account/login">
        <div className="login__copy"><h1>This link has expired</h1><p>Reset links work once and only for a short time.</p></div>
        <Button block size="lg" onClick={() => navigate('/forgot')}>Send a new link</Button>
      </LoginFrame>
    );
  }
  return (
    <LoginFrame>
      <div className="login__icon"><Icon name="lock" size={28} /></div>
      <div className="login__copy"><h1>Choose a new password</h1></div>
      <form
        className="login__form"
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          const e = password.length < 8 ? 'Use at least 8 characters' : null;
          setError(e);
          if (e) return;
          void s.run(async () => {
            const c = recoveryClient();
            const opened = await c.auth.setSession(tokens);
            if (opened.error) throw new AppError('RESET', 'This link has expired. Request a new one.');
            const r = await c.auth.updateUser({ password });
            if (r.error) throw new AppError('RESET', r.error.code === 'same_password' ? 'Choose a password you have not used before.' : 'Choose a stronger password.');
            await c.auth.signOut({ scope: 'local' });
            showToast('Password changed. Log in with the new one.', 'success');
            navigate('/account/login', { replace: true });
          });
        }}
      >
        <PasswordField isNew label="New password" value={password} error={error} onChange={setPassword} />
        <Problem text={s.error} />
        <Button block size="lg" type="submit" loading={s.busy}>Save password</Button>
      </form>
    </LoginFrame>
  );
}
