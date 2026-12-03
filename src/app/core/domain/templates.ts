import {
  MessageTemplate,
  OPTIONAL_VARIABLES,
  TemplateCategory,
  TemplateLanguage,
  TemplateVariable,
  TEMPLATE_VARIABLES,
  TemplateVariables,
} from '../models';
import { parseISODate } from '../utils/date.utils';
import { OpContext } from './op-context';

const VARIABLE_RE = /\{\{\s*([a-zA-Z]+)\s*\}\}/g;
const OPTIONAL = new Set<string>(OPTIONAL_VARIABLES);

/**
 * Replaces `{{variable}}` placeholders. Unknown or empty variables are kept
 * visible, except optional ones (profile data, skills in common): a paragraph
 * that uses an empty optional variable is left out of the message.
 */
export function renderTemplate(body: string, variables: TemplateVariables): string {
  const valueOf = (name: string) =>
    isTemplateVariable(name) ? (variables[name]?.trim() ?? '') : '';
  const omitted = (paragraph: string) =>
    extractVariables(paragraph).some((name) => OPTIONAL.has(name) && !valueOf(name));

  const paragraphs = body.split(/\n[ \t]*\n/);
  const source = paragraphs.some(omitted)
    ? paragraphs.filter((paragraph) => !omitted(paragraph)).join('\n\n')
    : body;
  return source.replace(VARIABLE_RE, (match, name: string) => valueOf(name) || match);
}

export function isTemplateVariable(name: string): name is TemplateVariable {
  return (TEMPLATE_VARIABLES as readonly string[]).includes(name);
}

/** Variables used in the body, in order of appearance (no duplicates). */
export function extractVariables(body: string): string[] {
  const found: string[] = [];
  for (const match of body.matchAll(VARIABLE_RE)) {
    if (!found.includes(match[1])) found.push(match[1]);
  }
  return found;
}

/** Placeholders still present after rendering (missing data or typos). */
export function unresolvedVariables(rendered: string): string[] {
  return extractVariables(rendered);
}

/** "01/12/2026" in Portuguese, "Dec 1, 2026" in English. */
export function formatApplicationDate(date: string | null, language: TemplateLanguage): string {
  const parsed = parseISODate(date);
  if (!parsed) return '';
  return new Intl.DateTimeFormat(language === 'pt' ? 'pt-BR' : 'en-US', {
    day: 'numeric',
    month: language === 'pt' ? '2-digit' : 'short',
    year: 'numeric',
  }).format(parsed);
}

export const VARIABLE_LABELS: Record<TemplateVariable, string> = {
  recruiterName: 'Nome do recrutador',
  companyName: 'Empresa',
  jobTitle: 'Cargo',
  applicationDate: 'Data da candidatura',
  candidateName: 'Seu nome',
  relevantSkills: 'Tecnologias da vaga que você domina',
  candidatePitch: 'Sua apresentação curta',
  candidateSummary: 'Resumo da sua trajetória',
  candidateHighlights: 'Seus resultados de destaque',
  portfolioUrl: 'Link do portfólio',
};

interface DefaultTemplate {
  category: TemplateCategory;
  language: TemplateLanguage;
  name: string;
  body: string;
}

/** Paragraphs separated by a blank line (optional ones can be left out when rendering). */
const paragraphs = (...parts: string[]) => parts.join('\n\n');

