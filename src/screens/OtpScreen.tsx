/* ============================================================
   OTP — 6-digit code sent to the student's email
   ============================================================ */

import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Icon } from '../components/icons/Icon';
import { errorText } from '../lib/backend';
import { resendCode, verifyCode } from '../lib/session';
import { showToast } from '../state/toastStore';
import { LoginFrame } from './LoginScreen';

const WAIT = 60; // Supabase sends one email per address each minute.

export function OtpScreen() {
  const navigate = useNavigate();
  const email = (useLocation().state as { email?: string } | null)?.email ?? '';
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(WAIT);

  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);

  if (!email) return <Navigate to="/account/login" replace />;

  async function confirm(code: string) {
    if (code.length < 6 || busy) return;
    setBusy(true);
    try {
      if (!(await verifyCode(email, code))) navigate('/account/login', { replace: true });
    } catch (e) {
      setOtp('');
      setError(errorText(e));
    }
    setBusy(false);
  }

  async function resend() {
    setError(null);
    try {
      await resendCode(email);
      setSeconds(WAIT);
      showToast('New code sent', 'success');
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <LoginFrame back="/account/login">
      <div className="login__icon"><Icon name="mail" size={28} /></div>
      <div className="login__copy">
        <h1>Verify your email</h1>
        <p>Enter the 6-digit code sent to <strong>{email}</strong></p>
      </div>

      <div className="otp-field">
        <input
          className="otp-field__input"
          aria-label="6-digit code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          autoFocus
          value={otp}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 6);
            setOtp(v);
            setError(null);
            if (v.length === 6) void confirm(v);
          }}
        />
        <div className="otp-boxes" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={`otp-box ${otp.length > i ? 'is-filled' : ''} ${otp.length === i ? 'is-cursor' : ''}`}>{otp[i] ?? ''}</span>
          ))}
        </div>
      </div>
      {error && <p className="login__error" role="alert"><Icon name="info" size={15} /> {error}</p>}

      <Button block size="lg" loading={busy} onClick={() => confirm(otp)} disabled={otp.length < 6}>Verify & continue</Button>

      <p className="login__resend">
        {seconds > 0 ? <>Resend code in <strong>{seconds}s</strong></> : <button className="otp__resendbtn" onClick={resend}>Resend code</button>}
      </p>
    </LoginFrame>
  );
}
