import {
  AppData,
  Application,
  ApplicationStatus,
  ID,
  ISODate,
  RejectionInput,
  RejectionReason,
  TimelineEvent,
} from '../models';
import { diffInDays, formatDate } from '../utils/date.utils';
import {
  CONTRACT_TYPE_OPTIONS,
  FEEDBACK_STATUS_META,
  INTERVIEW_STATUSES,
  labelOf,
  platformLabel,
  REJECTION_REASON_OPTIONS,
  SENIORITY_OPTIONS,
  stageLabel,
  STATUS_ORDER,
  WORK_MODEL_OPTIONS,
} from './catalog';
import { OpContext, replaceById } from './op-context';

/** Stages that mean the process reached interviews (or beyond). */
const ADVANCED_STATUSES: readonly ApplicationStatus[] = [...INTERVIEW_STATUSES, 'offer', 'hired'];

/** Records (or updates) why a process did not move forward. */
export function setRejection(
  data: AppData,
  applicationId: ID,
  input: RejectionInput,
  ctx: OpContext,
): AppData {
  const reasons = REJECTION_REASON_OPTIONS.map((o) => o.value).filter((r) =>
    input.reasons.includes(r),
  );
  return {
    ...data,
    applications: replaceById(data.applications, applicationId, (app) => ({
      ...app,
      rejection: {
        reasons,
        feedbackStatus: input.feedbackStatus,
        feedback: input.feedback.trim(),
        lessons: input.lessons.trim(),
        feedbackAt: input.feedbackStatus === 'received' ? input.feedbackAt : null,
        updatedAt: ctx.now,
      },
      updatedAt: ctx.now,
    })),
  };
}

