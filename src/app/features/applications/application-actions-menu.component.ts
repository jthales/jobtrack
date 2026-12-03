import { CdkMenu, CdkMenuItem, CdkMenuItemRadio, CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { STATUS_LIST } from '../../core/domain/catalog';
import { Application, ApplicationStatus } from '../../core/models';
import { ActionsService } from '../actions.service';

/** "…" menu with every action available for an application (keyboard accessible). */
@Component({
  selector: 'app-application-actions-menu',
  imports: [CdkMenuTrigger, CdkMenu, CdkMenuItem, CdkMenuItemRadio, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="btn btn-ghost btn-icon btn-sm"
      [cdkMenuTriggerFor]="menu"
      [attr.aria-label]="'Ações para ' + application().jobTitle"
      (click)="$event.stopPropagation()"
      (mousedown)="$event.stopPropagation()"
    >
      <svg lucideIcon="ellipsis"></svg>
    </button>
    <ng-template #menu>
      <div class="menu" cdkMenu>
        <button type="button" class="menu-item" cdkMenuItem (cdkMenuItemTriggered)="open()">
          <svg lucideIcon="eye"></svg>Abrir detalhes
        </button>
        <button type="button" class="menu-item" cdkMenuItem (cdkMenuItemTriggered)="edit()">
          <svg lucideIcon="pencil"></svg>Editar
        </button>
        <button type="button" class="menu-item" cdkMenuItem [cdkMenuTriggerFor]="statusMenu">
          <svg lucideIcon="arrow-right-left"></svg>Mover para…<svg
            lucideIcon="chevron-right"
            style="margin-left: auto"
          ></svg>
        </button>
        <button type="button" class="menu-item" cdkMenuItem (cdkMenuItemTriggered)="interaction()">
          <svg lucideIcon="message-square-reply"></svg>Registrar interação
        </button>
        <button type="button" class="menu-item" cdkMenuItem (cdkMenuItemTriggered)="followUp()">
          <svg lucideIcon="calendar-plus"></svg>Agendar follow-up
        </button>
        <div class="menu-separator"></div>
        <button type="button" class="menu-item" cdkMenuItem (cdkMenuItemTriggered)="duplicate()">
          <svg lucideIcon="copy"></svg>Duplicar
        </button>
        <button type="button" class="menu-item" cdkMenuItem (cdkMenuItemTriggered)="archive()">
          <svg [lucideIcon]="application().archived ? 'archive-arrow-up' : 'archive'"></svg
          >{{ application().archived ? 'Restaurar do arquivo' : 'Arquivar' }}
        </button>
        <button
          type="button"
          class="menu-item danger"
          cdkMenuItem
          (cdkMenuItemTriggered)="remove()"
        >
          <svg lucideIcon="trash"></svg>Excluir
        </button>
      </div>
    </ng-template>
    <ng-template #statusMenu>
      <div class="menu" cdkMenu>
        @for (status of statuses; track status.value) {
          <button
            type="button"
            class="menu-item"
            cdkMenuItemRadio
            [cdkMenuItemChecked]="application().status === status.value"
            (cdkMenuItemTriggered)="move(status.value)"
          >
            <span
              style="width: 8px; height: 8px; border-radius: 50%"
              [style.background]="status.color"
            ></span
            >{{ status.label }}
          </button>
        }
      </div>
    </ng-template>
  `,
  host: { style: 'display: inline-flex' },
})
export class ApplicationActionsMenuComponent {
  readonly application = input.required<Application>();

  private readonly actions = inject(ActionsService);
  private readonly router = inject(Router);
  protected readonly statuses = STATUS_LIST;

  protected open(): void {
    void this.router.navigate(['/applications', this.application().id]);
  }

  protected edit(): void {
    void this.actions.editApplication(this.application());
  }

  protected move(status: ApplicationStatus): void {
    this.actions.moveStatus(this.application(), status);
  }

  protected interaction(): void {
    void this.actions.recordInteraction({ applicationId: this.application().id });
  }

  protected followUp(): void {
    void this.actions.scheduleFollowUp({ applicationId: this.application().id });
  }

  protected duplicate(): void {
    this.actions.duplicateApplication(this.application());
  }

  protected archive(): void {
    this.actions.toggleArchive(this.application());
  }

  protected remove(): void {
    void this.actions.deleteApplication(this.application());
  }
}
