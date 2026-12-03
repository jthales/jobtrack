import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  CONTACT_TYPE_OPTIONS,
  CONTRACT_TYPE_OPTIONS,
  labelOf,
  OUTREACH_META,
  OUTREACH_OPTIONS,
  PLATFORM_OPTIONS,
  PROCESS_CYCLE,
  PRIORITY_OPTIONS,
  SENIORITY_OPTIONS,
  STATUS_LIST,
  WORK_MODEL_OPTIONS,
} from '../../core/domain/catalog';
import {
  Application,
  ApplicationContactDraft,
  ApplicationInput,
  ApplicationStatus,
  COMMON_CURRENCIES,
  ContactType,
  ContractType,
  ID,
  ISODate,
  OutreachStatus,
  Platform,
  Priority,
  SeniorityLevel,
  WorkModel,
} from '../../core/models';
import { ApplicationService } from '../../core/services/application.service';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { ToastService } from '../../core/services/toast.service';
import { normalizeText, parseTags } from '../../core/utils/text.utils';
import { FieldErrorComponent } from '../../shared/forms/field-error.component';
import { AppValidators } from '../../shared/forms/validators';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { FollowUpPickerComponent } from '../../shared/ui/follow-up-picker.component';

interface ContactOption {
  id: ID;
  label: string;
}

export interface ApplicationFormData {
  application?: Application;
  preset?: Partial<ApplicationInput>;
}

type SectionId = 'job' | 'contract' | 'application' | 'contacts' | 'tracking';

interface Section {
  id: SectionId;
  label: string;
  icon: string;
  controls: string[];
}

const SECTIONS: Section[] = [
  {
    id: 'job',
    label: 'Vaga',
    icon: 'briefcase-business',
    controls: ['companyName', 'jobTitle', 'jobUrl', 'seniority', 'techStack', 'description'],
  },
  {
    id: 'contract',
    label: 'Local e contrato',
    icon: 'globe',
    controls: [
      'location',
      'country',
      'workModel',
      'contractType',
      'salaryMin',
      'salaryMax',
      'currencyChoice',
      'currencyOther',
    ],
  },
  {
    id: 'application',
    label: 'Candidatura',
    icon: 'send',
    controls: [
      'appliedAt',
      'platform',
      'platformOther',
      'trackingUrl',
      'status',
      'resumeVersion',
      'priority',
    ],
  },
  {
    id: 'contacts',
    label: 'Contatos',
    icon: 'users',
    controls: ['contacts'],
  },
  {
    id: 'tracking',
    label: 'Acompanhamento',
    icon: 'calendar-clock',
    controls: ['lastInteractionAt', 'nextFollowUpAt', 'notes'],
  },
];

