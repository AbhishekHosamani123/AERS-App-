/** AERS Assistant: answers questions about the app and the course, using the student's own Groq key. */
import { AERS_LEVELS, AERS_MODULES } from '../data/journeyData';
import { readGroqKey } from './groqKey';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
}

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

const PRIMARY_MODEL = 'openai/gpt-oss-120b';
const FALLBACK_MODELS = ['openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'groq/compound'];

/** What the assistant knows about the app, and how far this student has got. */
function systemPrompt() {
  let done: number[] = [];
  let current = 1;
  try {
    const p = JSON.parse(localStorage.getItem('aers_journey_progress_v4') ?? '{}');
    done = p.completedLevels ?? done;
    current = p.currentLevel ?? current;
  } catch {
    // Unreadable progress: describe a new student.
  }
  const map = AERS_MODULES.map((m) => `Module ${m.id} ${m.name}: ` + AERS_LEVELS.filter((l) => l.moduleId === m.id).map((l) => `Level ${l.numberStr} ${l.title}`).join('; ')).join('\n');
  return `You are the AERS Assistant, the help chat inside the AERS app (ASV Employment Readiness Standard), an employability course for students aged 18 and over.

Your main job is to help students use this app and finish the course. You may also explain lesson topics, resumes, interviews, aptitude and workplace skills. If asked about something unrelated, say briefly that you help with AERS and career preparation.

THE APP
- Bottom menu: Home, Journey, Offers, Help, Account.
- Home: shortcuts (My Progress, Passport) and the current learning stage with a Continue button. The bell at the top opens notifications.
- Journey: the map of all 24 levels in 6 modules. Tap a level's book to open it. Stars and percent complete are at the top. The Employability Passport is at the end of the map.
- Every level has 6 steps: Learning Objectives, Lesson Notes, Concept Video, Knowledge Check Quiz (60% to pass), Worksheet, Evidence. On the last step tap Use my worksheet, tick the declaration and tap Finish level. Stars come from the best quiz score. The language button at the top of Notes, Video, Quiz and Worksheet switches between English and Kannada.
- Offers: the student's own finished levels and their stars.
- Account: Passport and settings. The pencil edits the name.
- Settings (inside Account): notifications, language, Clear saved data, Log out, Delete my account, Privacy Policy.
- An account works on one device at a time. To move to another phone, log out on the first one. Progress is saved to the account and comes back after login.
- Forgotten password: on the login screen tap Forgot password and open the emailed link.

THE COURSE
${map}

THIS STUDENT: finished levels ${done.join(', ') || 'none'}; now on level ${current}; ${done.length} of 24 complete.

RULES
- Use simple English and short answers. Use numbered steps for how-to questions.
- Only describe app features listed above. If you do not know, say so. Never invent features, results, deadlines, people or contact details.
- You cannot see or change the student's account, scores or submissions, and you cannot promise a job.
- Do not write quiz answers or evidence for the student to submit as their own. Explain the idea instead.`;
}

/** Groq refused the key, so the student needs to paste a new one. */
export class KeyError extends Error {}

/**
 * Send a conversation to the Groq API and return the assistant response.
 */
export async function sendStudyQuestion(
  history: ChatMessage[],
  userPrompt: string
): Promise<string> {
  const messages = [
    { role: 'system', content: systemPrompt() },
    ...history
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && !/^(init|err)-/.test(m.id))
      .slice(-10) // Keep last 10 messages for context
      .map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: userPrompt },
  ];

  // Try primary model first, fallback if unavailable
  const modelsToTry = [PRIMARY_MODEL, ...FALLBACK_MODELS];

  let lastError: Error | null = null;

  for (const model of modelsToTry) {
    try {
      const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${readGroqKey()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.4,
          max_completion_tokens: 2048,
          ...(model.startsWith('openai/') && { reasoning_effort: 'low' }),
        }),
      });

      if (response.status === 401) throw new KeyError('Your Groq key no longer works. Please paste a new one.');
      if (response.status === 429) throw new Error('You have used your free Groq limit for now. Please wait a minute and try again.');
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData?.error?.message || `Groq API error ${response.status}`);
      }

      const data = await response.json();
      const reply = data.choices?.[0]?.message?.content;
      if (reply) {
        return reply.trim();
      }
    } catch (err: any) {
      if (err instanceof KeyError) throw err;
      if (err instanceof TypeError) throw new Error('No connection. Check your internet and try again.');
      console.warn(`Groq request failed for model ${model}:`, err);
      lastError = err;
    }
  }

  throw lastError || new Error('Failed to get a response from the AERS Assistant. Please try again.');
}
