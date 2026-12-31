export type UserRole = 'admin' | 'recruiter' | 'hiring_manager' | 'interviewer' | 'observer'
export type JobStatus = 'draft' | 'active' | 'paused' | 'closed'
export type PipelineStage = 'applied' | 'screening' | 'interview' | 'assessment' | 'offer' | 'hired' | 'rejected'
export type ApplicationStatus = 'active' | 'rejected' | 'hired' | 'withdrawn'
export type InterviewType = 'phone_screen' | 'video' | 'onsite' | 'technical' | 'hr'
export type InterviewStatus = 'scheduled' | 'completed' | 'cancelled' | 'rescheduled'
export type FeedbackVerdict = 'strong_yes' | 'yes' | 'no' | 'strong_no'
export type OfferStatus = 'draft' | 'pending_approval' | 'approved' | 'sent' | 'accepted' | 'declined' | 'expired'
export type RequisitionStatus = 'draft' | 'accepted' | 'rejected'
export type CandidateSource = 'linkedin' | 'email' | 'referral' | 'manual' | 'other'
export type RoundType = 'interview' | 'assignment'

export interface Round {
  id: string
  type: RoundType
  name: string
}

export interface AssignmentLink {
  id: string
  name: string
  url: string
}

export interface AssignmentSend {
  link_id: string
  sent_at: string
  sent_by: string
}

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  avatar_url?: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Job {
  id: string
  title: string
  department?: string
  location?: string
  employment_type?: string
  description?: string
  requirements?: string
  salary_min?: number
  salary_max?: number
  headcount?: number
  status: JobStatus
  linkedin_job_url?: string
  hiring_manager_id?: string
  recruiter_id?: string
  second_recruiter_id?: string | null
  pipeline_stages: string[]
  panel_emails: string[]
  rounds: Round[]
  assignment_links: AssignmentLink[]
  created_by?: string
  created_at: string
  updated_at: string
  // joins
  hiring_manager?: User
  recruiter?: User
  application_count?: number
}

export interface Candidate {
  id: string
  name: string
  email?: string
  phone?: string
  linkedin_url?: string
  linkedin_profile?: Record<string, unknown>
  resume_url?: string
  source: CandidateSource
  tags?: string[]
  notes?: string
  created_at: string
  updated_at: string
}

export interface Application {
  id: string
  candidate_id: string
  job_id: string
  stage: PipelineStage
  status: ApplicationStatus
  rejection_reason?: string | null
  rejected_from_stage?: string | null
  rejected_from_name?: string | null
  rejected_at?: string | null
  applied_at: string
  stage_updated_at: string
  created_at: string
  assignment_sends: AssignmentSend[]
  // joins
  candidate?: Candidate
  job?: Job
  interviews?: Interview[]
  latest_feedback?: Feedback[]
  offers?: { id: string; status: OfferStatus }[]
}

export interface Interview {
  id: string
  application_id: string
  type: InterviewType
  title?: string
  scheduled_at: string
  duration_min: number
  meet_link?: string
  location?: string
  notes?: string
  status: InterviewStatus
  round_id?: string | null
  round_name?: string | null
  interviewer_emails?: string[]
  created_by?: string
  created_at: string
  updated_at: string
  // joins
  interviewers?: User[]
  feedback?: Feedback[]
  application?: Application
}

export interface Feedback {
  id: string
  interview_id: string
  application_id: string
  submitted_by: string
  scorecard?: Record<string, unknown>
  overall_verdict?: FeedbackVerdict
  notes?: string
  is_submitted: boolean
  submitted_at?: string
  created_at: string
  // joins
  interviewer?: User
}

export interface Offer {
  id: string
  application_id: string
  salary?: number
  currency: string
  start_date?: string
  expiry_date?: string
  status: OfferStatus
  letter_content?: string
  letter_url?: string
  additional_terms?: string
  created_by?: string
  approved_by?: string
  sent_at?: string
  signed_at?: string
  created_at: string
  updated_at: string
}

export interface Requisition {
  id: string
  raw_email_id?: string
  from_email?: string
  subject?: string
  raw_body?: string
  parsed_title?: string
  parsed_department?: string
  parsed_location?: string
  parsed_headcount?: number
  parsed_description?: string
  parsed_requirements?: string
  status: RequisitionStatus
  reviewed_by?: string
  reviewed_at?: string
  rejection_reason?: string
  job_id?: string
  received_at: string
  created_at: string
}

export interface ActivityLog {
  id: string
  application_id?: string
  job_id?: string
  actor_id?: string
  action: string
  payload?: Record<string, unknown>
  created_at: string
  // joins
  actor?: User
}

export const PIPELINE_STAGES: { key: PipelineStage; label: string; color: string }[] = [
  { key: 'applied', label: 'Applied', color: 'bg-blue-500/20 text-blue-400 border-blue-500/30' },
  { key: 'screening', label: 'Screening', color: 'bg-purple-500/20 text-purple-400 border-purple-500/30' },
  { key: 'interview', label: 'Interview', color: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30' },
  { key: 'assessment', label: 'Assessment', color: 'bg-orange-500/20 text-orange-400 border-orange-500/30' },
  { key: 'offer', label: 'Offer', color: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30' },
  { key: 'hired', label: 'Hired', color: 'bg-green-500/20 text-green-400 border-green-500/30' },
  { key: 'rejected', label: 'Rejected', color: 'bg-red-500/20 text-red-400 border-red-500/30' },
]

export const VERDICT_LABELS: Record<FeedbackVerdict, string> = {
  strong_yes: 'Strong Yes',
  yes: 'Yes',
  no: 'No',
  strong_no: 'Strong No',
}

export const VERDICT_COLORS: Record<FeedbackVerdict, string> = {
  strong_yes: 'text-green-400',
  yes: 'text-emerald-400',
  no: 'text-orange-400',
  strong_no: 'text-red-400',
}
