import { AppData, ApplicationInput, CandidateProfile, ContactInput, ID, ISODate } from '../models';
import { addDays, parseISODate } from '../utils/date.utils';
import { generateId } from '../utils/id.utils';
import { changeApplicationStatus, upsertApplication } from './application.ops';
import { upsertContact } from './contact.ops';
import { recordInteraction, scheduleFollowUp } from './follow-up.ops';
import { createEmptyData, OpContext } from './op-context';
import { setRejection } from './rejection.ops';
import { createDefaultTemplates } from './templates';
import { addManualEvent } from './timeline.ops';

const baseApplication: ApplicationInput = {
  companyName: '',
  jobTitle: '',
  jobUrl: '',
  description: '',
  location: '',
  country: 'Brasil',
  workModel: 'remote',
  contractType: 'pj',
  salaryMin: null,
  salaryMax: null,
  currency: 'BRL',
  techStack: [],
  seniority: 'senior',
  appliedAt: null,
  platform: 'linkedin',
  platformOther: '',
  trackingUrl: '',
  status: 'applied',
  resumeVersion: 'CV 2026 — EN',
  notes: '',
  priority: 'medium',
  lastInteractionAt: null,
  nextFollowUpAt: null,
};

const baseContact: ContactInput = {
  fullName: '',
  companyName: '',
  jobTitle: '',
  contactType: 'recruiter',
  linkedinUrl: '',
  email: '',
  whatsapp: '',
  country: '',
  notes: '',
  firstContactAt: null,
  lastInteractionAt: null,
  relationshipStatus: 'new',
};

/**
 * Builds a realistic demo dataset relative to `today`, using the same domain
 * operations as the UI (so timeline events and statistics are consistent).
 */
/** Fictional profile so the sample messages show how the profile is used. */
const SAMPLE_PROFILE: CandidateProfile = {
  portfolioUrl: 'https://portfolio.example.com',
  skills: ['Angular', 'TypeScript', 'RxJS', 'React', 'Node.js', 'Micro-frontends', 'AWS'],
  pt: {
    pitch:
      'Sou desenvolvedor front-end sênior com 8 anos de experiência em Angular e TypeScript, focado em produtos digitais de alto volume.',
    summary:
      'Nos últimos 8 anos construí aplicações web para fintechs e e-commerce, de design systems a micro-frontends. Hoje lidero o front-end de uma plataforma de pagamentos usada por 2 milhões de clientes.',
    highlights:
      'Reduzi o tempo de carregamento do checkout em 45% com lazy loading e SSR.\nMigrei um monólito AngularJS para micro-frontends em Angular sem parar entregas.\nCriei o design system usado por 6 times de produto.',
  },
  en: {
    pitch:
      "I'm a senior front-end developer with 8 years of experience in Angular and TypeScript, focused on high-traffic digital products.",
    summary:
      "Over the past 8 years I've built web applications for fintech and e-commerce companies, from design systems to micro-frontends. I currently lead the front-end of a payments platform used by 2 million customers.",
    highlights:
      'Cut checkout load time by 45% with lazy loading and SSR.\nMigrated an AngularJS monolith to Angular micro-frontends without pausing deliveries.\nBuilt the design system used by 6 product teams.',
  },
};

