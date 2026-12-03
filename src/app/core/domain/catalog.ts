import {
  ApplicationStatus,
  ContactType,
  ContractType,
  FeedbackStatus,
  FollowUpState,
  InteractionType,
  OutreachStatus,
  Platform,
  Priority,
  RejectionReason,
  RelationshipStatus,
  SeniorityLevel,
  TemplateCategory,
  TemplateLanguage,
  TimelineEventKind,
  WorkModel,
} from '../models';

export interface Option<T extends string> {
  value: T;
  label: string;
}

export type StatusGroup = 'saved' | 'active' | 'interview' | 'offer' | 'closed';

export interface StatusMeta extends Option<ApplicationStatus> {
  shortLabel: string;
  /** CSS custom property suffix: `--status-<value>`. */
  color: string;
  group: StatusGroup;
  icon: string;
}

export const STATUS_META: Record<ApplicationStatus, StatusMeta> = {
  saved: {
    value: 'saved',
    label: 'Vaga salva',
    shortLabel: 'Salva',
    color: '#64748b',
    group: 'saved',
    icon: 'bookmark',
  },
  applied: {
    value: 'applied',
    label: 'Candidatura enviada',
    shortLabel: 'Enviada',
    color: '#3b82f6',
    group: 'active',
    icon: 'send',
  },
  recruiter_contact: {
    value: 'recruiter_contact',
    label: 'Contato com recrutador',
    shortLabel: 'Contato',
    color: '#0ea5e9',
    group: 'active',
    icon: 'message-circle',
  },
  screening: {
    value: 'screening',
    label: 'Seleção',
    shortLabel: 'Seleção',
    color: '#14b8a6',
    group: 'active',
    icon: 'funnel',
  },
  hr_interview: {
    value: 'hr_interview',
    label: 'Entrevista com RH',
    shortLabel: 'Entrevista RH',
    color: '#a855f7',
    group: 'interview',
    icon: 'users',
  },
  technical_assessment: {
    value: 'technical_assessment',
    label: 'Avaliação técnica',
    shortLabel: 'Teste técnico',
    color: '#8b5cf6',
    group: 'active',
    icon: 'code',
  },
  technical_interview: {
    value: 'technical_interview',
    label: 'Entrevista técnica',
    shortLabel: 'Entrevista técnica',
    color: '#6366f1',
    group: 'interview',
    icon: 'terminal',
  },
  final_interview: {
    value: 'final_interview',
    label: 'Entrevista com gestor',
    shortLabel: 'Entrevista gestor',
    color: '#d946ef',
    group: 'interview',
    icon: 'flag',
  },
  offer: {
    value: 'offer',
    label: 'Proposta recebida',
    shortLabel: 'Proposta',
    color: '#f59e0b',
    group: 'offer',
    icon: 'gift',
  },
  hired: {
    value: 'hired',
    label: 'Contratado',
    shortLabel: 'Contratado',
    color: '#22c55e',
    group: 'closed',
    icon: 'party-popper',
  },
  rejected: {
    value: 'rejected',
    label: 'Reprovado',
    shortLabel: 'Reprovado',
    color: '#ef4444',
    group: 'closed',
    icon: 'circle-x',
  },
  withdrawn: {
    value: 'withdrawn',
    label: 'Desistência',
    shortLabel: 'Desistência',
    color: '#78716c',
    group: 'closed',
    icon: 'log-out',
  },
};

export const STATUS_LIST: StatusMeta[] = Object.values(STATUS_META);

export const STATUS_ORDER: Record<ApplicationStatus, number> = Object.fromEntries(
  STATUS_LIST.map((meta, index) => [meta.value, index]),
) as Record<ApplicationStatus, number>;

/** Statuses after which the company has clearly answered the candidate. */
export const RESPONSE_STATUSES: readonly ApplicationStatus[] = [
  'recruiter_contact',
  'screening',
  'technical_assessment',
  'hr_interview',
  'technical_interview',
  'final_interview',
  'offer',
  'hired',
];