export const DEFAULT_TEMPLATES: DefaultTemplate[] = [
  {
    category: 'linkedin_connection',
    language: 'pt',
    name: 'Convite de conexão',
    body: paragraphs(
      'Olá, {{recruiterName}}! Me candidatei à vaga de {{jobTitle}} na {{companyName}}.',
      '{{candidatePitch}}',
      'Será um prazer me conectar!',
    ),
  },
  {
    category: 'linkedin_connection',
    language: 'en',
    name: 'Connection request',
    body: paragraphs(
      "Hi {{recruiterName}}! I've just applied for the {{jobTitle}} role at {{companyName}}.",
      '{{candidatePitch}}',
      "I'd love to connect!",
    ),
  },
  {
    category: 'first_message',
    language: 'pt',
    name: 'Primeira mensagem',
    body: paragraphs(
      'Olá, {{recruiterName}}, tudo bem?',
      'Sou {{candidateName}} e me candidatei à vaga de {{jobTitle}} na {{companyName}}. Queria me apresentar rapidamente e dar um pouco mais de contexto sobre o meu perfil.',
      '{{candidateSummary}}',
      'Vi que a vaga pede {{relevantSkills}}, tecnologias com as quais tenho experiência prática.',
      'Se fizer sentido, fico à disposição para uma conversa rápida sobre como posso contribuir com o time.',
      'Portfólio: {{portfolioUrl}}',
      'Agradeço a atenção!',
    ),
  },
  {
    category: 'first_message',
    language: 'en',
    name: 'First message',
    body: paragraphs(
      "Hi {{recruiterName}}, I hope you're doing well!",
      "I'm {{candidateName}} and I've applied for the {{jobTitle}} position at {{companyName}}. I wanted to briefly introduce myself and share a bit more context about my background.",
      '{{candidateSummary}}',
      'I noticed the role calls for {{relevantSkills}}, which I have hands-on experience with.',
      "If it makes sense, I'd be happy to have a quick chat about how I could contribute to the team.",
      'Portfolio: {{portfolioUrl}}',
      'Thanks for your time!',
    ),
  },
  {
    category: 'resume_submission',
    language: 'pt',
    name: 'Envio de currículo',
    body: paragraphs(
      'Olá, {{recruiterName}}, tudo bem?',
      'Conforme conversamos, envio em anexo meu currículo para a vaga de {{jobTitle}} na {{companyName}}.',
      'Alguns destaques da minha experiência, para facilitar a análise:\n{{candidateHighlights}}',
      'Vi que a vaga pede {{relevantSkills}}, tecnologias com as quais tenho experiência prática.',
      'Mais detalhes e projetos no meu portfólio: {{portfolioUrl}}',
      'Fico à disposição para qualquer informação adicional.',
      'Atenciosamente,\n{{candidateName}}',
    ),
  },
  {
    category: 'resume_submission',
    language: 'en',
    name: 'Resume submission',
    body: paragraphs(
      'Hi {{recruiterName}},',
      'As discussed, please find attached my resume for the {{jobTitle}} position at {{companyName}}.',
      'A few highlights of my experience to make your review easier:\n{{candidateHighlights}}',
      'I noticed the role calls for {{relevantSkills}}, which I have hands-on experience with.',
      'You can find more details and projects in my portfolio: {{portfolioUrl}}',
      'Please let me know if you need any additional information.',
      'Best regards,\n{{candidateName}}',
    ),
  },
  {
    category: 'follow_up_application',
    language: 'pt',
    name: 'Follow-up após candidatura',
    body: paragraphs(
      'Olá, {{recruiterName}}, tudo bem?',
      'Me candidatei à vaga de {{jobTitle}} na {{companyName}} em {{applicationDate}} e gostaria de saber se há alguma atualização sobre o processo. Sigo com muito interesse na oportunidade.',
      '{{candidatePitch}}',
      'Se precisar de qualquer informação adicional, fico à disposição. Agradeço desde já!',
    ),
  },
  {
    category: 'follow_up_application',
    language: 'en',
    name: 'Follow-up after applying',
    body: paragraphs(
      "Hi {{recruiterName}}, I hope you're well!",
      "I applied for the {{jobTitle}} position at {{companyName}} on {{applicationDate}} and wanted to follow up on my application. I'm still very interested in the opportunity.",
      '{{candidatePitch}}',
      "I'd be happy to provide any additional information. Thank you!",
    ),
  },
  {
    category: 'follow_up_interview',
    language: 'pt',
    name: 'Follow-up após entrevista',
    body: paragraphs(
      'Olá, {{recruiterName}}, tudo bem?',
      'Gostaria de saber se há novidades sobre os próximos passos do processo para {{jobTitle}} na {{companyName}} após nossa última conversa.',
      'Sigo com muito interesse na oportunidade e à disposição para qualquer etapa ou informação adicional que ajude na decisão.',
      'Abraço,\n{{candidateName}}',
    ),
  },
  {
    category: 'follow_up_interview',
    language: 'en',
    name: 'Follow-up after interview',
    body: paragraphs(
      "Hi {{recruiterName}}, I hope you're doing well!",
      'I wanted to check in on the next steps for the {{jobTitle}} position at {{companyName}} following our last conversation.',
      "I'm still very excited about the opportunity and happy to provide anything else that would help with the decision.",
      'Best regards,\n{{candidateName}}',
    ),
  },
  {
    category: 'thanks_connection',
    language: 'pt',
    name: 'Agradecimento por conexão',
    body: paragraphs(
      'Olá, {{recruiterName}}! Agradeço por aceitar a conexão.',
      'Me candidatei à vaga de {{jobTitle}} na {{companyName}} e tenho bastante interesse na posição.',
      '{{candidatePitch}}',
      'Vi que a vaga pede {{relevantSkills}}, tecnologias com as quais tenho experiência prática.',
      'Se tiver alguns minutos nos próximos dias, adoraria conversar sobre a vaga e entender os próximos passos.',
    ),
  },
  {
    category: 'thanks_connection',
    language: 'en',
    name: 'Thanks for connecting',
    body: paragraphs(
      'Hi {{recruiterName}}! Thanks for connecting.',
      "I've applied for the {{jobTitle}} position at {{companyName}} and I'm very interested in the role.",
      '{{candidatePitch}}',
      'I noticed the role calls for {{relevantSkills}}, which I have hands-on experience with.',
      "If you have a few minutes in the coming days, I'd love to chat about the role and the next steps.",
    ),
  },
  {
    category: 'thanks_interview',
    language: 'pt',
    name: 'Agradecimento após entrevista',
    body: paragraphs(
      'Olá, {{recruiterName}}, tudo bem?',
      'Agradeço pela conversa de hoje sobre a vaga de {{jobTitle}}. Foi ótimo entender melhor os desafios do time e o momento da {{companyName}}.',
      'Saio da conversa ainda mais confiante de que minha experiência com {{relevantSkills}} pode contribuir com esses desafios.',
      'Fico à disposição para os próximos passos.',
      'Abraço,\n{{candidateName}}',
    ),
  },
  {
    category: 'thanks_interview',
    language: 'en',
    name: 'Thank you after interview',
    body: paragraphs(
      'Hi {{recruiterName}},',
      "Thank you for taking the time to speak with me today about the {{jobTitle}} role. It was great to learn more about the team's challenges and where {{companyName}} is heading.",
      'I left our conversation even more confident that my experience with {{relevantSkills}} can help the team tackle them.',
      'I look forward to the next steps.',
      'Best,\n{{candidateName}}',
    ),
  },
  {
    category: 'status_inquiry',
    language: 'pt',
    name: 'Pedido de feedback',
    body: paragraphs(
      'Olá, {{recruiterName}}, tudo bem?',
      'Me candidatei à vaga de {{jobTitle}} na {{companyName}} e gostaria de entender em que etapa está o processo.',
      'Caso meu perfil não siga adiante, um feedback breve sobre o motivo me ajudaria muito a evoluir — qualquer ponto sobre experiência, stack ou entrevistas é bem-vindo.',
      'Agradeço desde já pela atenção!\n{{candidateName}}',
    ),
  },
  {
    category: 'status_inquiry',
    language: 'en',
    name: 'Feedback request',
    body: paragraphs(
      "Hi {{recruiterName}}, I hope you're doing well!",
      'I applied for the {{jobTitle}} position at {{companyName}} and would like to understand which stage the process is in.',
      "If my profile doesn't move forward, a brief note on the reason would really help me improve — any thoughts on experience, tech stack or the interviews are welcome.",
      'Thanks in advance for your time!\n{{candidateName}}',
    ),
  },
];

