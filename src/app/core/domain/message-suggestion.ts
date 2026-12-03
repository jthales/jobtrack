import {
  AppData,
  Application,
  ApplicationContact,
  ID,
  InteractionType,
  ISODate,
  OutreachStatus,
  RecruiterContact,
  RelationshipStatus,
  TemplateCategory,
} from '../models';
import { diffInDays, toLocalISODate } from '../utils/date.utils';
import { lastActivityDate } from './application.ops';
import { INTERVIEW_STATUSES, isClosedStatus, OUTREACH_META, STATUS_META } from './catalog';

/** The template that fits where the process and the conversation stand, and why. */
export interface MessageSuggestion {
  category: TemplateCategory;
  /** Short explanation shown next to the suggested template. */
  reason: string;
}

export interface MessageTarget {
  applicationId: ID | null;
  contactId: ID | null;
}

/** Interactions that mean "I already wrote to them". */
const OUTGOING: ReadonlySet<InteractionType> = new Set([
  'message_sent',
  'follow_up_done',
  'resume_sent',
  'feedback_requested',
]);

/** Contact-level statuses that mean the person is already a connection. */
const CONNECTED: ReadonlySet<RelationshipStatus> = new Set([
  'connected',
  'contacted',
  'responsive',
  'no_response',
  'inactive',
]);

/** Outreach statuses that mean a message is waiting for an answer. */
const AWAITING_ANSWER: ReadonlySet<OutreachStatus> = new Set([
  'message_sent',
  'resume_sent',
  'feedback_requested',
]);

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? '';
}

function daysLabel(days: number): string {
  if (days <= 0) return 'hoje';
  if (days === 1) return 'há 1 dia';
  return `há ${days} dias`;
}

/**
 * Suggests which message to send next from the state already recorded: the
 * application stage, where the outreach to the contact stands for that
 * application and what was sent since. Returns `null` when no template fits
 * (an offer, a hire, a withdrawal) or there is nothing to go on.
 */
export function suggestMessage(
  data: AppData,
  target: MessageTarget,
  today: ISODate,
): MessageSuggestion | null {
  const app = target.applicationId
    ? (data.applications.find((a) => a.id === target.applicationId) ?? null)
    : null;
  const contact = target.contactId
    ? (data.contacts.find((c) => c.id === target.contactId) ?? null)
    : null;
  const link =
    app && contact
      ? (data.applicationContacts.find(
          (l) => l.applicationId === app.id && l.contactId === contact.id,
        ) ?? null)
      : null;

  if (app?.status === 'rejected') {
    const asked = data.interactions.some(
      (i) =>
        i.type === 'feedback_requested' &&
        i.applicationId === app.id &&
        (!contact || i.contactId === contact.id),
    );
    return {
      category: 'status_inquiry',
      reason: asked
        ? 'Você já pediu feedback: se ainda não houve resposta, reforce o pedido.'
        : 'O processo foi encerrado: peça um feedback sobre o motivo da recusa.',
    };
  }
  if (app && (app.status === 'offer' || isClosedStatus(app.status))) return null;

  if (contact) {
    const invite = suggestInvite(contact, link);
    if (invite) return invite;
  }

  if (app?.status === 'technical_assessment') {
    return {
      category: 'follow_up_interview',
      reason: 'Você está na avaliação técnica: pergunte sobre os próximos passos.',
    };
  }
  if (app && INTERVIEW_STATUSES.includes(app.status)) {
    return suggestAfterInterview(data, app, contact, today);
  }

  if (contact) return suggestForContact(data, app, contact, link);

  if (app && app.status !== 'saved') {
    const since = app.appliedAt ?? lastActivityDate(app);
    return {
      category: 'follow_up_application',
      reason: `Candidatura enviada ${daysLabel(diffInDays(since, today))}: pergunte se há novidades.`,
    };
  }
  return null;
}