export const INTERVIEW_STATUSES: readonly ApplicationStatus[] = [
  'hr_interview',
  'technical_interview',
  'final_interview',
];

export const CLOSED_STATUSES: readonly ApplicationStatus[] = ['hired', 'rejected', 'withdrawn'];

export const IN_PROGRESS_STATUSES: readonly ApplicationStatus[] = [
  'applied',
  'recruiter_contact',
  'screening',
  'technical_assessment',
  'hr_interview',
  'technical_interview',
  'final_interview',
  'offer',
];

export function isClosedStatus(status: ApplicationStatus): boolean {
  return CLOSED_STATUSES.includes(status);
}

export interface CycleStep {
  status: ApplicationStatus;
  label: string;
}

/** Standard hiring cycle: aplicação → seleção → entrevista RH → entrevista técnica → gestor. */
export const PROCESS_CYCLE: readonly CycleStep[] = [
  { status: 'applied', label: 'Aplicação' },
  { status: 'screening', label: 'Seleção' },
  { status: 'hr_interview', label: 'Entrevista RH' },
  { status: 'technical_interview', label: 'Entrevista técnica' },
  { status: 'final_interview', label: 'Entrevista com gestor' },
];

/**
 * Step of the standard cycle each status belongs to. Detours map to the closest
 * step (technical assessment → technical interview); `offer`/`hired` complete the
 * cycle; `saved` and closed statuses are outside of it.
 */
const CYCLE_INDEX: Record<ApplicationStatus, number | null> = {
  saved: null,
  applied: 0,
  recruiter_contact: 0,
  screening: 1,
  hr_interview: 2,
  technical_assessment: 3,
  technical_interview: 3,
  final_interview: 4,
  offer: PROCESS_CYCLE.length,
  hired: PROCESS_CYCLE.length,
  rejected: null,
  withdrawn: null,
};

/** Short name of a stage: the cycle name when it is a cycle step ("Aplicação"), else the status label. */
export function stageLabel(status: ApplicationStatus): string {
  return PROCESS_CYCLE.find((step) => step.status === status)?.label ?? STATUS_META[status].label;
}

export const REJECTION_REASON_OPTIONS: Option<RejectionReason>[] = [
  { value: 'experience', label: 'Experiência / senioridade' },
  { value: 'technical', label: 'Desempenho técnico (teste ou entrevista)' },
  { value: 'tech_stack', label: 'Stack ou tecnologias diferentes' },
  { value: 'language', label: 'Idioma' },
  { value: 'communication', label: 'Comunicação / comportamental' },
  { value: 'culture_fit', label: 'Fit cultural' },
  { value: 'salary', label: 'Pretensão salarial' },
  { value: 'location', label: 'Localização, fuso ou visto' },
  { value: 'profile_mismatch', label: 'Perfil pouco aderente à vaga' },
  { value: 'position_filled', label: 'Vaga preenchida por outra pessoa' },
  { value: 'position_closed', label: 'Vaga cancelada ou congelada' },
  { value: 'other', label: 'Outro motivo' },
];

export interface FeedbackStatusMeta extends Option<FeedbackStatus> {
  color: string;
}

export const FEEDBACK_STATUS_META: Record<FeedbackStatus, FeedbackStatusMeta> = {
  pending: { value: 'pending', label: 'Aguardando feedback', color: '#f59e0b' },
  received: { value: 'received', label: 'Feedback recebido', color: '#22c55e' },
  not_provided: { value: 'not_provided', label: 'Empresa não deu feedback', color: '#78716c' },
};
export const FEEDBACK_STATUS_OPTIONS: FeedbackStatusMeta[] = Object.values(FEEDBACK_STATUS_META);

export function cycleIndex(status: ApplicationStatus): number | null {
  return CYCLE_INDEX[status];
}

