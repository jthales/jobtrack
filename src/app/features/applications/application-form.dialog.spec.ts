import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideLucideConfig, provideLucideIcons } from '@lucide/angular';
import { APP_ICONS } from '../../core/icons';
import { DataStore } from '../../core/services/data-store';
import { provideMemoryPersistence } from '../../testing/memory-persistence';
import { ApplicationFormDialogComponent } from './application-form.dialog';

describe('ApplicationFormDialogComponent', () => {
  let fixture: ComponentFixture<ApplicationFormDialogComponent>;
  let close: ReturnType<typeof vi.fn>;
  let store: DataStore;
  let el: HTMLElement;

  beforeEach(async () => {
    close = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideMemoryPersistence(),
        provideLucideIcons(...APP_ICONS),
        provideLucideConfig({ size: 16 }),
        { provide: DIALOG_DATA, useValue: {} },
        { provide: DialogRef, useValue: { close } },
      ],
    });
    store = TestBed.inject(DataStore);
    await store.load();
    fixture = TestBed.createComponent(ApplicationFormDialogComponent);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  function type(selector: string, value: string): void {
    const input = el.querySelector<HTMLInputElement>(selector);
    if (!input) throw new Error(`Campo ${selector} não encontrado`);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function submit(): Promise<void> {
    el.querySelector('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  }

  it('does not save and shows validation errors when required fields are empty', async () => {
    await submit();

    expect(close).not.toHaveBeenCalled();
    expect(store.applications()).toHaveLength(0);
    expect(el.textContent).toContain('Campo obrigatório.');
  });

  it('rejects an invalid job URL', async () => {
    type('#companyName', 'Polvo');
    type('#jobTitle', 'Engineer');
    type('#jobUrl', 'javascript:alert(1)');
    await submit();

    expect(close).not.toHaveBeenCalled();
    expect(store.applications()).toHaveLength(0);
  });

  it('creates the application, its company and closes with the saved entity', async () => {
    type('#companyName', '  Polvo ');
    type('#jobTitle', 'Senior Software Engineer — Plataforma Web');
    type('#jobUrl', 'jobs.polvo.example/123');
    await submit();

    expect(store.applications()).toHaveLength(1);
    const saved = store.applications()[0];
    expect(saved.jobTitle).toBe('Senior Software Engineer — Plataforma Web');
    expect(saved.jobUrl).toBe('https://jobs.polvo.example/123');
    expect(store.companyName(saved.companyId)).toBe('Polvo');
    expect(close).toHaveBeenCalledWith(saved);
  });

  it('registers one or more recruiters with their contact status in the same step', async () => {
    type('#companyName', 'Polvo');
    type('#jobTitle', 'Senior Software Engineer');

    const addButton = [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes('Adicionar contato'),
    );
    addButton?.click();
    addButton?.click();
    await fixture.whenStable();

    type('#c-name-0', 'Rafael Moura');
    type('#c-linkedin-0', 'linkedin.com/in/rafael');
    const status0 = el.querySelector<HTMLSelectElement>('#c-status-0');
    if (!status0) throw new Error('Status do contato não encontrado');
    status0.value = 'resume_sent';
    status0.dispatchEvent(new Event('change'));
    type('#c-name-1', 'Sophie-Anne');
    await submit();

    const saved = store.applications()[0];
    expect(close).toHaveBeenCalledWith(saved);
    const contacts = store.contactsByApplication().get(saved.id) ?? [];
    expect(contacts.map((c) => c.fullName)).toEqual(['Rafael Moura', 'Sophie-Anne']);
    expect(store.outreachOf(saved.id, contacts[0].id)?.outreachStatus).toBe('resume_sent');
    expect(store.outreachOf(saved.id, contacts[1].id)?.outreachStatus).toBe('to_contact');
    expect(store.interactions().map((i) => i.type)).toEqual(['resume_sent']);
  });

  it('does not save while a new contact row has no name', async () => {
    type('#companyName', 'Polvo');
    type('#jobTitle', 'Engineer');
    [...el.querySelectorAll<HTMLButtonElement>('button')]
      .find((b) => b.textContent?.includes('Adicionar contato'))
      ?.click();
    await fixture.whenStable();
    await submit();

    expect(close).not.toHaveBeenCalled();
    expect(store.applications()).toHaveLength(0);
  });
});
