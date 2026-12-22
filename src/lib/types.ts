export type Stage = 'consent' | 'orientation' | 'baseline' | 'pathway_review' | 'pathway_ack' | 'active' | 'hold';
export type Role = 'learner' | 'reviewer' | 'admin';
export type EvidenceStatus =
  | 'submitted' | 'under_review' | 'verified' | 'verified_with_revision' | 'evidence_pending' | 'rejected' | 'hold';
export type ModuleState = 'locked' | 'active' | 'review_pending' | 'verified' | 'conditional' | 'intervention' | 'hold';

export interface LessonState { id: number; open: boolean; status: EvidenceStatus | null; quiz_passed: boolean; steps: string[] }
export interface ModuleInfo { id: number; state: ModuleState; lessons: LessonState[] }
export interface Pathway {
  decision: 'approved' | 'action_required' | 'hold';
  strength: string; priority_gap: string; module1_focus: string; note: string; decided_at: string; acknowledged_at: string | null;
}
export interface Session {
  id: string; week: number; title: string; starts_at: string; mode: 'online' | 'in_person'; location: string;
  cancelled?: boolean; attendance?: string | null; commitment?: string | null; cohort?: string;
}
export interface Passport { status: 'issued' | 'withheld' | 'revoked'; passport_no: string; decided_at: string; note: string }

export interface Me {
  id: string; role: Role; stage: Stage; full_name: string; phone: string; programme: string; study_year: string;
  career_interest: string; support_preference: string; language: 'en' | 'kn'; created_at: string;
  institution: string | null; cohort: string | null; consent_ok: boolean;
  device: { label: string; since: string } | null;
  pathway: Pathway | null; modules: ModuleInfo[]; final_open: boolean; final_status: EvidenceStatus | null;
  passport: Passport | null; unread: number; to_acknowledge: number; next_session: Session | null;
  rules: { quiz_pass: number; quiz_questions: number; evidence_min: number };
}

export interface Review {
  id: string; decision: EvidenceStatus; scores: number[]; total: number; feedback: string; due_date: string | null;
  reviewer_name: string; acknowledged_at: string | null; created_at: string;
}
export interface Submission {
  id: string; lesson_id: number; version: number; status: EvidenceStatus; response: Record<string, string>;
  file_name: string | null; file_path: string | null; ai_used: boolean; ai_note: string; submitted_at: string; reviews: Review[];
}
export interface LessonDetail {
  open: boolean; steps: string[]; drafts: Record<string, string>;
  quiz: { left: number; passed: boolean; best: number | null }; submissions: Submission[];
}

export const STATUS_LABEL: Record<EvidenceStatus, string> = {
  submitted: 'Submitted', under_review: 'Under review', verified: 'Verified', verified_with_revision: 'Verified with revision',
  evidence_pending: 'Evidence pending', rejected: 'Not accepted', hold: 'On hold',
};
export type Tone = 'navy' | 'teal' | 'gold' | 'red' | 'grey';
export const STATUS_TONE: Record<EvidenceStatus, Tone> = {
  submitted: 'navy', under_review: 'navy', verified: 'teal', verified_with_revision: 'gold',
  evidence_pending: 'gold', rejected: 'red', hold: 'red',
};
export const MODULE_LABEL: Record<ModuleState, string> = {
  locked: 'Not open yet', active: 'In progress', review_pending: 'Waiting for review', verified: 'Verified',
  conditional: 'Passed with a condition', intervention: 'Support needed', hold: 'On hold',
};
export const MODULE_TONE: Record<ModuleState, Tone> = {
  locked: 'grey', active: 'navy', review_pending: 'navy', verified: 'teal', conditional: 'gold', intervention: 'gold', hold: 'red',
};
/** A new version may be sent when there is none yet, or the last one needs work. */
export const canSubmit = (s: EvidenceStatus | null | undefined) =>
  !s || s === 'verified_with_revision' || s === 'evidence_pending' || s === 'rejected';