/** Next stage following the standard cycle (then offer → hired). */
export function nextCycleStatus(status: ApplicationStatus): ApplicationStatus | null {
  if (status === 'saved') return 'applied';
  if (status === 'offer') return 'hired';
  if (status === 'technical_assessment') return 'technical_interview';
  const index = CYCLE_INDEX[status];
  if (index === null || index >= PROCESS_CYCLE.length) return null;
  return PROCESS_CYCLE[index + 1]?.status ?? 'offer';
}

export interface OutreachMeta extends Option<OutreachStatus> {
  color: string;
  description: string;
  /** Interaction written to the history when this status is chosen. */
  interaction: InteractionType | null;
}

export const OUTREACH_META: Record<OutreachStatus, OutreachMeta> = {
  to_contact: {
    value: 'to_contact',
    label: 'A contatar',
    color: '#64748b',
    description: 'Encontrei a pessoa, mas ainda não fiz contato.',
    interaction: null,
  },
  invite_sent: {
    value: 'invite_sent',
    label: 'Contato solicitado',
    color: '#0ea5e9',
    description: 'Convite de conexão enviado, aguardando aceite.',
    interaction: 'connection_sent',
  },
  invite_accepted: {
    value: 'invite_accepted',
    label: 'Aceitou o convite',
    color: '#6366f1',
    description: 'Conexão aceita — já dá para conversar.',
    interaction: 'connection_accepted',
  },
  message_sent: {
    value: 'message_sent',
    label: 'Mensagem enviada',
    color: '#f59e0b',
    description: 'Mensagem enviada sobre a vaga.',
    interaction: 'message_sent',
  },
  resume_sent: {
    value: 'resume_sent',
    label: 'Currículo enviado',
    color: '#8b5cf6',
    description: 'Currículo enviado diretamente para a pessoa.',
    interaction: 'resume_sent',
  },
  feedback_requested: {
    value: 'feedback_requested',
    label: 'Feedback solicitado',
    color: '#f97316',
    description: 'Perguntei em que etapa está o processo ou o motivo do retorno.',
    interaction: 'feedback_requested',
  },
  replied: {
    value: 'replied',
    label: 'Respondeu',
    color: '#22c55e',
    description: 'A pessoa respondeu.',
    interaction: 'response_received',
  },
};
export const OUTREACH_OPTIONS: OutreachMeta[] = Object.values(OUTREACH_META);

export const PLATFORM_OPTIONS: Option<Platform>[] = [
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'indeed', label: 'Indeed' },
  { value: 'glassdoor', label: 'Glassdoor' },
  { value: 'wellfound', label: 'Wellfound' },
  { value: 'company_site', label: 'Site da empresa' },
  { value: 'referral', label: 'Indicação' },
  { value: 'other', label: 'Outra' },
];

export const WORK_MODEL_OPTIONS: Option<WorkModel>[] = [
  { value: 'remote', label: 'Remoto' },
  { value: 'hybrid', label: 'Híbrido' },
  { value: 'onsite', label: 'Presencial' },
];

export const CONTRACT_TYPE_OPTIONS: Option<ContractType>[] = [
  { value: 'clt', label: 'CLT' },
  { value: 'pj', label: 'PJ' },
  { value: 'contractor', label: 'Contractor' },
  { value: 'b2b', label: 'B2B' },
  { value: 'freelance', label: 'Freelance' },
  { value: 'w2', label: 'W2' },
  { value: 'other', label: 'Outro' },
];

export const SENIORITY_OPTIONS: Option<SeniorityLevel>[] = [
  { value: 'junior', label: 'Junior' },
  { value: 'mid', label: 'Mid-level' },
  { value: 'senior', label: 'Senior' },
  { value: 'lead', label: 'Lead' },
  { value: 'staff', label: 'Staff' },
];

export interface PriorityMeta extends Option<Priority> {
  color: string;
  weight: number;
}

