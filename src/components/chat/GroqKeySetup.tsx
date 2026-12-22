import { useState, type FormEvent } from 'react';
import { Button } from '../ui/Button';
import { Icon } from '../icons/Icon';
import { saveGroqKey } from '../../services/groqKey';

/** Shown in Help until the student has added their own free Groq key. */
export function GroqKeySetup({ notice, onReady }: { notice: string; onReady: () => void }) {
  const [key, setKey] = useState('');
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await saveGroqKey(key);
      onReady();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="groq-setup">
      <h2>Turn on your chat</h2>
      <p>One free key from Groq. About 2 minutes, only once.</p>
      <ol>
        <li><strong>Sign in to Groq</strong><a className="groq-setup__open" href="https://console.groq.com/keys" target="_blank" rel="noreferrer">Open <Icon name="arrow-right" size={15} /></a></li>
        <li><strong>Tap Create API Key</strong></li>
        <li><strong>Copy the key</strong></li>
        <li><strong>Paste it here</strong></li>
      </ol>
      <form onSubmit={submit} noValidate>
        <label htmlFor="groq-key">Your Groq API key</label>
        <input id="groq-key" type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="gsk_..." value={key} onChange={(e) => { setKey(e.target.value); setError(''); }} />
        {error && <p className="groq-setup__error" role="alert"><Icon name="info" size={15} /> {error}</p>}
        <Button block size="lg" type="submit" loading={busy} disabled={!key.trim()}>Turn on chat</Button>
      </form>
      <p className="groq-setup__safe"><Icon name="lock" size={14} /> Stays only on this phone. Never share it.</p>
    </div>
  );
}
