import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Clipboard } from '@angular/cdk/clipboard';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  TEMPLATE_CATEGORY_META,
  TEMPLATE_CATEGORY_OPTIONS,
  TEMPLATE_LANGUAGE_OPTIONS,
} from '../../core/domain/catalog';
import { suggestMessage } from '../../core/domain/message-suggestion';
import { isProfileReady, profileVariables, relevantSkills } from '../../core/domain/profile';
import {
  extractVariables,
  formatApplicationDate,
  renderTemplate,
  unresolvedVariables,
  VARIABLE_LABELS,
} from '../../core/domain/templates';
import {
  ID,
  InteractionType,
  LINKEDIN_CONNECTION_LIMIT,
  MessageTemplate,
  PROFILE_VARIABLES,
  TemplateCategory,
  TemplateLanguage,
  TEMPLATE_VARIABLES,
  TemplateVariable,
  TemplateVariables,
} from '../../core/models';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { FollowUpService } from '../../core/services/follow-up.service';
import { ToastService } from '../../core/services/toast.service';

export interface MessageComposerData {
  contactId?: ID | null;
  applicationId?: ID | null;
  category?: TemplateCategory;
  templateId?: ID;
}

const CATEGORY_TO_INTERACTION: Partial<Record<TemplateCategory, InteractionType>> = {
  linkedin_connection: 'connection_sent',
  resume_submission: 'resume_sent',
  follow_up_application: 'follow_up_done',
  follow_up_interview: 'follow_up_done',
  status_inquiry: 'feedback_requested',
};

const PROFILE_KEYS = new Set<string>(PROFILE_VARIABLES);