export const PRIORITY_META: Record<Priority, PriorityMeta> = {
  low: { value: 'low', label: 'Baixa', color: '#94a3b8', weight: 1 },
  medium: { value: 'medium', label: 'Média', color: '#f59e0b', weight: 2 },
  high: { value: 'high', label: 'Alta', color: '#ef4444', weight: 3 },
};
export const PRIORITY_OPTIONS: PriorityMeta[] = Object.values(PRIORITY_META);

export const CONTACT_TYPE_OPTIONS: Option<ContactType>[] = [
  { value: 'recruiter', label: 'Recruiter' },
  { value: 'talent_acquisition', label: 'Talent Acquisition' },
  { value: 'hr_manager', label: 'HR Manager' },
  { value: 'engineering_manager', label: 'Engineering Manager' },
  { value: 'tech_lead', label: 'Tech Lead' },
  { value: 'employee_referral', label: 'Employee Referral' },
  { value: 'other', label: 'Outro' },
];

export interface RelationshipMeta extends Option<RelationshipStatus> {
  color: string;
}

export const RELATIONSHIP_META: Record<RelationshipStatus, RelationshipMeta> = {
  new: { value: 'new', label: 'Novo', color: '#64748b' },
  invite_sent: { value: 'invite_sent', label: 'Convite enviado', color: '#0ea5e9' },
  connected: { value: 'connected', label: 'Conectado', color: '#6366f1' },
  contacted: { value: 'contacted', label: 'Aguardando resposta', color: '#f59e0b' },
  responsive: { value: 'responsive', label: 'Respondeu', color: '#22c55e' },
  no_response: { value: 'no_response', label: 'Sem resposta', color: '#ef4444' },
  inactive: { value: 'inactive', label: 'Inativo', color: '#78716c' },
};
export const RELATIONSHIP_OPTIONS: RelationshipMeta[] = Object.values(RELATIONSHIP_META);

export interface InteractionMeta extends Option<InteractionType> {
  icon: string;
  /** Outbound = done by the candidate. Inbound = the contact answered. */
  direction: 'outbound' | 'inbound' | 'neutral';
  /** Relationship status the contact moves to after this interaction. */
  relationship: RelationshipStatus;
  /** Outreach status of the contact in the application (`null` keeps the current one). */
  outreach: OutreachStatus | null;
}

export const INTERACTION_META: Record<InteractionType, InteractionMeta> = {
  connection_sent: {
    value: 'connection_sent',
    label: 'Convite de conexão enviado',
    icon: 'user-plus',
    direction: 'outbound',
    relationship: 'invite_sent',
    outreach: 'invite_sent',
  },
  connection_accepted: {
    value: 'connection_accepted',
    label: 'Convite aceito',
    icon: 'user-check',
    direction: 'inbound',
    relationship: 'connected',
    outreach: 'invite_accepted',
  },
  message_sent: {
    value: 'message_sent',
    label: 'Mensagem enviada',
    icon: 'send',
    direction: 'outbound',
    relationship: 'contacted',
    outreach: 'message_sent',
  },
  resume_sent: {
    value: 'resume_sent',
    label: 'Currículo enviado',
    icon: 'file-text',
    direction: 'outbound',
    relationship: 'contacted',
    outreach: 'resume_sent',
  },
  feedback_requested: {
    value: 'feedback_requested',
    label: 'Feedback solicitado',
    icon: 'message-circle-question-mark',
    direction: 'outbound',
    relationship: 'contacted',
    outreach: 'feedback_requested',
  },
  response_received: {
    value: 'response_received',
    label: 'Resposta recebida',
    icon: 'message-square-reply',
    direction: 'inbound',
    relationship: 'responsive',
    outreach: 'replied',
  },
  follow_up_done: {
    value: 'follow_up_done',
    label: 'Follow-up realizado',
    icon: 'repeat',
    direction: 'outbound',
    relationship: 'contacted',
    outreach: 'feedback_requested',
  },
  interview_scheduled: {
    value: 'interview_scheduled',
    label: 'Entrevista agendada',
    icon: 'calendar-check',
    direction: 'inbound',
    relationship: 'responsive',
    outreach: 'replied',
  },
  no_response: {
    value: 'no_response',
    label: 'Sem resposta',
    icon: 'clock-exclamation-point',
    direction: 'neutral',
    relationship: 'no_response',
    outreach: null,
  },
};
export const INTERACTION_OPTIONS: InteractionMeta[] = Object.values(INTERACTION_META);