/** Someone who is not a connection yet: the first step is always the invite. */
function suggestInvite(
  contact: RecruiterContact,
  link: ApplicationContact | null,
): MessageSuggestion | null {
  const outreach = link?.outreachStatus ?? null;
  const pastInvite = outreach !== null && outreach !== 'to_contact' && outreach !== 'invite_sent';
  if (pastInvite || CONNECTED.has(contact.relationshipStatus)) return null;

  const name = firstName(contact.fullName);
  if (outreach === 'invite_sent' || contact.relationshipStatus === 'invite_sent') {
    return {
      category: 'linkedin_connection',
      reason: `${name} ainda não aceitou o convite. Quando aceitar, marque "Aceitou o convite" para ver a próxima mensagem.`,
    };
  }
  return {
    category: 'linkedin_connection',
    reason: `Você ainda não falou com ${name}: comece pelo convite de conexão.`,
  };
}

/** Interview stages: thank them right after the conversation, then follow up. */
function suggestAfterInterview(
  data: AppData,
  app: Application,
  contact: RecruiterContact | null,
  today: ISODate,
): MessageSuggestion {
  const stage = STATUS_META[app.status].label;
  const since = toLocalISODate(app.statusChangedAt) ?? today;
  const days = Math.max(0, diffInDays(since, today));
  const wroteSince = data.interactions.some(
    (i) =>
      i.applicationId === app.id &&
      (!contact || i.contactId === contact.id) &&
      OUTGOING.has(i.type) &&
      i.date >= since,
  );

  if (!wroteSince && days <= 1) {
    return {
      category: 'thanks_interview',
      reason: `Etapa "${stage}" desde ${days === 0 ? 'hoje' : 'ontem'}: agradeça pela conversa.`,
    };
  }
  return {
    category: 'follow_up_interview',
    reason: wroteSince
      ? `Você já escreveu depois da etapa "${stage}": pergunte pelos próximos passos.`
      : `Etapa "${stage}" ${daysLabel(days)}: pergunte pelos próximos passos.`,
  };
}

/** Before the interviews: follows the outreach steps with a connected contact. */
function suggestForContact(
  data: AppData,
  app: Application | null,
  contact: RecruiterContact,
  link: ApplicationContact | null,
): MessageSuggestion {
  const name = firstName(contact.fullName);

  if (!link) {
    if (contact.relationshipStatus === 'connected') {
      return {
        category: 'thanks_connection',
        reason: `${name} aceitou o convite: agradeça e apresente-se.`,
      };
    }
    if (
      !app &&
      (contact.relationshipStatus === 'contacted' || contact.relationshipStatus === 'no_response')
    ) {
      return {
        category: 'follow_up_application',
        reason: `${name} ainda não respondeu: faça o follow-up.`,
      };
    }
    return {
      category: 'first_message',
      reason: app
        ? 'Vocês já estão conectados, mas ainda não falaram desta vaga: apresente-se.'
        : 'Vocês já estão conectados: apresente-se.',
    };
  }

  const outreach = link.outreachStatus;
  if (outreach === 'invite_accepted') {
    return {
      category: 'thanks_connection',
      reason: `${name} aceitou o convite: agradeça e apresente-se.`,
    };
  }
  if (outreach === 'replied') {
    const resumeSent = data.interactions.some(
      (i) => i.type === 'resume_sent' && i.contactId === contact.id && i.applicationId === app?.id,
    );
    return resumeSent
      ? {
          category: 'follow_up_application',
          reason: `${name} respondeu e já recebeu seu currículo: pergunte pelos próximos passos.`,
        }
      : { category: 'resume_submission', reason: `${name} respondeu: envie seu currículo.` };
  }
  if (AWAITING_ANSWER.has(outreach)) {
    return {
      category: 'follow_up_application',
      reason: `Contato com ${name}: "${OUTREACH_META[outreach].label}". Hora do follow-up.`,
    };
  }
  // `to_contact`, but already a connection (from another application, for example).
  return {
    category: 'first_message',
    reason: 'Vocês já estão conectados, mas ainda não falaram desta vaga: apresente-se.',
  };
}

/**
 * The application to talk about with a contact: an open one first, then the
 * most recently active. Used when a message is started from the contact.
 */
export function primaryApplicationFor(apps: readonly Application[]): ID | null {
  const rank = (app: Application): number =>
    app.archived ? 2 : isClosedStatus(app.status) ? 1 : 0;
  const sorted = [...apps].sort(
    (a, b) => rank(a) - rank(b) || lastActivityDate(b).localeCompare(lastActivityDate(a)),
  );
  return sorted[0]?.id ?? null;
}