@Component({
  selector: 'app-message-composer-dialog',
  imports: [FormsModule, LucideDynamicIcon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './message-composer.dialog.html',
  styles: `
    .composer {
      display: grid;
      grid-template-columns: 240px minmax(0, 1fr);
      gap: 18px;
    }
    @media (max-width: 760px) {
      .composer {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    .vars {
      display: grid;
      gap: 10px;
    }
    .message {
      min-height: 340px;
      font-size: 14px;
      line-height: 1.6;
    }
    .profile-note {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .suggestion {
      align-items: center;
      flex-wrap: wrap;
    }
    .suggestion .btn {
      margin-left: auto;
    }
    .meta-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
  `,
})
export class MessageComposerDialogComponent {
  private readonly data = inject<MessageComposerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly store = inject(DataStore);
  private readonly followUps = inject(FollowUpService);
  private readonly toast = inject(ToastService);
  private readonly clipboard = inject(Clipboard);
  private readonly clock = inject(ClockService);

  /** Profile variables come from "Meu perfil" and are not edited per message. */
  protected readonly variableKeys = TEMPLATE_VARIABLES.filter((key) => !PROFILE_KEYS.has(key));
  protected readonly variableLabels = VARIABLE_LABELS;
  protected readonly limit = LINKEDIN_CONNECTION_LIMIT;
  protected readonly categoryOptions = TEMPLATE_CATEGORY_OPTIONS;

  private readonly preset = this.data.templateId
    ? this.store.templates().find((t) => t.id === this.data.templateId)
    : undefined;

  protected readonly language = signal<TemplateLanguage>(
    this.preset?.language ?? this.store.settings().templateLanguage,
  );
  protected readonly templateId = signal<ID | null>(this.preset?.id ?? null);
  protected readonly contactId = signal<ID | null>(this.data.contactId ?? null);
  protected readonly applicationId = signal<ID | null>(this.data.applicationId ?? null);
  protected readonly overrides = signal<TemplateVariables>({});
  protected readonly draft = signal('');
  protected readonly edited = signal(false);
  /**
   * Follow the suggested template while the person has not chosen one: no
   * template or category came from the caller and none was picked by hand.
   */
  private readonly followSuggestion = signal(!this.data.templateId && !this.data.category);

  /** Which message fits where the process and the conversation stand. */
  protected readonly suggestion = computed(() =>
    suggestMessage(
      this.store.state(),
      { applicationId: this.applicationId(), contactId: this.contactId() },
      this.clock.today(),
    ),
  );

  protected readonly templatesByCategory = computed(() => {
    const groups = new Map<TemplateCategory, MessageTemplate[]>();
    for (const template of this.store.templates()) {
      if (template.language !== this.language()) continue;
      const list = groups.get(template.category) ?? [];
      list.push(template);
      groups.set(template.category, list);
    }
    return TEMPLATE_CATEGORY_OPTIONS.filter((c) => groups.has(c.value)).map((c) => ({
      label: c.label,
      templates: groups.get(c.value) ?? [],
    }));
  });

  protected readonly template = computed(
    () => this.store.templates().find((t) => t.id === this.templateId()) ?? null,
  );
  protected readonly isLinkedInInvite = computed(
    () => this.template()?.category === 'linkedin_connection',
  );
  /** The suggested category has a template in the current language. */
  protected readonly suggestionAvailable = computed(() => {
    const category = this.suggestion()?.category;
    return (
      !!category &&
      this.store.templates().some((t) => t.category === category && t.language === this.language())
    );
  });
  protected readonly usingSuggestion = computed(
    () => this.template()?.category === this.suggestion()?.category,
  );

  protected readonly contacts = computed(() =>
    [...this.store.contacts()].sort((a, b) => a.fullName.localeCompare(b.fullName)),
  );
  protected readonly applicationOptions = computed(() =>
    this.store
      .applications()
      .filter((a) => !a.archived || a.id === this.applicationId())
      .map((a) => ({ id: a.id, label: `${this.store.companyName(a.companyId)} — ${a.jobTitle}` })),
  );

  /** Values derived from the selected contact/application/settings. */
  protected readonly autoVariables = computed<TemplateVariables>(() => {
    const contact = this.contactId()
      ? this.store.contactsById().get(this.contactId() as ID)
      : undefined;
    const app = this.applicationId()
      ? this.store.applicationsById().get(this.applicationId() as ID)
      : undefined;
    const settings = this.store.settings();
    return {
      ...profileVariables(settings.profile, this.language()),
      recruiterName: contact?.fullName.split(/\s+/)[0] ?? '',
      companyName: this.store.companyName(app?.companyId ?? contact?.companyId),
      jobTitle: app?.jobTitle ?? '',
      candidateName: settings.candidateName,
      applicationDate: formatApplicationDate(app?.appliedAt ?? null, this.language()),
      relevantSkills: relevantSkills(
        app?.techStack ?? [],
        settings.profile.skills,
        this.language(),
      ),
    };
  });

  protected readonly variables = computed<TemplateVariables>(() => ({
    ...this.autoVariables(),
    ...this.overrides(),
  }));

  /** The selected template uses data from "Meu perfil". */
  protected readonly usesProfile = computed(() =>
    extractVariables(this.template()?.body ?? '').some((name) => PROFILE_KEYS.has(name)),
  );
  protected readonly profileReady = computed(() =>
    isProfileReady(this.store.settings().profile, this.language()),
  );
  protected readonly languageLabel = computed(
    () => TEMPLATE_LANGUAGE_OPTIONS.find((o) => o.value === this.language())?.label ?? '',
  );
  protected readonly missing = computed(() => unresolvedVariables(this.draft()));
  protected readonly length = computed(() => this.draft().length);

  constructor() {
    if (!this.templateId()) {
      this.pickDefaultTemplate(this.data.category ?? this.suggestion()?.category);
    }

    // Choosing another contact or application updates the suggested template.
    effect(() => {
      const category = this.suggestion()?.category;
      untracked(() => {
        if (!category || !this.followSuggestion() || this.edited()) return;
        if (this.template()?.category !== category) this.pickDefaultTemplate(category);
      });
    });

    // Re-render when the template or variables change, unless the user edited the text manually.
    effect(() => {
      const template = this.template();
      const variables = this.variables();
      untracked(() => {
        if (this.edited()) return;
        this.draft.set(template ? renderTemplate(template.body, variables) : '');
      });
    });
  }

  private pickDefaultTemplate(category?: TemplateCategory): void {
    const pool = this.store.templates().filter((t) => t.language === this.language());
    const match = (category && pool.find((t) => t.category === category)) || pool[0];
    this.templateId.set(match?.id ?? null);
  }

  protected setLanguage(language: TemplateLanguage): void {
    if (language === this.language()) return;
    const category = this.template()?.category;
    this.language.set(language);
    this.edited.set(false);
    this.pickDefaultTemplate(category);
  }

  protected selectTemplate(id: string): void {
    this.followSuggestion.set(false);
    this.edited.set(false);
    this.templateId.set(id || null);
  }

  protected useSuggestion(): void {
    const category = this.suggestion()?.category;
    if (!category) return;
    this.followSuggestion.set(true);
    this.edited.set(false);
    this.pickDefaultTemplate(category);
  }

  protected setOverride(key: TemplateVariable, value: string): void {
    this.overrides.update((current) => ({ ...current, [key]: value }));
  }

  protected onDraftInput(value: string): void {
    this.edited.set(true);
    this.draft.set(value);
  }

  protected resetDraft(): void {
    this.edited.set(false);
    const template = this.template();
    this.draft.set(template ? renderTemplate(template.body, this.variables()) : '');
  }

  protected categoryLabel(category: TemplateCategory): string {
    return TEMPLATE_CATEGORY_META[category].label;
  }

  protected copy(register: boolean): void {
    const ok = this.clipboard.copy(this.draft());
    if (!ok) {
      this.toast.error('Não foi possível copiar. Selecione o texto e copie manualmente.');
      return;
    }
    if (!register) {
      this.toast.success('Mensagem copiada para a área de transferência.');
      return;
    }
    try {
      const category = this.template()?.category;
      this.followUps.recordInteraction({
        contactId: this.contactId(),
        applicationId: this.applicationId(),
        type: (category && CATEGORY_TO_INTERACTION[category]) || 'message_sent',
        date: this.clock.today(),
        notes: this.draft().slice(0, 2000),
        nextFollowUp: null,
      });
      this.toast.success('Mensagem copiada e interação registrada.');
      this.ref.close(true);
    } catch (error) {
      this.toast.fromError(error);
    }
  }

  protected placeholder(key: TemplateVariable): string {
    return `{{${key}}}`;
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value;
  }
}
