import { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AERS_LEVELS } from '../data/journeyData';

const JOURNEY_KEY = 'aers_journey_progress_v4';
const DEMO_KEY = 'aers_week15_demo_v1';

type DemoState = {
  acknowledged: boolean;
  panelComplete: boolean;
  taskComplete: boolean;
  reflectionDone: boolean;
};

/**
 * Week 15 — Final Demonstration operating sequence (AERS_Transform_Week_15_..._Pack v2.0).
 * Stages 1–7 are taken verbatim from the master control table.
 */
const STAGES = [
  { n: 1, name: 'Entry gate', activity: 'Confirm six-module completion, consent, accessibility and unresolved holds.', record: 'Eligibility and evidence checklist', owner: 'AERS facilitator or reviewer' },
  { n: 2, name: 'Preparation', activity: 'Confirm target role, job description, panel, task and permitted support.', record: 'Final preparation file and administration record', owner: 'Panel chair' },
  { n: 3, name: 'Demonstration', activity: 'Conduct professional introduction, résumé discussion, HR, behavioural and role-specific questions.', record: 'Final interview rubric and independent panel notes', owner: 'Panel members' },
  { n: 4, name: 'Workplace simulation', activity: 'Observe role-relevant task, discussion or scenario.', record: 'Employer-simulation rubric and artefact', owner: 'Qualified assessors' },
  { n: 5, name: 'Reflection', activity: 'Collect learner reflection and feedback acknowledgement.', record: 'Signed learner reflection', owner: 'Learner and facilitator' },
  { n: 6, name: 'Reassessment if needed', activity: 'Authorise only a comparable, focused repeat under controlled conditions.', record: 'Reassessment plan, result and moderation record', owner: 'Authorised reviewer' },
  { n: 7, name: 'Handover', activity: 'Record final Week 15 decision and readiness for ERI/Passport review.', record: 'Week 16 handover', owner: 'Reviewer' },
];

function allVerified(): boolean {
  try {
    const raw = localStorage.getItem(JOURNEY_KEY);
    if (!raw) return false;
    const p = JSON.parse(raw);
    return AERS_LEVELS.every((l) => (p.completedLevels || []).includes(l.id));
  } catch {
    return false;
  }
}

export function FinalDemonstrationScreen() {
  const navigate = useNavigate();
  const eligible = useMemo(() => allVerified(), []);
  const [s, setS] = useState<DemoState>(() => {
    try {
      const r = localStorage.getItem(DEMO_KEY);
      if (r) return JSON.parse(r);
    } catch {}
    return { acknowledged: false, panelComplete: false, taskComplete: false, reflectionDone: false };
  });

  useEffect(() => {
    try {
      localStorage.setItem(DEMO_KEY, JSON.stringify(s));
    } catch {}
  }, [s]);

  const done = s.acknowledged && s.panelComplete && s.taskComplete && s.reflectionDone;
  const toggle = (k: keyof DemoState) => setS((p) => ({ ...p, [k]: !p[k] }));

  return (
    <div style={{ maxWidth: 430, margin: '0 auto', padding: 16, paddingBottom: 40 }}>
      <button
        onClick={() => navigate('/journey')}
        style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: 8, padding: '6px 10px', fontSize: 13, cursor: 'pointer' }}
      >
        ← Back to Journey
      </button>

      <h1 style={{ fontSize: 20, fontWeight: 800, margin: '14px 0 4px' }}>
        Week 15 — Final Demonstration &amp; Reassessment
      </h1>
      <p style={{ fontSize: 13, color: '#475569', margin: 0 }}>
        Programme-wide performance gate after all six capability modules. Panel interview, employer-style simulation, moderation and
        reassessment authority.
      </p>

      {!eligible && (
        <div style={{ marginTop: 12, background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 10, padding: 10, fontSize: 12 }}>
          Not yet eligible — complete all 24 levels (6/10 + revisions acknowledged per module) before this gate unlocks.
        </div>
      )}

      {/* Entry gate + consolidation */}
      <div style={{ marginTop: 14, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 14 }}>
        <h3 style={{ fontSize: 14, margin: '0 0 6px' }}>6-Module consolidation (Baseline → Current)</h3>
        <p style={{ fontSize: 12, color: '#475569', margin: 0 }}>
          Your facilitator prepares the consolidation table and confirms evidence handover from Module 6. Review and acknowledge below.
        </p>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, marginTop: 10, cursor: 'pointer' }}>
          <input type="checkbox" checked={s.acknowledged} onChange={() => toggle('acknowledged')} />
          <span>I have reviewed my 6-module consolidation and evidence check.</span>
        </label>
      </div>

      {/* 7-stage operating sequence */}
      <h3 style={{ fontSize: 14, margin: '18px 0 8px', color: '#0f172a' }}>Week 15 operating sequence</h3>
      <div style={{ display: 'grid', gap: 8 }}>
        {STAGES.map((st) => (
          <div key={st.n} style={{ display: 'flex', gap: 10, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12 }}>
            <div
              style={{
                width: 28, height: 28, borderRadius: 14, background: '#0066f5', color: '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 13, fontWeight: 800, flexShrink: 0,
              }}
            >
              {st.n}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <strong style={{ fontSize: 13 }}>{st.name}</strong>
                <span style={{ fontSize: 10, color: '#64748b', whiteSpace: 'nowrap' }}>{st.owner}</span>
              </div>
              <p style={{ fontSize: 12, color: '#475569', margin: '4px 0 0' }}>{st.activity}</p>
              <p style={{ fontSize: 11, color: '#94a3b8', margin: '4px 0 0' }}>
                Required record: {st.record}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Panel & demonstration completion */}
      <div style={{ marginTop: 14, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 14 }}>
        <h3 style={{ fontSize: 14, margin: '0 0 8px' }}>Panel &amp; demonstration</h3>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, margin: '8px 0', cursor: 'pointer' }}>
          <input type="checkbox" checked={s.panelComplete} onChange={() => toggle('panelComplete')} />
          <span>Panel interview completed (structured question bank, independent scoring, calibration).</span>
        </label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, margin: '8px 0', cursor: 'pointer' }}>
          <input type="checkbox" checked={s.taskComplete} onChange={() => toggle('taskComplete')} />
          <span>Employer-style task / discussion + observation rubric completed.</span>
        </label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, margin: '8px 0', cursor: 'pointer' }}>
          <input type="checkbox" checked={s.reflectionDone} onChange={() => toggle('reflectionDone')} />
          <span>Post-interview reflection and professional presence review submitted.</span>
        </label>
      </div>

      {/* Week 15 decision */}
      <div style={{ marginTop: 10, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12, fontSize: 12, color: '#475569' }}>
        <strong style={{ color: '#0f172a' }}>Week 15 decision:</strong> Final demonstration complete · Complete with continuing
        development · Re-attempt authorised · Hold and review. Human authority only — the platform never approves a reassessment
        independently.
      </div>

      <button
        disabled={!eligible || !done}
        onClick={() => navigate('/journey/passport')}
        style={{
          width: '100%', marginTop: 16, padding: '12px 0', borderRadius: 10, border: 'none',
          background: eligible && done ? '#0066f5' : '#cbd5e1', color: '#fff',
          fontWeight: 800, fontSize: 14, cursor: eligible && done ? 'pointer' : 'not-allowed',
        }}
      >
        Continue to Week 16 — ERI &amp; Passport →
      </button>
      <p style={{ fontSize: 11, color: '#64748b', textAlign: 'center', marginTop: 8 }}>
        Controlled reassessment is comparable (not reuse) — fairness &amp; moderation apply.
      </p>
    </div>
  );
}
