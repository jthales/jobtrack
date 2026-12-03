import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { STATUS_META } from '../core/domain/catalog';
import {
  Application,
  ApplicationInput,
  ApplicationStatus,
  FollowUp,
  ID,
  Interaction,
  InteractionType,
  RecruiterContact,
  TemplateCategory,
  TimelineEvent,
} from '../core/models';
import { ApplicationService } from '../core/services/application.service';
import { ContactService } from '../core/services/contact.service';
import { DataStore } from '../core/services/data-store';
import { FollowUpService } from '../core/services/follow-up.service';
import { ToastService } from '../core/services/toast.service';
import { DialogService } from '../shared/dialog/dialog.service';
import {
  ApplicationFormData,
  ApplicationFormDialogComponent,
} from './applications/application-form.dialog';
import {
  LinkContactData,
  LinkContactDialogComponent,
  LinkContactResult,
} from './applications/link-contact.dialog';
import { RejectionDialogComponent, RejectionDialogData } from './applications/rejection.dialog';
import {
  TimelineEventDialogComponent,
  TimelineEventDialogData,
} from './applications/timeline-event.dialog';
import { ContactFormData, ContactFormDialogComponent } from './contacts/contact-form.dialog';
import {
  CompleteFollowUpData,
  CompleteFollowUpDialogComponent,
} from './follow-ups/complete-follow-up.dialog';
import { FollowUpFormData, FollowUpFormDialogComponent } from './follow-ups/follow-up-form.dialog';
import { InteractionDialogComponent, InteractionDialogData } from './follow-ups/interaction.dialog';
import {
  MessageComposerData,
  MessageComposerDialogComponent,
} from './templates/message-composer.dialog';

/**
 * High-level user flows (open dialog → run domain operation → feedback).
 * Shared by the layout and every page so behaviour stays consistent.
 */
@Injectable({ providedIn: 'root' })
export class ActionsService {
  private readonly dialogs = inject(DialogService);
  private readonly applications = inject(ApplicationService);
  private readonly contacts = inject(ContactService);
  private readonly followUps = inject(FollowUpService);
  private readonly store = inject(DataStore);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  // ---- Applications -------------------------------------------------------

  async newApplication(preset?: Partial<ApplicationInput>): Promise<Application | undefined> {
    const saved = await this.dialogs.openForResult<Application, ApplicationFormData>(
      ApplicationFormDialogComponent,
      {
        data: { preset },
        variant: 'drawer',
      },
    );
    if (saved?.status === 'rejected') void this.recordRejection(saved.id);
    return saved;
  }

  async editApplication(application: Application): Promise<Application | undefined> {
    const saved = await this.dialogs.openForResult<Application, ApplicationFormData>(
      ApplicationFormDialogComponent,
      {
        data: { application },
        variant: 'drawer',
      },
    );
    if (saved?.status === 'rejected' && application.status !== 'rejected') {
      void this.recordRejection(saved.id);
    }
    return saved;
  }

  /**
   * Single entry point to move an application between stages (Kanban, menus,
   * detail page): undo toast, correction notice and the rejection follow-up.
   */
  moveStatus(application: Application, status: ApplicationStatus): void {
    if (application.status === status) return;
    const snapshot = this.store.state();
    const label = STATUS_META[status].label;
    try {
      const result = this.applications.changeStatus(application.id, status);
      const message =
        result === 'rewound'
          ? `Etapa corrigida para "${label}". Os avanços desfeitos saíram do histórico.`
          : `"${application.jobTitle}" movida para "${label}".`;
      this.toast.success(message, {
        label: 'Desfazer',
        run: () => this.store.replaceAll(snapshot),
      });
      if (status === 'rejected') void this.recordRejection(application.id);
    } catch (error) {
      this.toast.fromError(error);
    }
  }

  /** "Por que não seguiu?" — reasons, company feedback and own analysis of a rejection. */
  recordRejection(applicationId: ID): Promise<boolean | undefined> {
    return this.dialogs.openForResult<boolean, RejectionDialogData>(RejectionDialogComponent, {
      data: { applicationId },
      width: '680px',
    });
  }

  duplicateApplication(application: Application): void {
    try {
      const copy = this.applications.duplicate(application.id);
      this.toast.success('Candidatura duplicada como "Vaga salva".', {
        label: 'Abrir',
        run: () => void this.router.navigate(['/applications', copy.id]),
      });
    } catch (error) {
      this.toast.fromError(error);
    }
  }

  toggleArchive(application: Application): void {
    const archived = !application.archived;
    this.applications.setArchived(application.id, archived);
    this.toast.success(archived ? 'Candidatura arquivada.' : 'Candidatura restaurada.', {
      label: 'Desfazer',
      run: () => this.applications.setArchived(application.id, !archived),
    });
  }

  async deleteApplication(application: Application): Promise<boolean> {
    const company = this.store.companyName(application.companyId);
    const confirmed = await this.dialogs.confirm({
      title: 'Excluir candidatura?',
      message: `"${application.jobTitle}" na ${company} será excluída junto com sua timeline. Interações com contatos continuam no histórico de cada contato.\n\nPrefira arquivar se quiser manter o histórico.`,
      confirmLabel: 'Excluir',
      tone: 'danger',
    });
    if (!confirmed) return false;
    const snapshot = this.store.state();
    this.applications.remove(application.id);
    this.toast.success('Candidatura excluída.', {
      label: 'Desfazer',
      run: () => this.store.replaceAll(snapshot),
    });
    return true;
  }

  // ---- Contacts -----------------------------------------------------------