export function buildSampleData(today: ISODate, newId: () => ID = generateId): AppData {
  const at = (daysAgo: number): OpContext => {
    const day = addDays(today, -daysAgo);
    const date = parseISODate(day) ?? new Date();
    date.setHours(10, 0, 0, 0);
    return { now: date.toISOString(), today: day, newId };
  };
  const ago = (days: number) => addDays(today, -days);

  let data = createEmptyData(at(0).now);
  data.templates = createDefaultTemplates(at(0));
  data.settings = { ...data.settings, candidateName: 'Alex Rocha', profile: SAMPLE_PROFILE };

  const app = (input: Partial<ApplicationInput>, daysAgo: number) => {
    const result = upsertApplication(data, { ...baseApplication, ...input }, at(daysAgo));
    data = result.data;
    return result.value.id;
  };
  const contact = (input: Partial<ContactInput>, daysAgo: number, applicationId?: ID) => {
    const result = upsertContact(
      data,
      { ...baseContact, ...input },
      at(daysAgo),
      undefined,
      applicationId,
    );
    data = result.data;
    return result.value.id;
  };
  const interact = (
    daysAgo: number,
    type: Parameters<typeof recordInteraction>[1]['type'],
    contactId: ID | null,
    applicationId: ID | null,
    notes = '',
  ) => {
    data = recordInteraction(
      data,
      { type, contactId, applicationId, date: ago(daysAgo), notes, nextFollowUp: null },
      at(daysAgo),
    ).data;
  };
  const move = (id: ID, status: ApplicationInput['status'], daysAgo: number) => {
    data = changeApplicationStatus(data, id, status, at(daysAgo));
  };

  // Main example: two recruiters linked to the same application.
  const polvo = app(
    {
      companyName: 'Polvo Labs',
      jobTitle: 'Senior Software Engineer — Plataforma Web',
      jobUrl: 'https://jobs.example.com/polvo-labs/senior-software-engineer',
      country: 'Estados Unidos',
      location: 'Remoto (Américas)',
      contractType: 'contractor',
      currency: 'USD',
      salaryMin: 90000,
      salaryMax: 130000,
      techStack: ['TypeScript', 'React Native', 'Angular', 'Node.js'],
      appliedAt: ago(12),
      priority: 'high',
    },
    12,
  );
  const rafael = contact(
    {
      fullName: 'Rafael Moura',
      companyName: 'Polvo Labs',
      jobTitle: 'Technical Recruiter',
      linkedinUrl: 'https://www.linkedin.com/in/exemplo-rafael',
      country: 'Brasil',
    },
    11,
    polvo,
  );
  const sophie = contact(
    {
      fullName: 'Sophie-Anne',
      companyName: 'Polvo Labs',
      jobTitle: 'Talent Acquisition Partner',
      contactType: 'talent_acquisition',
      linkedinUrl: 'https://www.linkedin.com/in/exemplo-sophie-anne',
      country: 'França',
    },
    11,
    polvo,
  );
  interact(11, 'connection_sent', rafael, polvo, 'Convite com nota personalizada.');
  interact(10, 'connection_accepted', rafael, polvo);
  interact(9, 'message_sent', rafael, polvo, 'Mensagem sobre a candidatura.');
  interact(11, 'connection_sent', sophie, polvo);
  interact(
    7,
    'response_received',
    rafael,
    polvo,
    'Pediu disponibilidade para uma conversa inicial.',
  );
  move(polvo, 'screening', 6);
  interact(5, 'interview_scheduled', rafael, polvo, 'Triagem marcada.');
  data = scheduleFollowUp(
    data,
    {
      applicationId: polvo,
      contactId: sophie,
      dueDate: today,
      note: 'Perguntar se recebeu o convite.',
    },
    at(4),
  ).data;

  const orbital = app(
    {
      companyName: 'Orbital Pay',
      jobTitle: 'Staff Frontend Engineer',
      country: 'Portugal',
      location: 'Lisboa',
      workModel: 'hybrid',
      contractType: 'b2b',
      currency: 'EUR',
      salaryMin: 70000,
      salaryMax: 85000,
      techStack: ['Angular', 'RxJS', 'Nx'],
      seniority: 'staff',
      appliedAt: ago(30),
      platform: 'company_site',
      priority: 'high',
    },
    30,
  );
  const ana = contact(
    {
      fullName: 'Ana Ribeiro',
      companyName: 'Orbital Pay',
      jobTitle: 'Engineering Manager',
      contactType: 'engineering_manager',
      email: 'ana@example.com',
      country: 'Portugal',
    },
    27,
    orbital,
  );
  interact(27, 'response_received', ana, orbital, 'Retorno positivo após candidatura.');
  move(orbital, 'technical_assessment', 24);
  move(orbital, 'technical_interview', 16);
  data = addManualEvent(
    data,
    orbital,
    {
      kind: 'interview',
      title: 'Entrevista técnica com o time de Payments',
      date: ago(16),
      notes: 'System design de checkout; perguntaram sobre micro-frontends e performance.',
    },
    at(16),
  ).data;
  move(orbital, 'final_interview', 8);
  data = scheduleFollowUp(
    data,
    {
      applicationId: orbital,
      contactId: ana,
      dueDate: ago(2),
      note: 'Pedir retorno da entrevista final.',
    },
    at(8),
  ).data;

  const nimbus = app(
    {
      companyName: 'Nimbus Labs',
      jobTitle: 'Senior Angular Developer',
      country: 'Brasil',
      location: 'São Paulo',
      contractType: 'clt',
      salaryMin: 18000,
      salaryMax: 22000,
      techStack: ['Angular', 'Signals', 'NgRx'],
      appliedAt: ago(45),
      platform: 'indeed',
    },
    45,
  );
  // Standard cycle: aplicação → seleção → RH → técnica → gestor → proposta.
  move(nimbus, 'screening', 38);
  move(nimbus, 'hr_interview', 33);
  move(nimbus, 'technical_interview', 28);
  move(nimbus, 'final_interview', 24);
  move(nimbus, 'offer', 20);

  const lumen = app(
    {
      companyName: 'Lumen Health',
      jobTitle: 'Full Stack Engineer',
      country: 'Canadá',
      contractType: 'contractor',
      currency: 'CAD',
      techStack: ['Node.js', 'PostgreSQL', 'React'],
      appliedAt: ago(40),
      platform: 'wellfound',
      priority: 'low',
    },
    40,
  );
  // Rejected after the HR interview: the recruiter is asked for feedback.
  const carla = contact(
    {
      fullName: 'Carla Mendes',
      companyName: 'Lumen Health',
      jobTitle: 'Talent Acquisition',
      contactType: 'talent_acquisition',
      linkedinUrl: 'https://www.linkedin.com/in/exemplo-carla-mendes',
      country: 'Canadá',
    },
    38,
    lumen,
  );
  interact(38, 'connection_sent', carla, lumen);
  interact(37, 'connection_accepted', carla, lumen);
  interact(36, 'resume_sent', carla, lumen, 'Currículo enviado direto para a recrutadora.');
  move(lumen, 'screening', 34);
  move(lumen, 'hr_interview', 30);
  move(lumen, 'rejected', 25);
  interact(
    24,
    'feedback_requested',
    carla,
    lumen,
    'Pedi feedback sobre o motivo de não seguir após a entrevista com RH.',
  );
  data = setRejection(
    data,
    lumen,
    {
      reasons: ['language', 'communication'],
      feedbackStatus: 'pending',
      feedback: '',
      feedbackAt: null,
      lessons:
        'Travei ao explicar meus projetos em inglês e não tinha um pitch pronto. Preparar respostas em inglês para as perguntas comuns de RH.',
    },
    at(24),
  );

  // Rejected after the technical interview, with feedback from the company.
  const acme = app(
    {
      companyName: 'Acme Cloud',
      jobTitle: 'Senior Frontend Engineer',
      country: 'Estados Unidos',
      location: 'Remote (US)',
      contractType: 'contractor',
      currency: 'USD',
      techStack: ['Angular', 'TypeScript', 'GraphQL'],
      appliedAt: ago(52),
      platform: 'linkedin',
    },
    52,
  );
  move(acme, 'screening', 47);
  move(acme, 'hr_interview', 44);
  move(acme, 'technical_interview', 39);
  data = addManualEvent(
    data,
    acme,
    {
      kind: 'interview',
      title: 'Live coding com dois engenheiros',
      date: ago(39),
      notes:
        'Problema de grafos (BFS) em 45 minutos. Fiquei em silêncio boa parte do tempo e não terminei.',
    },
    at(39),
  ).data;
  move(acme, 'rejected', 35);
  data = setRejection(
    data,
    acme,
    {
      reasons: ['technical'],
      feedbackStatus: 'received',
      feedback:
        'Gostamos da sua experiência com Angular, mas o desempenho no live coding ficou abaixo do esperado para a senioridade.',
      feedbackAt: ago(33),
      lessons:
        'Praticar algoritmos com tempo limitado (BFS/DFS, heaps) e narrar o raciocínio em voz alta.',
    },
    at(33),
  );

  const northwind = app(
    {
      companyName: 'Northwind',
      jobTitle: 'Tech Lead Frontend',
      country: 'Brasil',
      contractType: 'pj',
      salaryMin: 25000,
      salaryMax: 30000,
      techStack: ['Angular', 'Micro-frontends'],
      seniority: 'lead',
      appliedAt: ago(21),
      platform: 'referral',
      priority: 'medium',
    },
    21,
  );
  const bruno = contact(
    {
      fullName: 'Bruno Carvalho',
      companyName: 'Northwind',
      jobTitle: 'Senior Engineer',
      contactType: 'employee_referral',
      whatsapp: '+55 11 90000-0000',
      country: 'Brasil',
    },
    22,
    northwind,
  );
  interact(22, 'resume_sent', bruno, northwind, 'Bruno fez a indicação interna.');

  app(
    {
      companyName: 'Pixel Forge',
      jobTitle: 'Senior Frontend Engineer',
      country: 'Alemanha',
      location: 'Berlim',
      contractType: 'b2b',
      currency: 'EUR',
      techStack: ['TypeScript', 'Vue'],
      status: 'saved',
      platform: 'glassdoor',
      nextFollowUpAt: addDays(today, 3),
    },
    2,
  );

  return data;
}
