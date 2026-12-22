import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { BRAND } from '../branding/brand';
import { AERS_LEVELS, AERS_MODULES } from '../data/journeyData';

const JOURNEY_KEY = 'aers_journey_progress_v4';

type DomainStatus = 'Complete' | 'Developing' | 'Not started';

interface EriDomain {
  id: number;
  name: string;
  evidence: string;
  levels: number[]; // lesson ids that produce this domain's evidence
}

/**
 * Week 16 — Seven ERI evidence domains (AERS_Transform_Week_16_..._Pack v2.0).
 * Domain evidence basis is taken verbatim from the master; lesson mapping is
 * the app's own (module → domain) wiring.
 */
const ERI_DOMAINS: EriDomain[] = [
  { id: 1, name: 'Career clarity and direction', evidence: 'Career direction, role research and approved action plan', levels: [1, 2, 3, 4] },
  { id: 2, name: 'Résumé and professional profile', evidence: 'Verified résumé, claim-to-evidence mapping and professional profile', levels: [5, 6, 7, 8] },
  { id: 3, name: 'Communication', evidence: 'Introduction, workplace communication, listening, discussion and presentation evidence', levels: [9, 10, 11, 12] },
  { id: 4, name: 'Aptitude and problem solving', evidence: 'Controlled practice, reasoning, error analysis and improvement evidence', levels: [13, 14, 15, 16] },
  { id: 5, name: 'Workplace readiness and behaviour', evidence: 'Scenario responses, professional judgement, teamwork, ownership and responsible conduct', levels: [17, 18, 19, 20] },
  { id: 6, name: 'Interview and selection performance', evidence: 'Role preparation, structured responses, final interview and employer simulation', levels: [21, 22, 23, 24] },
  { id: 7, name: 'Learning ownership and evidence integrity', evidence: 'Completion, feedback application, revision discipline, authenticity and Responsible-AI declarations', levels: [1, 5, 9, 13, 17, 21] },
];

function domainStatus(d: EriDomain, completed: number[]): DomainStatus {
  const done = d.levels.filter((l) => completed.includes(l)).length;
  if (done === d.levels.length) return 'Complete';
  if (done > 0) return 'Developing';
  return 'Not started';
}

export function PassportScreen() {
  const navigate = useNavigate();
  const { completedLevels } = useMemo(() => {
    try {
      const raw = localStorage.getItem(JOURNEY_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        return { completedLevels: p.completedLevels || [] };
      }
    } catch {}
    return { completedLevels: [] };
  }, []);
  const totalDone = completedLevels.length;
  const modulesDone = AERS_MODULES.filter((m) =>
    AERS_LEVELS.filter((l) => l.moduleId === m.id).every((l) => completedLevels.includes(l.id))
  ).length;

  const statusChip = (s: DomainStatus) => {
    const tone = s === 'Complete' ? '#16a34a' : s === 'Developing' ? '#d97706' : '#94a3b8';
    return {
      background: s === 'Complete' ? '#f0fdf4' : s === 'Developing' ? '#fffbeb' : '#f8fafc',
      color: tone,
      border: `1px solid ${tone}44`,
    };
  };

  return (
    <div style={{ maxWidth: 430, margin: '0 auto', padding: 16, paddingBottom: 40 }}>
      <button
        onClick={() => navigate('/journey')}
        style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: 8, padding: '6px 10px', fontSize: 13, cursor: 'pointer' }}
      >
        ← Back to Journey
      </button>

      <h1 style={{ fontSize: 20, fontWeight: 800, margin: '14px 0 4px' }}>
        Employability Passport
      </h1>

      {/* Status overview */}
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <div style={{ flex: 1, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '10px 12px' }}>
          <strong style={{ fontSize: 18 }}>{totalDone}/24</strong>
          <div style={{ fontSize: 11, color: '#64748b' }}>Levels complete</div>
        </div>
        <div style={{ flex: 1, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '10px 12px' }}>
          <strong style={{ fontSize: 18 }}>{modulesDone}/6</strong>
          <div style={{ fontSize: 11, color: '#64748b' }}>Modules complete</div>
        </div>
      </div>

      {/* Seven ERI evidence domains */}
      <h3 style={{ fontSize: 14, margin: '18px 0 8px', color: '#0f172a' }}>
        Your seven areas
      </h3>
      <div style={{ display: 'grid', gap: 8 }}>
        {ERI_DOMAINS.map((d) => {
          const st = domainStatus(d, completedLevels);
          const chip = statusChip(st);
          return (
            <div key={d.id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 13 }}>{d.id}. {d.name}</strong>
                <span style={{ ...chip, fontSize: 11, fontWeight: 800, padding: '3px 8px', borderRadius: 999, whiteSpace: 'nowrap' }}>
                  {st}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {BRAND.SHOW_SAMPLE_CONTENT && (<>
      {/* Validation & release */}
      <div style={{ marginTop: 14, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 14 }}>
        <h3 style={{ fontSize: 14, margin: '0 0 6px' }}>Validation &amp; release</h3>
        <p style={{ fontSize: 12, color: '#475569', margin: 0 }}>
          Authorised reviewer validates identity, domain statuses, evidence links, limitations and sharing controls before the
          Passport can be released. No automatic issuance.
        </p>
        <button
          onClick={() => navigate('/journey')}
          style={{ marginTop: 10, padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
        >
          Open Journey passport →
        </button>
      </div>

      {/* 30/60/90 progression plan */}
      <div style={{ marginTop: 10, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 14 }}>
        <h3 style={{ fontSize: 14, margin: '0 0 6px' }}>30 / 60 / 90-day progression plan</h3>
        <p style={{ fontSize: 12, color: '#475569', margin: 0 }}>
          Required action areas, referral / continuing-development record, completion decision and release. Your facilitator will
          issue the plan after the final evidence conference.
        </p>
      </div>
      </>)}

    </div>
  );
}