export const TIMELINE_KIND_META: Record<TimelineEventKind, { label: string; icon: string }> = {
  created: { label: 'Candidatura cadastrada', icon: 'plus' },
  status_change: { label: 'Status alterado', icon: 'arrow-right-left' },
  follow_up_scheduled: { label: 'Follow-up agendado', icon: 'calendar-plus' },
  follow_up_completed: { label: 'Follow-up realizado', icon: 'calendar-check' },
  contact_linked: { label: 'Contato vinculado', icon: 'link' },
  contact_unlinked: { label: 'Contato desvinculado', icon: 'link-off' },
  archived: { label: 'Arquivada', icon: 'archive' },
  unarchived: { label: 'Restaurada do arquivo', icon: 'archive-arrow-up' },
  interview: { label: 'Anotação de entrevista', icon: 'notebook-pen' },
  manual: { label: 'Evento', icon: 'sticky-note' },
};

export interface TemplateCategoryMeta extends Option<TemplateCategory> {
  icon: string;
}

export const TEMPLATE_CATEGORY_META: Record<TemplateCategory, TemplateCategoryMeta> = {
  linkedin_connection: {
    value: 'linkedin_connection',
    label: 'Convite de conexão no LinkedIn',
    icon: 'user-plus',
  },
  first_message: {
    value: 'first_message',
    label: 'Primeira mensagem para recrutador',
    icon: 'message-circle',
  },
  resume_submission: { value: 'resume_submission', label: 'Envio de currículo', icon: 'file-text' },
  follow_up_application: {
    value: 'follow_up_application',
    label: 'Follow-up após candidatura',
    icon: 'repeat',
  },
  follow_up_interview: {
    value: 'follow_up_interview',
    label: 'Follow-up após entrevista',
    icon: 'calendar-check',
  },
  thanks_connection: {
    value: 'thanks_connection',
    label: 'Agradecimento por conexão',
    icon: 'heart-handshake',
  },
  thanks_interview: {
    value: 'thanks_interview',
    label: 'Agradecimento após entrevista',
    icon: 'heart',
  },
  status_inquiry: {
    value: 'status_inquiry',
    label: 'Pedido de feedback sobre o processo',
    icon: 'circle-question-mark',
  },
  custom: { value: 'custom', label: 'Personalizado', icon: 'pencil' },
};
export const TEMPLATE_CATEGORY_OPTIONS: TemplateCategoryMeta[] =
  Object.values(TEMPLATE_CATEGORY_META);

export const TEMPLATE_LANGUAGE_OPTIONS: Option<TemplateLanguage>[] = [
  { value: 'pt', label: 'Português' },
  { value: 'en', label: 'English' },
];

export interface FollowUpStateMeta {
  label: string;
  color: string;
  icon: string;
}

export const FOLLOW_UP_STATE_META: Record<FollowUpState, FollowUpStateMeta> = {
  overdue: { label: 'Atrasado', color: '#ef4444', icon: 'alarm-clock' },
  due_today: { label: 'Vence hoje', color: '#f59e0b', icon: 'bell-ring' },
  pending: { label: 'Pendente', color: '#3b82f6', icon: 'clock' },
  done: { label: 'Concluído', color: '#22c55e', icon: 'circle-check' },
};

export function labelOf<T extends string>(
  options: readonly Option<T>[],
  value: T | null | undefined,
): string {
  return options.find((option) => option.value === value)?.label ?? '—';
}

export function platformLabel(platform: Platform, other?: string): string {
  if (platform === 'other' && other?.trim()) return other.trim();
  return labelOf(PLATFORM_OPTIONS, platform);
}