@Component({
  selector: 'app-application-form-dialog',
  imports: [
    ReactiveFormsModule,
    LucideDynamicIcon,
    FieldErrorComponent,
    FollowUpPickerComponent,
    AvatarComponent,
    EmptyStateComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './application-form.dialog.html',
  styles: `
    .segmented {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .tab-error {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--danger);
    }
    .tags-preview {
      margin-top: 2px;
    }
    .contact-rows {
      list-style: none;
      margin: 14px 0 0;
      padding: 0;
      display: grid;
      gap: 10px;
    }
    .contact-row {
      position: relative;
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(180px, 230px);
      gap: 12px 16px;
      align-items: start;
      padding: 14px 48px 14px 14px;
      border: 1px solid var(--border);
      border-radius: var(--radius);
      background: var(--surface-2);
    }
    @media (max-width: 640px) {
      .contact-row {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    .contact-row .remove {
      position: absolute;
      top: 8px;
      right: 8px;
    }
    .contact-existing {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      padding-top: 4px;
    }
    .contact-existing div {
      display: grid;
      min-width: 0;
    }
    .contact-add {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 14px;
    }
    .contact-add .select {
      width: auto;
      min-width: 220px;
      flex: 1 1 220px;
    }
  `,
})
export class ApplicationFormDialogComponent {
  private readonly data = inject<ApplicationFormData>(DIALOG_DATA);
  private readonly ref = inject<DialogRef<Application>>(DialogRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly applications = inject(ApplicationService);
  private readonly store = inject(DataStore);
  private readonly toast = inject(ToastService);
  private readonly clock = inject(ClockService);
  private readonly injector = inject(Injector);

  protected readonly sections = SECTIONS;
  protected readonly statusOptions = STATUS_LIST;
  protected readonly platformOptions = PLATFORM_OPTIONS;
  protected readonly workModelOptions = WORK_MODEL_OPTIONS;
  protected readonly contractOptions = CONTRACT_TYPE_OPTIONS;
  protected readonly seniorityOptions = SENIORITY_OPTIONS;
  protected readonly priorityOptions = PRIORITY_OPTIONS;
  protected readonly currencies = COMMON_CURRENCIES;
  protected readonly companyNames = this.store.companyNames;
  protected readonly countries = this.store.countries;
  protected readonly contactTypeOptions = CONTACT_TYPE_OPTIONS;
  protected readonly outreachOptions = OUTREACH_OPTIONS;
  protected readonly outreachMeta = OUTREACH_META;
  protected readonly cycleLabel = PROCESS_CYCLE.map((step) => step.label).join(' → ');

  protected readonly editing = !!this.data.application;
  protected readonly active = signal<SectionId>('job');
  protected readonly submitted = signal(false);

  private readonly initial: ApplicationInput = this.data.application
    ? this.applications.toInput(this.data.application)
    : {
        companyName: '',
        jobTitle: '',
        jobUrl: '',
        description: '',
        location: '',
        country: '',
        workModel: 'remote',
        contractType: 'clt',
        salaryMin: null,
        salaryMax: null,
        currency: this.store.settings().defaultCurrency,
        techStack: [],
        seniority: 'senior',
        appliedAt: this.clock.today(),
        platform: 'linkedin',
        platformOther: '',
        trackingUrl: '',
        status: 'applied',
        resumeVersion: '',
        notes: '',
        priority: 'medium',
        lastInteractionAt: null,
        nextFollowUpAt: null,
        ...this.data.preset,
      };

  /** People already linked to the application being edited, with their outreach status. */
  private readonly initialContacts: ApplicationContactDraft[] = this.data.application
    ? this.store
        .links()
        .filter((link) => link.applicationId === this.data.application?.id)
        .flatMap((link) => {
          const contact = this.store.contactsById().get(link.contactId);
          return contact
            ? [
                {
                  contactId: contact.id,
                  fullName: contact.fullName,
                  contactType: contact.contactType,
                  linkedinUrl: contact.linkedinUrl,
                  outreachStatus: link.outreachStatus,
                },
              ]
            : [];
        })
    : [];

  private readonly knownCurrency = (COMMON_CURRENCIES as readonly string[]).includes(
    this.initial.currency,
  );

  protected readonly form = this.fb.group(
    {
      companyName: [
        this.initial.companyName,
        [Validators.required, AppValidators.notBlank(), Validators.maxLength(200)],
      ],
      jobTitle: [
        this.initial.jobTitle,
        [Validators.required, AppValidators.notBlank(), Validators.maxLength(300)],
      ],
      jobUrl: [this.initial.jobUrl, [AppValidators.url()]],
      seniority: [this.initial.seniority as SeniorityLevel],
      techStack: [this.initial.techStack.join(', ')],
      description: [this.initial.description, [Validators.maxLength(20000)]],
      location: [this.initial.location, [Validators.maxLength(200)]],
      country: [this.initial.country, [Validators.maxLength(100)]],
      workModel: [this.initial.workModel as WorkModel],
      contractType: [this.initial.contractType as ContractType],
      salaryMin: this.fb.control<number | null>(this.initial.salaryMin, [Validators.min(0)]),
      salaryMax: this.fb.control<number | null>(this.initial.salaryMax, [Validators.min(0)]),
      currencyChoice: [this.knownCurrency ? this.initial.currency : 'OTHER'],
      currencyOther: [this.knownCurrency ? '' : this.initial.currency, [Validators.maxLength(10)]],
      appliedAt: this.fb.control<ISODate | null>(this.initial.appliedAt, [AppValidators.isoDate()]),
      platform: [this.initial.platform as Platform],
      platformOther: [this.initial.platformOther, [Validators.maxLength(100)]],
      trackingUrl: [this.initial.trackingUrl, [AppValidators.url()]],
      status: [this.initial.status as ApplicationStatus],
      resumeVersion: [this.initial.resumeVersion, [Validators.maxLength(200)]],
      priority: [this.initial.priority as Priority],
      lastInteractionAt: this.fb.control<ISODate | null>(this.initial.lastInteractionAt, [
        AppValidators.isoDate(),
      ]),
      nextFollowUpAt: this.fb.control<ISODate | null>(this.initial.nextFollowUpAt),
      notes: [this.initial.notes, [Validators.maxLength(20000)]],
      contacts: this.fb.array(this.initialContacts.map((draft) => this.contactGroup(draft))),
    },
    { validators: [AppValidators.range('salaryMin', 'salaryMax')] },
  );

  protected readonly activeIndex = computed(() =>
    SECTIONS.findIndex((s) => s.id === this.active()),
  );
  protected readonly title = computed(() =>
    this.editing ? 'Editar candidatura' : 'Nova candidatura',
  );

  protected get contactRows() {
    return this.form.controls.contacts.controls;
  }

  private contactGroup(draft: ApplicationContactDraft) {
    return this.fb.group({
      contactId: this.fb.control<ID | null>(draft.contactId),
      fullName: [
        draft.fullName,
        [Validators.required, AppValidators.notBlank(), Validators.maxLength(200)],
      ],
      contactType: [draft.contactType as ContactType],
      linkedinUrl: [draft.linkedinUrl, [AppValidators.url()]],
      outreachStatus: [draft.outreachStatus as OutreachStatus],
    });
  }

  /** Registered contacts not in the list yet; people from the same company first. */
  protected availableContacts(): { sameCompany: ContactOption[]; others: ContactOption[] } {
    const used = new Set(this.contactRows.map((row) => row.controls.contactId.value));
    const company = normalizeText(this.form.controls.companyName.value);
    const companies = this.store.companiesById();
    const sameCompany: ContactOption[] = [];
    const others: ContactOption[] = [];
    const sorted = [...this.store.contacts()].sort((a, b) => a.fullName.localeCompare(b.fullName));
    for (const contact of sorted) {
      if (used.has(contact.id)) continue;
      const companyName = contact.companyId ? (companies.get(contact.companyId)?.name ?? '') : '';
      const option = {
        id: contact.id,
        label: companyName ? `${contact.fullName} — ${companyName}` : contact.fullName,
      };
      if (company && normalizeText(companyName) === company) sameCompany.push(option);
      else others.push(option);
    }
    return { sameCompany, others };
  }

  protected contactTypeLabel(type: ContactType): string {
    return labelOf(CONTACT_TYPE_OPTIONS, type);
  }

  protected addNewContact(): void {
    const contacts = this.form.controls.contacts;
    contacts.push(
      this.contactGroup({
        contactId: null,
        fullName: '',
        contactType: 'recruiter',
        linkedinUrl: '',
        outreachStatus: 'to_contact',
      }),
    );
    contacts.markAsDirty();
    const index = contacts.length - 1;
    afterNextRender(() => document.getElementById(`c-name-${index}`)?.focus(), {
      injector: this.injector,
    });
  }

  protected addExistingContact(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const contact = this.store.contactsById().get(select.value);
    select.value = '';
    if (!contact) return;
    this.form.controls.contacts.push(
      this.contactGroup({
        contactId: contact.id,
        fullName: contact.fullName,
        contactType: contact.contactType,
        linkedinUrl: contact.linkedinUrl,
        outreachStatus: 'to_contact',
      }),
    );
    this.form.controls.contacts.markAsDirty();
  }

  protected removeContact(index: number): void {
    this.form.controls.contacts.removeAt(index);
    this.form.controls.contacts.markAsDirty();
  }

  protected sectionHasError(section: Section): boolean {
    if (!this.submitted()) return false;
    if (section.id === 'contract' && this.form.hasError('range')) return true;
    return section.controls.some((name) => this.form.get(name)?.invalid);
  }

  protected tags(): string[] {
    return parseTags(this.form.controls.techStack.value);
  }

  protected cancel(): void {
    this.ref.close();
  }

  protected save(): void {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      const firstInvalid = this.sections.find((section) => this.sectionHasError(section));
      if (firstInvalid) this.active.set(firstInvalid.id);
      this.toast.error('Revise os campos destacados antes de salvar.');
      return;
    }

    const value = this.form.getRawValue();
    const currency =
      value.currencyChoice === 'OTHER'
        ? value.currencyOther.trim().toUpperCase() || 'BRL'
        : value.currencyChoice;
    const input: ApplicationInput = {
      companyName: value.companyName,
      jobTitle: value.jobTitle,
      jobUrl: value.jobUrl,
      description: value.description,
      location: value.location,
      country: value.country,
      workModel: value.workModel,
      contractType: value.contractType,
      salaryMin: value.salaryMin,
      salaryMax: value.salaryMax,
      currency,
      techStack: parseTags(value.techStack),
      seniority: value.seniority,
      appliedAt: value.appliedAt || null,
      platform: value.platform,
      platformOther: value.platformOther,
      trackingUrl: value.trackingUrl,
      status: value.status,
      resumeVersion: value.resumeVersion,
      notes: value.notes,
      priority: value.priority,
      lastInteractionAt: value.lastInteractionAt || null,
      nextFollowUpAt: value.nextFollowUpAt || null,
    };

    const contacts: ApplicationContactDraft[] = value.contacts.map((row) => ({
      contactId: row.contactId,
      fullName: row.fullName,
      contactType: row.contactType,
      linkedinUrl: row.linkedinUrl,
      outreachStatus: row.outreachStatus,
    }));

    try {
      const saved = this.applications.save(input, this.data.application?.id, contacts);
      this.toast.success(this.editing ? 'Candidatura atualizada.' : 'Candidatura cadastrada.');
      this.ref.close(saved);
    } catch (error) {
      this.toast.fromError(error);
    }
  }
}
