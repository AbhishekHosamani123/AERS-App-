/* ============================================================
   Settings — toggles, language, currency
   ============================================================ */

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppBar } from '../components/ui/AppBar';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { Icon } from '../components/icons/Icon';
import { BRAND } from '../branding/brand';
import { useSettings, updateSetting } from '../state/settingsStore';
import { deleteAccount, errorText } from '../lib/backend';
import { clearSaved, saveNow } from '../lib/cloud';
import { afterDeletion, signOut } from '../lib/session';
import { showToast } from '../state/toastStore';
import './SettingsScreen.css';

const LANGUAGES = ['English', 'हिन्दी', 'தமிழ்', 'తెలుగు', 'ಕನ್ನಡ', 'मराठी'];
const CURRENCIES = ['INR ₹', 'USD $', 'EUR €'];

export function SettingsScreen() {
  const navigate = useNavigate();
  const settings = useSettings();
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [word, setWord] = useState('');

  /** Waits for the server, then the login screen opens with nothing left on this device. */
  async function leave(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch (e) {
      showToast(errorText(e), 'error');
      setBusy(false);
    }
  }

  return (
    <div className="settings">
      <AppBar tone="surface" onBack={() => navigate('/account')} title="Settings" />

      <div className="settings__scroll">
        {BRAND.SHOW_SAMPLE_CONTENT && (<section className="settings__group">
          <h4>Notifications</h4>
          <ToggleRow
            icon="bell"
            label="Push notifications"
            hint="Lectures, evidence & journey updates"
            checked={settings.notifications}
            onChange={(v) => updateSetting('notifications', v)}
          />
          <ToggleRow
            icon="offer"
            label="Announcements"
            hint="Events, workshops & news"
            checked={settings.offersAlerts}
            onChange={(v) => updateSetting('offersAlerts', v)}
          />
          <ToggleRow
            icon="pin"
            label="Journey alerts"
            hint="Level unlocks & assessment reminders"
            checked={settings.tripAlerts}
            onChange={(v) => updateSetting('tripAlerts', v)}
          />
        </section>)}

        <section className="settings__group">
          <h4>Preferences</h4>
          <SelectRow
            icon="globe"
            label="Language"
            options={LANGUAGES}
            value={settings.language}
            onSelect={(v) => updateSetting('language', v)}
          />
          {BRAND.SHOW_SAMPLE_CONTENT && (
          <SelectRow
            icon="wallet"
            label="Currency"
            options={CURRENCIES}
            value={settings.currency === 'INR' ? 'INR ₹' : settings.currency === 'USD' ? 'USD $' : 'EUR €'}
            onSelect={(v) => updateSetting('currency', v.split(' ')[0])}
          />
          )}
        </section>

        <section className="settings__group">
          <h4>App info</h4>
          <div className="settings__row">
            <Icon name="info" size={18} />
            <span>Version</span>
            <small>{BRAND.APP_VERSION}</small>
          </div>
          <div className="settings__row">
            <Icon name="grid" size={18} />
            <span>App</span>
            <small>{BRAND.APP_NAME}</small>
          </div>
        </section>

        <button
          className="settings__logout settings__row--danger"
          onClick={() => {
            if (!window.confirm('Clear all your saved data (progress, drafts, preferences)? This cannot be undone.')) return;
            void clearSaved().then(
              () => window.location.replace('/home'),
              (e) => showToast(errorText(e), 'error'),
            );
          }}
        >
          <Icon name="trash" size={17} /> Clear saved data
        </button>

        <button
          className="settings__logout"
          disabled={busy}
          onClick={() => leave(async () => { await saveNow(); await signOut(); })}
        >
          <Icon name="logout" size={17} /> Log out
        </button>

        {deleting ? (
          <section className="settings__group settings__delete">
            <h4>Delete my account</h4>
            <p>Your profile, journey, quiz results and all saved work will be deleted. This cannot be undone.</p>
            <TextField label="Type DELETE to confirm" autoCapitalize="characters" value={word} onChange={(e) => setWord(e.target.value)} />
            <Button block variant="danger" loading={busy} disabled={word.trim().toUpperCase() !== 'DELETE'} onClick={() => leave(async () => { await deleteAccount(); await afterDeletion(); })}>Delete my account</Button>
            <Button block variant="ghost" disabled={busy} onClick={() => { setDeleting(false); setWord(''); }}>Keep my account</Button>
          </section>
        ) : (
          <button className="settings__deletelink" onClick={() => setDeleting(true)}>Delete my account</button>
        )}
        <Link className="settings__deletelink" to="/privacy">Privacy Policy</Link>
      </div>
    </div>
  );
}

function ToggleRow({
  icon,
  label,
  hint,
  checked,
  onChange,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="settings__row">
      <Icon name={icon} size={18} />
      <span className="settings__row-text">
        <strong>{label}</strong>
        <small>{hint}</small>
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function SelectRow({
  icon,
  label,
  options,
  value,
  onSelect,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  label: string;
  options: string[];
  value: string;
  onSelect: (v: string) => void;
}) {
  return (
    <div className="settings__row">
      <Icon name={icon} size={18} />
      <span className="settings__row-text">
        <strong>{label}</strong>
      </span>
      <button
        className="settings__select"
        onClick={() => {
          /* simple cycler — taps advance to next option */
          const idx = options.indexOf(value);
          const next = options[(idx + 1) % options.length];
          onSelect(next);
          showToast(`${label}: ${next}`, 'info');
        }}
      >
        {value} <Icon name="chevron-down" size={13} />
      </button>
    </div>
  );
}