function eventsOf(events: readonly TimelineEvent[], applicationId: ID): TimelineEvent[] {
  return events
    .filter((event) => event.applicationId === applicationId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Stage the process was in when it was closed (rejected/withdrawn), from the status history. */
export function stageBeforeClosing(
  events: readonly TimelineEvent[],
  app: Application,
): ApplicationStatus | null {
  const closing = eventsOf(events, app.id).filter(
    (event) =>
      event.kind === 'status_change' && event.toStatus === app.status && !!event.fromStatus,
  );
  return closing.at(-1)?.fromStatus ?? null;
}

/** Stages visited, in order (e.g. applied → screening → hr_interview → rejected). */
export function statusPath(
  events: readonly TimelineEvent[],
  app: Application,
): ApplicationStatus[] {
  const path: ApplicationStatus[] = [];
  for (const event of eventsOf(events, app.id)) {
    if (event.kind !== 'created' && event.kind !== 'status_change') continue;
    if (event.kind === 'status_change' && event.fromStatus && path.length === 0) {
      path.push(event.fromStatus);
    }
    if (event.toStatus && path.at(-1) !== event.toStatus) path.push(event.toStatus);
  }
  if (path.at(-1) !== app.status) path.push(app.status);
  return path;
}

export interface RejectionEntry {
  app: Application;
  companyName: string;
  /** Stage where the process stopped (null when unknown). */
  stoppedAt: ApplicationStatus | null;
  rejectedOn: ISODate | null;
  path: ApplicationStatus[];
  interviewNotes: { date: ISODate; title: string; notes: string }[];
}

export interface CountRow {
  key: string;
  label: string;
  count: number;
}

export interface RejectionAnalysis {
  /** Applications actually sent (everything except "saved"). */
  sent: number;
  rejected: number;
  /** Share of sent applications that ended in a rejection (0–100). */
  rate: number;
  withReason: number;
  feedbackReceived: number;
  feedbackPending: number;
  byStage: CountRow[];
  byReason: CountRow[];
  entries: RejectionEntry[];
}

export function analyzeRejections(data: AppData): RejectionAnalysis {
  const companies = new Map(data.companies.map((c) => [c.id, c.name]));
  const sent = data.applications.filter((app) => app.status !== 'saved').length;

  const entries: RejectionEntry[] = data.applications
    .filter((app) => app.status === 'rejected')
    .map((app) => {
      const events = eventsOf(data.timelineEvents, app.id);
      const rejectedEvent = events
        .filter((e) => e.kind === 'status_change' && e.toStatus === 'rejected')
        .at(-1);
      return {
        app,
        companyName: companies.get(app.companyId) ?? '',
        stoppedAt: stageBeforeClosing(events, app),
        rejectedOn: rejectedEvent?.date ?? app.statusChangedAt.slice(0, 10),
        path: statusPath(events, app),
        interviewNotes: events
          .filter((e) => e.kind === 'interview')
          .map((e) => ({ date: e.date, title: e.title, notes: e.notes })),
      };
    })
    .sort((a, b) => (b.rejectedOn ?? '').localeCompare(a.rejectedOn ?? ''));

  const stageCounts = new Map<ApplicationStatus | 'unknown', number>();
  for (const entry of entries) {
    const key = entry.stoppedAt ?? 'unknown';
    stageCounts.set(key, (stageCounts.get(key) ?? 0) + 1);
  }
  const byStage: CountRow[] = [...stageCounts.entries()]
    .sort(([a], [b]) =>
      a === 'unknown' ? 1 : b === 'unknown' ? -1 : STATUS_ORDER[a] - STATUS_ORDER[b],
    )
    .map(([key, count]) => ({
      key,
      label: key === 'unknown' ? 'Etapa não registrada' : stageLabel(key),
      count,
    }));

  const reasonCounts = new Map<RejectionReason, number>();
  for (const entry of entries) {
    for (const reason of entry.app.rejection?.reasons ?? []) {
      reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
    }
  }
  const byReason: CountRow[] = REJECTION_REASON_OPTIONS.filter((o) => reasonCounts.has(o.value))
    .map((o) => ({ key: o.value, label: o.label, count: reasonCounts.get(o.value) ?? 0 }))
    .sort((a, b) => b.count - a.count);

  return {
    sent,
    rejected: entries.length,
    rate: sent ? Math.round((entries.length / sent) * 100) : 0,
    withReason: entries.filter((e) => (e.app.rejection?.reasons.length ?? 0) > 0).length,
    feedbackReceived: entries.filter((e) => e.app.rejection?.feedbackStatus === 'received').length,
    feedbackPending: entries.filter(
      (e) => !e.app.rejection || e.app.rejection.feedbackStatus === 'pending',
    ).length,
    byStage,
    byReason,
    entries,
  };
}

export interface RejectionReportOptions {
  /** Replaces company names by "Empresa A", "Empresa B"... */
  hideCompanies: boolean;
  /** Adds the processes that reached interviews, so the AI can compare. */
  includeAdvanced: boolean;
}

const MAX_NOTE = 1200;

function clip(text: string, max = MAX_NOTE): string {
  const clean = text.trim();
  return clean.length > max ? `${clean.slice(0, max).trimEnd()}…` : clean;
}

function quote(text: string): string {
  return clip(text)
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join('\n');
}

function jobProfile(app: Application): string {
  return [
    labelOf(SENIORITY_OPTIONS, app.seniority),
    app.techStack.length ? `stack: ${app.techStack.join(', ')}` : '',
    labelOf(WORK_MODEL_OPTIONS, app.workModel),
    app.country,
    labelOf(CONTRACT_TYPE_OPTIONS, app.contractType),
    `via ${platformLabel(app.platform, app.platformOther)}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

function letterName(index: number): string {
  let name = '';
  let n = index;
  do {
    name = String.fromCharCode(65 + (n % 26)) + name;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return `Empresa ${name}`;
}

/**
 * Builds a Markdown report of the rejections, ready to paste into an AI
 * assistant. Recruiter names and contact details are never included.
 */
export function buildRejectionReport(
  data: AppData,
  options: RejectionReportOptions,
  today: ISODate,
): string {
  const analysis = analyzeRejections(data);
  const aliases = new Map<ID, string>();
  const company = (app: Application, realName: string): string => {
    if (!options.hideCompanies) return realName || 'Empresa sem nome';
    if (!aliases.has(app.companyId)) aliases.set(app.companyId, letterName(aliases.size));
    return aliases.get(app.companyId) ?? '';
  };

  const sentApps = data.applications.filter((a) => a.status !== 'saved');
  const firstDate = sentApps
    .map((a) => a.appliedAt)
    .filter((d): d is string => !!d)
    .sort()[0];

  const lines: string[] = [
    '# Análise das minhas recusas em processos seletivos',
    '',
    'Estou procurando emprego e registro minhas candidaturas no JobTrack. Abaixo estão as vagas em que fui recusado(a), em que etapa o processo parou, os motivos que identifiquei e os feedbacks que consegui coletar. Quero usar isso para melhorar.',
    '',
    '## Resumo',
    `- Período: ${firstDate ? `${formatDate(firstDate)} a ${formatDate(today)}` : `até ${formatDate(today)}`}`,
    `- Candidaturas enviadas: ${analysis.sent}`,
    `- Recusas: ${analysis.rejected} (${analysis.rate}% das candidaturas enviadas)`,
    `- Feedback da empresa recebido em ${analysis.feedbackReceived} de ${analysis.rejected} recusas`,
  ];
  if (analysis.byStage.length) {
    lines.push(
      `- Onde os processos pararam: ${analysis.byStage.map((s) => `${s.label} (${s.count})`).join(', ')}`,
    );
  }
  if (analysis.byReason.length) {
    lines.push(
      `- Motivos registrados: ${analysis.byReason.map((r) => `${r.label} (${r.count})`).join(', ')}`,
    );
  }

  lines.push('', '## Recusas');
  if (!analysis.entries.length) lines.push('', 'Nenhuma recusa registrada até agora.');
  analysis.entries.forEach((entry, index) => {
    const { app } = entry;
    const rejection = app.rejection;
    lines.push('', `### ${index + 1}. ${app.jobTitle} — ${company(app, entry.companyName)}`);
    lines.push(`- Perfil da vaga: ${jobProfile(app)}`);
    if (app.resumeVersion) lines.push(`- Currículo usado: ${app.resumeVersion}`);
    const days =
      app.appliedAt && entry.rejectedOn ? diffInDays(app.appliedAt, entry.rejectedOn) : null;
    lines.push(
      `- Candidatura: ${app.appliedAt ? formatDate(app.appliedAt) : 'sem data'} · recusa: ${
        entry.rejectedOn ? formatDate(entry.rejectedOn) : 'sem data'
      }${days !== null ? ` (${days} dias depois)` : ''}`,
    );
    lines.push(
      `- Etapa em que parou: ${entry.stoppedAt ? stageLabel(entry.stoppedAt) : 'não registrada'}`,
    );
    lines.push(`- Caminho: ${entry.path.map((status) => stageLabel(status)).join(' → ')}`);
    lines.push(
      `- Motivos: ${
        rejection?.reasons.length
          ? rejection.reasons.map((r) => labelOf(REJECTION_REASON_OPTIONS, r)).join(', ')
          : 'não registrados'
      }`,
    );
    const status = rejection
      ? FEEDBACK_STATUS_META[rejection.feedbackStatus].label
      : 'Sem registro';
    if (rejection?.feedback) {
      lines.push(`- Feedback da empresa (${status.toLowerCase()}):`, quote(rejection.feedback));
    } else {
      lines.push(`- Feedback da empresa: ${status.toLowerCase()}`);
    }
    if (rejection?.lessons) lines.push('- Minha análise:', quote(rejection.lessons));
    for (const note of entry.interviewNotes) {
      lines.push(
        `- Anotação de entrevista (${formatDate(note.date)}) — ${note.title}${note.notes ? ':' : ''}`,
      );
      if (note.notes) lines.push(quote(note.notes));
    }
  });

  if (options.includeAdvanced) {
    const reachedInterview = new Set<ID>(
      data.timelineEvents
        .filter(
          (e) =>
            e.kind === 'status_change' && !!e.toStatus && ADVANCED_STATUSES.includes(e.toStatus),
        )
        .map((e) => e.applicationId),
    );
    const advanced = data.applications.filter(
      (app) =>
        app.status !== 'rejected' &&
        app.status !== 'withdrawn' &&
        (reachedInterview.has(app.id) || ADVANCED_STATUSES.includes(app.status)),
    );
    lines.push('', '## Para comparação: processos que avançaram até entrevistas');
    if (!advanced.length) lines.push('', 'Nenhum até agora.');
    for (const app of advanced) {
      lines.push(
        `- ${app.jobTitle} — ${company(app, companyNameOf(data, app))}: etapa atual ${stageLabel(app.status)}; ${jobProfile(app)}${
          app.resumeVersion ? `; currículo: ${app.resumeVersion}` : ''
        }`,
      );
    }
  }

  lines.push(
    '',
    '## O que eu preciso de você',
    'Atue como um(a) mentor(a) de carreira com experiência em recrutamento.',
    '1. Identifique padrões nas recusas: etapa em que os processos param, motivos, tipo de vaga, stack, senioridade e currículo usado.',
    '2. Aponte as 3 causas mais prováveis e quais evidências acima apoiam cada uma.',
    '3. Monte um plano prático para as próximas 4 semanas (currículo, LinkedIn, preparação para entrevistas, estudo técnico, comunicação e escolha de vagas).',
    '4. Sugira perguntas para eu fazer aos recrutadores e conseguir feedbacks mais úteis.',
    '5. Diga quais informações eu deveria registrar nas próximas candidaturas para a análise ficar mais precisa.',
  );
  return lines.join('\n');
}

function companyNameOf(data: AppData, app: Application): string {
  return data.companies.find((c) => c.id === app.companyId)?.name ?? '';
}
