/* Public pages. Google Play needs both to open without logging in. */

import { useNavigate } from 'react-router-dom';
import { Icon } from '../components/icons/Icon';
import './LoginScreen.css';

function Back() {
  const navigate = useNavigate();
  return <button className="login__back" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))} aria-label="Back"><Icon name="chevron-left" size={22} /></button>;
}

export function PrivacyScreen() {
  return (
    <article className="legal">
      <Back />
      <h1>Privacy Policy</h1>
      <p>AERS (ASV Employment Readiness Standard). Last updated 22 December 2026.</p>
      <p>This policy explains what the AERS app collects, why, who can see it and how you can remove it. AERS is for adults aged 18 and over.</p>
      <h2>What we collect</h2>
      <ul>
        <li>Account: your name, email and password. Passwords are stored only in encrypted (hashed) form.</li>
        <li>Learning: onboarding choices, journey progress, quiz results, worksheet answers and app settings.</li>
        <li>Study assistant: your chat, saved so you can continue it.</li>
        <li>Device: an app-specific device identifier and a device name, used only to keep your account on one device at a time.</li>
      </ul>
      <p>We do not collect your location or contacts, show adverts, or sell your data.</p>
      <h2>Why we use it</h2>
      <p>To run your account, save your progress and keep your account secure.</p>
      <h2>Who can see it</h2>
      <ul>
        <li>You, and the authorised AERS team that runs the app.</li>
        <li>Supabase, which stores the data for us, and Vercel, which hosts the app.</li>
        <li>Groq, only if you turn on the help chat with your own Groq key. It receives the messages you type there and which levels you have finished. Your key stays on your device.</li>
      </ul>
      <h2>How long we keep it</h2>
      <p>We keep your data while your account exists. When you delete your account, your profile and progress are deleted straight away. A security log of actions stays, with a random identifier that no longer links to your name. Backups expire on our provider’s schedule.</p>
      <h2>Your choices</h2>
      <p>You can correct your name in Account, and delete your account and data in Account, then Settings. For questions or a copy of your data, use the developer contact on the AERS page in Google Play.</p>
    </article>
  );
}

export function DeleteInfoScreen() {
  return (
    <article className="legal">
      <Back />
      <h1>Delete your AERS account</h1>
      <p>You can delete your account and its data yourself, in the app or on this website.</p>
      <ol>
        <li>Log in to AERS.</li>
        <li>Open Account, then Settings.</li>
        <li>Tap Delete my account, and type DELETE to confirm.</li>
      </ol>
      <h2>What is deleted</h2>
      <p>Your profile, onboarding, journey progress, quiz results, worksheets, settings and chat. This happens straight away and cannot be undone.</p>
      <h2>What is kept</h2>
      <p>A security log of actions, with a random identifier that no longer links to your name. Backups expire on our provider’s schedule.</p>
      <h2>Cannot log in?</h2>
      <p>Use Forgot password on the login screen first. If that does not work, use the developer contact on the AERS page in Google Play.</p>
    </article>
  );
}
