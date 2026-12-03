import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { CONTACT_TYPE_OPTIONS, RELATIONSHIP_OPTIONS } from '../../core/domain/catalog';
import {
  ContactInput,
  ContactType,
  ID,
  ISODate,
  RecruiterContact,
  RelationshipStatus,
} from '../../core/models';
import { ContactService } from '../../core/services/contact.service';
import { DataStore } from '../../core/services/data-store';
import { ToastService } from '../../core/services/toast.service';
import { FieldErrorComponent } from '../../shared/forms/field-error.component';
import { AppValidators } from '../../shared/forms/validators';

export interface ContactFormData {
  contact?: RecruiterContact;
  /** Links the new/edited contact to this application after saving. */
  linkToApplicationId?: ID;
  presetCompany?: string;
}

@Component({
  selector: 'app-contact-form-dialog',
  imports: [ReactiveFormsModule, LucideDynamicIcon, FieldErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form
      class="drawer"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
      aria-labelledby="contact-form-title"
    >
      <header class="dialog-header">
        <div>
          <h2 id="contact-form-title">{{ editing ? 'Editar contato' : 'Novo contato' }}</h2>
          <p>
            Recrutadores, gestores e indicações. Um contato pode participar de várias candidaturas.
          </p>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          (click)="ref.close()"
          aria-label="Fechar"
        >
          <svg lucideIcon="x"></svg>
        </button>
      </header>
      <div class="dialog-body">
        <section class="form-section">
          <h3 class="form-section-title"><svg lucideIcon="users"></svg>Identificação</h3>
          <div class="form-grid">
            <div class="field span-2">
              <label for="fullName">Nome completo<span class="required">*</span></label>
              <input
                id="fullName"
                class="input"
                formControlName="fullName"
                autocomplete="off"
                placeholder="Ex.: Rafael Moura"
              />
              <app-field-error [control]="form.controls.fullName" />
            </div>
            <div class="field">
              <label for="c-company">Empresa</label>
              <input
                id="c-company"
                class="input"
                formControlName="companyName"
                list="c-company-list"
                autocomplete="off"
              />
              <datalist id="c-company-list">
                @for (name of companyNames(); track name) {
                  <option [value]="name"></option>
                }
              </datalist>
            </div>
            <div class="field">
              <label for="c-title">Cargo do contato</label>
              <input
                id="c-title"
                class="input"
                formControlName="jobTitle"
                placeholder="Ex.: Technical Recruiter"
              />
            </div>
            <div class="field">
              <label for="c-type">Tipo de contato</label>
              <select id="c-type" class="select" formControlName="contactType">
                @for (option of typeOptions; track option.value) {
                  <option [value]="option.value">{{ option.label }}</option>
                }
              </select>
            </div>
            <div class="field">
              <label for="c-country">País</label>
              <input id="c-country" class="input" formControlName="country" list="c-country-list" />
              <datalist id="c-country-list">
                @for (country of countries(); track country) {
                  <option [value]="country"></option>
                }
              </datalist>
            </div>
          </div>
        </section>

        <section class="form-section">
          <h3 class="form-section-title"><svg lucideIcon="link"></svg>Canais de contato</h3>
          <div class="form-grid">
            <div class="field span-2">
              <label for="c-linkedin">LinkedIn</label>
              <input
                id="c-linkedin"
                class="input"
                formControlName="linkedinUrl"
                type="url"
                inputmode="url"
                placeholder="https://www.linkedin.com/in/..."
              />
              <app-field-error [control]="form.controls.linkedinUrl" />
            </div>
            <div class="field">
              <label for="c-email">E-mail</label>
              <input
                id="c-email"
                class="input"
                formControlName="email"
                type="email"
                inputmode="email"
              />
              <app-field-error [control]="form.controls.email" />
            </div>
            <div class="field">
              <label for="c-whatsapp">WhatsApp</label>
              <input
                id="c-whatsapp"
                class="input"
                formControlName="whatsapp"
                type="tel"
                inputmode="tel"
                placeholder="+55 11 99999-9999"
              />
              <app-field-error [control]="form.controls.whatsapp" />
            </div>
          </div>
        </section>

        <section class="form-section">
          <h3 class="form-section-title"><svg lucideIcon="calendar-clock"></svg>Acompanhamento</h3>
          <div class="form-grid">
            <div class="field span-2">
              <label for="c-rel">Status do relacionamento</label>
              <select id="c-rel" class="select" formControlName="relationshipStatus">
                @for (option of relationshipOptions; track option.value) {
                  <option [value]="option.value">{{ option.label }}</option>
                }
              </select>
              <span class="hint">Atualizado automaticamente ao registrar interações.</span>
            </div>
            <div class="field">
              <label for="c-first">Data do primeiro contato</label>
              <input id="c-first" class="input" type="date" formControlName="firstContactAt" />
            </div>
            <div class="field">
              <label for="c-last">Data da última interação</label>
              <input id="c-last" class="input" type="date" formControlName="lastInteractionAt" />
            </div>
            <div class="field span-2">
              <label for="c-notes">Observações</label>
              <textarea id="c-notes" class="textarea" formControlName="notes" rows="4"></textarea>
            </div>
          </div>
        </section>
      </div>
      <footer class="dialog-footer">
        <span class="spacer"></span>
        <button type="button" class="btn" (click)="ref.close()">Cancelar</button>
        <button type="submit" class="btn btn-primary">
          <svg lucideIcon="check"></svg>{{ editing ? 'Salvar alterações' : 'Adicionar contato' }}
        </button>
      </footer>
    </form>
  `,
})
export class ContactFormDialogComponent {
  private readonly data = inject<ContactFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<RecruiterContact>>(DialogRef);
  private readonly contacts = inject(ContactService);
  private readonly store = inject(DataStore);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly typeOptions = CONTACT_TYPE_OPTIONS;
  protected readonly relationshipOptions = RELATIONSHIP_OPTIONS;
  protected readonly companyNames = this.store.companyNames;
  protected readonly countries = this.store.countries;
  protected readonly editing = !!this.data.contact;

  private readonly initial: ContactInput = this.data.contact
    ? this.contacts.toInput(this.data.contact)
    : {
        fullName: '',
        companyName: this.data.presetCompany ?? '',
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

  protected readonly form = this.fb.group({
    fullName: [
      this.initial.fullName,
      [Validators.required, AppValidators.notBlank(), Validators.maxLength(200)],
    ],
    companyName: [this.initial.companyName, [Validators.maxLength(200)]],
    jobTitle: [this.initial.jobTitle, [Validators.maxLength(200)]],
    contactType: [this.initial.contactType as ContactType],
    linkedinUrl: [this.initial.linkedinUrl, [AppValidators.url()]],
    email: [this.initial.email, [AppValidators.email()]],
    whatsapp: [this.initial.whatsapp, [AppValidators.phone()]],
    country: [this.initial.country, [Validators.maxLength(100)]],
    notes: [this.initial.notes],
    firstContactAt: this.fb.control<ISODate | null>(this.initial.firstContactAt, [
      AppValidators.isoDate(),
    ]),
    lastInteractionAt: this.fb.control<ISODate | null>(this.initial.lastInteractionAt, [
      AppValidators.isoDate(),
    ]),
    relationshipStatus: [this.initial.relationshipStatus as RelationshipStatus],
  });

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.toast.error('Revise os campos destacados.');
      return;
    }
    const value = this.form.getRawValue();
    try {
      const saved = this.contacts.save(
        {
          ...value,
          firstContactAt: value.firstContactAt || null,
          lastInteractionAt: value.lastInteractionAt || null,
        },
        this.data.contact?.id,
        this.data.linkToApplicationId,
      );
      this.toast.success(this.editing ? 'Contato atualizado.' : 'Contato adicionado.');
      this.ref.close(saved);
    } catch (error) {
      this.toast.fromError(error);
    }
  }
}
