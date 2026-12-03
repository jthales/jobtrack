import {
  LINKEDIN_CONNECTION_LIMIT,
  PITCH_RECOMMENDED_LENGTH,
  TEMPLATE_CATEGORIES,
} from '../models';
import { OpContext } from './op-context';
import {
  createDefaultTemplates,
  DEFAULT_TEMPLATES,
  defaultTemplateId,
  extractVariables,
  isTemplateVariable,
  renderTemplate,
  restoreDefaultTemplates,
  unresolvedVariables,
  upsertTemplate,
} from './templates';

let seq = 0;
const ctxAt = (today: string): OpContext => ({
  now: `${today}T12:00:00.000Z`,
  today,
  newId: () => `id-${++seq}`,
});

describe('templates', () => {
  beforeEach(() => {
    seq = 0;
  });

  it('renders known variables and keeps unknown or empty placeholders visible', () => {
    const body =
      'Hi {{recruiterName}} at {{ companyName }}! {{unknown}} {{jobTitle}} {{recruiterName}}';
    expect(
      renderTemplate(body, { recruiterName: 'Ana', companyName: 'Polvo', jobTitle: '   ' }),
    ).toBe('Hi Ana at Polvo! {{unknown}} {{jobTitle}} Ana');
    expect(renderTemplate('Sem variáveis', {})).toBe('Sem variáveis');
  });

  it('renders the follow-up example', () => {
    const body =
      'Hi {{recruiterName}}! I recently applied for the {{jobTitle}} position at {{companyName}} and wanted to follow up on my application.';
    expect(
      renderTemplate(body, {
        recruiterName: 'Rafael',
        jobTitle: 'Senior Software Engineer — Plataforma Web',
        companyName: 'Polvo',
      }),
    ).toBe(
      'Hi Rafael! I recently applied for the Senior Software Engineer — Plataforma Web position at Polvo and wanted to follow up on my application.',
    );
  });

  it('extracts variables in order without duplicates', () => {
    expect(extractVariables('{{a}} {{ b }} {{a}} {{c1}}')).toEqual(['a', 'b']);
    expect(unresolvedVariables('Olá {{recruiterName}}, {{jobTitle}}')).toEqual([
      'recruiterName',
      'jobTitle',
    ]);
    expect(unresolvedVariables('Olá Ana')).toEqual([]);
    expect(isTemplateVariable('candidateName')).toBe(true);
    expect(isTemplateVariable('password')).toBe(false);
  });

  it('ships 16 default templates (8 categories × pt/en) with deterministic ids', () => {
    const templates = createDefaultTemplates({ now: '2026-12-01T00:00:00.000Z' });
    expect(templates).toHaveLength(16);
    expect(new Set(templates.map((t) => t.id)).size).toBe(16);
    for (const category of TEMPLATE_CATEGORIES.filter((c) => c !== 'custom')) {
      for (const language of ['pt', 'en'] as const) {
        const template = templates.find((t) => t.category === category && t.language === language);
        expect(template?.id).toBe(defaultTemplateId(category, language));
        expect(template?.isDefault).toBe(true);
      }
    }
    for (const template of templates) {
      expect(extractVariables(template.body).every(isTemplateVariable)).toBe(true);
    }
    expect(createDefaultTemplates({ now: 'x' }).map((t) => t.id)).toEqual(
      templates.map((t) => t.id),
    );
  });

  it('keeps default LinkedIn connection notes within the 300 character limit', () => {
    const sample = {
      recruiterName: 'Sophie-Anne',
      companyName: 'Polvo',
      jobTitle: 'Senior Software Engineer — Plataforma Web',
      // A pitch at the recommended maximum length.
      candidatePitch: 'x'.repeat(PITCH_RECOMMENDED_LENGTH),
    };
    for (const template of DEFAULT_TEMPLATES.filter((t) => t.category === 'linkedin_connection')) {
      expect(renderTemplate(template.body, sample).length).toBeLessThanOrEqual(
        LINKEDIN_CONNECTION_LIMIT,
      );
    }
  });

  it('leaves out paragraphs whose optional data is empty, keeping the rest readable', () => {
    const body = [
      'Olá, {{recruiterName}}!',
      '{{candidateSummary}}',
      'Vi que a vaga pede {{relevantSkills}}.',
      'Destaques:\n{{candidateHighlights}}',
      'Abraço,\n{{candidateName}}',
    ].join('\n\n');
    expect(
      renderTemplate(body, {
        recruiterName: 'Ana',
        candidateSummary: 'Dez anos com Angular.',
        relevantSkills: '  ',
        candidateName: '',
      }),
    ).toBe('Olá, Ana!\n\nDez anos com Angular.\n\nAbraço,\n{{candidateName}}');
    // Required variables stay visible; optional ones never leave a placeholder behind.
    expect(renderTemplate(body, { recruiterName: 'Ana' })).toBe(
      'Olá, Ana!\n\nAbraço,\n{{candidateName}}',
    );
    expect(renderTemplate('{{candidatePitch}}', {})).toBe('');
  });

  it('default templates read well with and without a profile', () => {
    const context = {
      recruiterName: 'Mariana',
      companyName: 'Polvo',
      jobTitle: 'Senior Engineer',
      candidateName: 'Ana',
      applicationDate: '01/12/2026',
    };
    const profile = {
      candidatePitch: 'Sou engenheira sênior.',
      candidateSummary: 'Dez anos de experiência.',
      candidateHighlights: '• Resultado',
      portfolioUrl: 'https://ana.dev',
      relevantSkills: 'Angular e AWS',
    };
    for (const template of DEFAULT_TEMPLATES) {
      const bare = renderTemplate(template.body, context);
      const full = renderTemplate(template.body, { ...context, ...profile });
      expect(unresolvedVariables(bare)).toEqual([]);
      expect(unresolvedVariables(full)).toEqual([]);
      expect(bare).not.toMatch(/\n{3,}|:\s*$/);
    }
    const first = DEFAULT_TEMPLATES.find(
      (t) => t.category === 'first_message' && t.language === 'pt',
    );
    const rendered = renderTemplate(first?.body ?? '', { ...context, ...profile });
    expect(rendered).toContain('Dez anos de experiência.');
    expect(rendered).toContain('Vi que a vaga pede Angular e AWS');
    expect(rendered).toContain('Portfólio: https://ana.dev');
  });

  describe('upsertTemplate', () => {
    it('creates custom templates with trimmed name and body', () => {
      const ctx = ctxAt('2026-12-01');
      const { templates, template } = upsertTemplate(
        [],
        {
          name: '  Meu modelo ',
          category: 'custom',
          language: 'pt',
          body: 'Olá {{recruiterName}}  \n\n',
        },
        ctx,
      );
      expect(templates).toEqual([template]);
      expect(template).toMatchObject({
        id: 'id-1',
        name: 'Meu modelo',
        body: 'Olá {{recruiterName}}',
        isDefault: false,
        createdAt: ctx.now,
      });
    });

    it('updates existing templates preserving identity flags', () => {
      const defaults = createDefaultTemplates({ now: '2026-11-01T00:00:00.000Z' });
      const id = defaultTemplateId('status_inquiry', 'en');
      const ctx = ctxAt('2026-12-01');
      const { templates, template } = upsertTemplate(
        defaults,
        { name: 'Status', category: 'status_inquiry', language: 'en', body: 'Any news?' },
        ctx,
        id,
      );
      expect(templates).toHaveLength(16);
      expect(template).toMatchObject({
        id,
        isDefault: true,
        body: 'Any news?',
        createdAt: '2026-11-01T00:00:00.000Z',
        updatedAt: ctx.now,
      });
    });

    it('validates name and body', () => {
      const input = {
        name: 'X',
        category: 'custom' as const,
        language: 'pt' as const,
        body: 'texto',
      };
      expect(() => upsertTemplate([], { ...input, name: '  ' }, ctxAt('2026-12-01'))).toThrow(
        'Informe o nome do modelo.',
      );
      expect(() => upsertTemplate([], { ...input, body: ' \n ' }, ctxAt('2026-12-01'))).toThrow(
        'O texto do modelo não pode ficar vazio.',
      );
    });
  });

  it('restores defaults and keeps custom templates', () => {
    const ctx = ctxAt('2026-12-01');
    const defaults = createDefaultTemplates({ now: '2026-11-01T00:00:00.000Z' });
    const id = defaultTemplateId('first_message', 'pt');
    const edited = upsertTemplate(
      defaults,
      { name: 'Editado', category: 'first_message', language: 'pt', body: 'mudou' },
      ctx,
      id,
    ).templates;
    const withCustom = upsertTemplate(
      edited,
      { name: 'Custom', category: 'custom', language: 'en', body: 'hello' },
      ctx,
    ).templates;
    const withoutOneDefault = withCustom.filter(
      (t) => t.id !== defaultTemplateId('thanks_interview', 'en'),
    );

    const restored = restoreDefaultTemplates(withoutOneDefault, ctx);
    expect(restored).toHaveLength(17);
    const original = DEFAULT_TEMPLATES.find(
      (t) => t.category === 'first_message' && t.language === 'pt',
    );
    expect(restored.find((t) => t.id === id)?.body).toBe(original?.body);
    expect(restored.some((t) => t.id === defaultTemplateId('thanks_interview', 'en'))).toBe(true);
    expect(restored.some((t) => t.name === 'Custom' && !t.isDefault)).toBe(true);
  });
});