/** Deterministic id so default templates are never duplicated when merging backups. */
export function defaultTemplateId(category: TemplateCategory, language: TemplateLanguage): string {
  return `default-${category}-${language}`;
}

export function createDefaultTemplates(ctx: Pick<OpContext, 'now'>): MessageTemplate[] {
  return DEFAULT_TEMPLATES.map((template) => ({
    id: defaultTemplateId(template.category, template.language),
    createdAt: ctx.now,
    updatedAt: ctx.now,
    isDefault: true,
    ...template,
  }));
}

export function upsertTemplate(
  templates: MessageTemplate[],
  input: { name: string; category: TemplateCategory; language: TemplateLanguage; body: string },
  ctx: OpContext,
  id?: string,
): { templates: MessageTemplate[]; template: MessageTemplate } {
  const name = input.name.trim();
  const body = input.body.replace(/\s+$/, '');
  if (!name) throw new Error('Informe o nome do modelo.');
  if (!body.trim()) throw new Error('O texto do modelo não pode ficar vazio.');

  const existing = id ? templates.find((t) => t.id === id) : undefined;
  if (existing) {
    const template: MessageTemplate = { ...existing, ...input, name, body, updatedAt: ctx.now };
    return { templates: templates.map((t) => (t.id === id ? template : t)), template };
  }
  const template: MessageTemplate = {
    id: ctx.newId(),
    createdAt: ctx.now,
    updatedAt: ctx.now,
    isDefault: false,
    ...input,
    name,
    body,
  };
  return { templates: [...templates, template], template };
}

/** Restores the built-in templates (edited ones are reset, custom ones are kept). */
export function restoreDefaultTemplates(
  templates: MessageTemplate[],
  ctx: OpContext,
): MessageTemplate[] {
  const defaults = createDefaultTemplates(ctx);
  const defaultIds = new Set(defaults.map((t) => t.id));
  return [...defaults, ...templates.filter((t) => !defaultIds.has(t.id))];
}
