import { normalizeApplication } from '../persistence/data-schema';
import { AppData, ApplicationInput, ApplicationStatus, ID } from '../models';
import { changeApplicationStatus, upsertApplication } from './application.ops';
import { upsertContact } from './contact.ops';
import { createEmptyData, OpContext } from './op-context';
import {
  analyzeRejections,
  buildRejectionReport,
  setRejection,
  stageBeforeClosing,
  statusPath,
} from './rejection.ops';
import { addManualEvent } from './timeline.ops';

let seq = 0;
const ctxAt = (today: string): OpContext => ({
  now: `${today}T12:00:00.000Z`,
  today,
  newId: () => `id-${++seq}`,
});

const BASE: ApplicationInput = {
  companyName: 'Polvo',
  jobTitle: 'Senior Engineer',
  jobUrl: '',
  description: '',
  location: '',
  country: 'Estados Unidos',
  workModel: 'remote',
  contractType: 'contractor',
  salaryMin: null,
  salaryMax: null,
  currency: 'USD',
  techStack: ['Angular', 'TypeScript'],
  seniority: 'senior',
  appliedAt: '2026-10-01',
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

function add(data: AppData, input: Partial<ApplicationInput>): { data: AppData; id: ID } {
  const result = upsertApplication(data, { ...BASE, ...input }, ctxAt('2026-10-01'));
  return { data: result.data, id: result.value.id };
}

function path(data: AppData, id: ID, statuses: ApplicationStatus[]): AppData {
  return statuses.reduce(
    (acc, status, i) =>
      changeApplicationStatus(acc, id, status, ctxAt(`2026-10-${String(10 + i).padStart(2, '0')}`)),
    data,
  );
}

/** Two rejections (HR and technical interview) + one process that reached an offer. */
function dataset() {
  let data = createEmptyData('2026-10-01T12:00:00.000Z');
  const polvo = add(data, {});
  data = path(polvo.data, polvo.id, ['screening', 'hr_interview', 'rejected']);
  data = upsertContact(
    data,
    {
      fullName: 'Rafael Moura',
      companyName: 'Polvo',
      jobTitle: 'Recruiter',
      contactType: 'recruiter',
      linkedinUrl: 'https://www.linkedin.com/in/rafael',
      email: 'rafael@example.com',
      whatsapp: '',
      country: '',
      notes: '',
      firstContactAt: null,
      lastInteractionAt: null,
      relationshipStatus: 'new',
    },
    ctxAt('2026-10-02'),
    undefined,
    polvo.id,
  ).data;

  const acme = add(data, { companyName: 'Acme Cloud', jobTitle: 'Frontend Engineer' });
  data = path(acme.data, acme.id, ['screening', 'technical_interview']);
  data = addManualEvent(
    data,
    acme.id,
    {
      kind: 'interview',
      title: 'Live coding',
      date: '2026-10-12',
      notes: 'Problema de grafos; não terminei.',
    },
    ctxAt('2026-10-12'),
  ).data;
  data = changeApplicationStatus(data, acme.id, 'rejected', ctxAt('2026-10-15'));
  data = setRejection(
    data,
    acme.id,
    {
      reasons: ['technical', 'communication'],
      feedbackStatus: 'received',
      feedback: '  Live coding abaixo do esperado.\nComunicação boa.  ',
      feedbackAt: '2026-10-16',
      lessons: 'Treinar algoritmos.',
    },
    ctxAt('2026-10-16'),
  );

  const nimbus = add(data, { companyName: 'Nimbus', jobTitle: 'Angular Developer' });
  data = path(nimbus.data, nimbus.id, [
    'screening',
    'hr_interview',
    'technical_interview',
    'offer',
  ]);
  return { data, polvo: polvo.id, acme: acme.id };
}

describe('rejection.ops', () => {
  beforeEach(() => {
    seq = 0;
  });

  it('setRejection keeps reasons in catalog order, trims text and drops the date unless received', () => {
    const { data, polvo } = dataset();
    const next = setRejection(
      data,
      polvo,
      {
        reasons: ['salary', 'experience', 'salary'],
        feedbackStatus: 'pending',
        feedback: '  ',
        feedbackAt: '2026-10-20',
        lessons: '  Rever pretensão.  ',
      },
      ctxAt('2026-10-20'),
    );
    const rejection = next.applications.find((a) => a.id === polvo)?.rejection;
    expect(rejection).toEqual({
      reasons: ['experience', 'salary'],
      feedbackStatus: 'pending',
      feedback: '',
      lessons: 'Rever pretensão.',
      feedbackAt: null,
      updatedAt: '2026-10-20T12:00:00.000Z',
    });
  });

  it('finds the stage where a process stopped and the path it took', () => {
    const { data, acme } = dataset();
    const app = data.applications.find((a) => a.id === acme);
    if (!app) throw new Error('missing app');
    expect(stageBeforeClosing(data.timelineEvents, app)).toBe('technical_interview');
    expect(statusPath(data.timelineEvents, app)).toEqual([
      'applied',
      'screening',
      'technical_interview',
      'rejected',
    ]);
  });

  it('analyzes rejections by stage, reason and feedback', () => {
    const { data } = dataset();
    const analysis = analyzeRejections(data);
    expect(analysis).toMatchObject({
      sent: 3,
      rejected: 2,
      rate: 67,
      withReason: 1,
      feedbackReceived: 1,
      feedbackPending: 1,
    });
    expect(analysis.byStage.map((s) => `${s.label}:${s.count}`)).toEqual([
      'Entrevista RH:1',
      'Entrevista técnica:1',
    ]);
    expect(analysis.byReason.map((r) => r.key)).toEqual(['technical', 'communication']);
    expect(analysis.entries[0].interviewNotes[0].title).toBe('Live coding');
  });

  it('builds an AI-ready report without recruiter data', () => {
    const { data } = dataset();
    const report = buildRejectionReport(
      data,
      { hideCompanies: false, includeAdvanced: true },
      '2026-11-01',
    );
    expect(report).toContain('# Análise das minhas recusas em processos seletivos');
    expect(report).toContain('- Recusas: 2 (67% das candidaturas enviadas)');
    expect(report).toContain('### 1. Frontend Engineer — Acme Cloud');
    expect(report).toContain('- Etapa em que parou: Entrevista técnica');
    expect(report).toContain('- Caminho: Aplicação → Seleção → Entrevista técnica → Reprovado');
    expect(report).toContain('> Live coding abaixo do esperado.\n> Comunicação boa.');
    expect(report).toContain('- Motivos: não registrados');
    expect(report).toContain('Anotação de entrevista');
    expect(report).toContain('- Currículo usado: CV 2026 — EN');
    expect(report).toContain('## Para comparação');
    expect(report).toContain('Angular Developer — Nimbus: etapa atual Proposta recebida');
    expect(report).toContain('## O que eu preciso de você');
    for (const secret of ['Rafael', 'rafael@example.com', 'linkedin.com/in']) {
      expect(report).not.toContain(secret);
    }
  });

  it('can hide company names and skip the comparison section', () => {
    const { data } = dataset();
    const report = buildRejectionReport(
      data,
      { hideCompanies: true, includeAdvanced: false },
      '2026-11-01',
    );
    expect(report).not.toContain('Polvo');
    expect(report).not.toContain('Acme Cloud');
    expect(report).toContain('Frontend Engineer — Empresa A');
    expect(report).toContain('Senior Engineer — Empresa B');
    expect(report).not.toContain('## Para comparação');
  });

  it('normalizes stored rejection data defensively', () => {
    const { data, acme } = dataset();
    const raw = {
      ...data.applications.find((a) => a.id === acme),
      rejection: {
        reasons: ['technical', 'hacker', 42],
        feedbackStatus: 'weird',
        feedback: 'ok',
        feedbackAt: '2026-10-16',
      },
    };
    const app = normalizeApplication(raw, '2026-11-01T00:00:00.000Z');
    expect(app?.rejection).toEqual({
      reasons: ['technical'],
      feedbackStatus: 'pending',
      feedback: 'ok',
      lessons: '',
      feedbackAt: null,
      updatedAt: '2026-11-01T00:00:00.000Z',
    });
    expect(normalizeApplication({ ...raw, rejection: 'x' }, '2026-11-01')?.rejection).toBeNull();
  });
});