  newContact(
    options: { linkToApplicationId?: ID; presetCompany?: string } = {},
  ): Promise<RecruiterContact | undefined> {
    return this.dialogs.openForResult<RecruiterContact, ContactFormData>(
      ContactFormDialogComponent,
      {
        data: options,
        variant: 'drawer',
        width: '600px',
      },
    );
  }

  editContact(contact: RecruiterContact): Promise<RecruiterContact | undefined> {
    return this.dialogs.openForResult<RecruiterContact, ContactFormData>(
      ContactFormDialogComponent,
      {
        data: { contact },
        variant: 'drawer',
        width: '600px',
      },
    );
  }

  async deleteContact(contact: RecruiterContact): Promise<boolean> {
    const confirmed = await this.dialogs.confirm({
      title: 'Excluir contato?',
      message: `${contact.fullName} será removido de todas as candidaturas. Interações ligadas a candidaturas permanecem na timeline delas.`,
      confirmLabel: 'Excluir',
      tone: 'danger',
    });
    if (!confirmed) return false;
    const snapshot = this.store.state();
    this.contacts.remove(contact.id);
    this.toast.success('Contato excluído.', {
      label: 'Desfazer',
      run: () => this.store.replaceAll(snapshot),
    });
    return true;
  }

  async linkContacts(application: Application): Promise<void> {
    const result = await this.dialogs.openForResult<LinkContactResult, LinkContactData>(
      LinkContactDialogComponent,
      {
        data: { applicationId: application.id },
        width: '560px',
      },
    );
    if (result?.action === 'create') {
      await this.newContact({
        linkToApplicationId: application.id,
        presetCompany: this.store.companyName(application.companyId),
      });
    }
  }

  async unlinkContact(application: Application, contact: RecruiterContact): Promise<void> {
    this.applications.unlinkContact(application.id, contact.id);
    this.toast.success(`${contact.fullName} desvinculado da candidatura.`, {
      label: 'Desfazer',
      run: () => this.applications.linkContact(application.id, contact.id),
    });
  }

  // ---- Interactions & follow-ups -----------------------------------------

  recordInteraction(
    context: { contactId?: ID | null; applicationId?: ID | null; type?: InteractionType } = {},
  ) {
    return this.dialogs.openForResult<Interaction, InteractionDialogData>(
      InteractionDialogComponent,
      {
        data: context,
        width: '600px',
      },
    );
  }

  editInteraction(interaction: Interaction) {
    return this.dialogs.openForResult<Interaction, InteractionDialogData>(
      InteractionDialogComponent,
      {
        data: { interaction },
        width: '600px',
      },
    );
  }

  async deleteInteraction(interaction: Interaction): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: 'Excluir interação?',
      message: 'A interação será removida do histórico do contato e da candidatura.',
      confirmLabel: 'Excluir',
      tone: 'danger',
    });
    if (!confirmed) return;
    const snapshot = this.store.state();
    this.followUps.removeInteraction(interaction.id);
    this.toast.success('Interação excluída.', {
      label: 'Desfazer',
      run: () => this.store.replaceAll(snapshot),
    });
  }

  scheduleFollowUp(context: { contactId?: ID | null; applicationId?: ID | null } = {}) {
    return this.dialogs.openForResult<FollowUp, FollowUpFormData>(FollowUpFormDialogComponent, {
      data: context,
      width: '560px',
    });
  }

  editFollowUp(followUp: FollowUp) {
    return this.dialogs.openForResult<FollowUp, FollowUpFormData>(FollowUpFormDialogComponent, {
      data: { followUp },
      width: '560px',
    });
  }

  completeFollowUp(followUp: FollowUp) {
    return this.dialogs.openForResult<boolean, CompleteFollowUpData>(
      CompleteFollowUpDialogComponent,
      {
        data: { followUpId: followUp.id },
        width: '560px',
      },
    );
  }

  reopenFollowUp(followUp: FollowUp): void {
    this.followUps.reopen(followUp.id);
    this.toast.info('Follow-up reaberto.');
  }

  async deleteFollowUp(followUp: FollowUp): Promise<void> {
    const snapshot = this.store.state();
    this.followUps.remove(followUp.id);
    this.toast.success('Follow-up removido.', {
      label: 'Desfazer',
      run: () => this.store.replaceAll(snapshot),
    });
  }

  // ---- Timeline -----------------------------------------------------------

  addTimelineEvent(applicationId: ID, kind: 'manual' | 'interview' = 'interview') {
    return this.dialogs.openForResult<boolean, TimelineEventDialogData>(
      TimelineEventDialogComponent,
      {
        data: { applicationId, kind },
        width: '600px',
      },
    );
  }

  editTimelineEvent(event: TimelineEvent) {
    return this.dialogs.openForResult<boolean, TimelineEventDialogData>(
      TimelineEventDialogComponent,
      {
        data: { applicationId: event.applicationId, event },
        width: '600px',
      },
    );
  }

  async deleteTimelineEvent(event: TimelineEvent): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: 'Excluir evento?',
      message: `"${event.title}" será removido da timeline.`,
      confirmLabel: 'Excluir',
      tone: 'danger',
    });
    if (!confirmed) return;
    this.applications.deleteEvent(event.id);
    this.toast.success('Evento removido.');
  }

  // ---- Messages -----------------------------------------------------------

  composeMessage(
    context: {
      contactId?: ID | null;
      applicationId?: ID | null;
      category?: TemplateCategory;
      templateId?: ID;
    } = {},
  ) {
    return this.dialogs.openForResult<boolean, MessageComposerData>(
      MessageComposerDialogComponent,
      {
        data: context,
        width: '860px',
      },
    );
  }
}
