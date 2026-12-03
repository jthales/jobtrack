import { Clipboard } from '@angular/cdk/clipboard';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  FEEDBACK_STATUS_META,
  labelOf,
  REJECTION_REASON_OPTIONS,
  stageLabel,
} from '../../core/domain/catalog';
import { analyzeRejections, buildRejectionReport } from '../../core/domain/rejection.ops';
import { ApplicationStatus, ID, RejectionReason } from '../../core/models';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { ToastService } from '../../core/services/toast.service';
import { downloadFile } from '../../core/utils/download.utils';
import { AppDatePipe } from '../../shared/pipes/date.pipes';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { KpiCardComponent } from '../../shared/ui/kpi-card.component';
import { SkeletonComponent } from '../../shared/ui/skeleton.component';
import { ActionsService } from '../actions.service';

/** Rejection analysis: where processes stop, why, and a report to analyse with an AI. */
@Component({
  selector: 'app-rejections-page',
  imports: [
    RouterLink,
    LucideDynamicIcon,
    KpiCardComponent,
    EmptyStateComponent,
    SkeletonComponent,
    AppDatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './rejections.page.html',
  styleUrl: './rejections.page.scss',
})
export class RejectionsPage {
  protected readonly store = inject(DataStore);
  private readonly actions = inject(ActionsService);
  private readonly clock = inject(ClockService);
  private readonly clipboard = inject(Clipboard);
  private readonly toast = inject(ToastService);

  protected readonly feedbackMeta = FEEDBACK_STATUS_META;

  protected readonly analysis = computed(() => analyzeRejections(this.store.state()));
  protected readonly maxStage = computed(() =>
    Math.max(1, ...this.analysis().byStage.map((row) => row.count)),
  );
  protected readonly maxReason = computed(() =>
    Math.max(1, ...this.analysis().byReason.map((row) => row.count)),
  );

  protected readonly hideCompanies = signal(false);
  protected readonly includeAdvanced = signal(true);
  protected readonly report = computed(() =>
    buildRejectionReport(
      this.store.state(),
      { hideCompanies: this.hideCompanies(), includeAdvanced: this.includeAdvanced() },
      this.clock.today(),
    ),
  );

  protected stage(status: ApplicationStatus | null): string {
    return status ? stageLabel(status) : 'Etapa não registrada';
  }

  protected reasonLabel(reason: RejectionReason): string {
    return labelOf(REJECTION_REASON_OPTIONS, reason);
  }

  protected percent(count: number, max: number): number {
    return Math.round((count / max) * 100);
  }

  protected hasContacts(applicationId: ID): boolean {
    return (this.store.contactsByApplication().get(applicationId)?.length ?? 0) > 0;
  }

  protected register(applicationId: ID): void {
    void this.actions.recordRejection(applicationId);
  }

  protected askFeedback(applicationId: ID): void {
    void this.actions.composeMessage({
      applicationId,
      contactId: this.store.contactsByApplication().get(applicationId)?.[0]?.id ?? null,
      category: 'status_inquiry',
    });
  }

  protected toggle(event: Event, target: 'hideCompanies' | 'includeAdvanced'): void {
    this[target].set((event.target as HTMLInputElement).checked);
  }

  protected copyReport(): void {
    if (this.clipboard.copy(this.report())) {
      this.toast.success('Relatório copiado. Cole no assistente de IA que você usa.');
    } else {
      this.toast.error('Não foi possível copiar. Selecione o texto e copie manualmente.');
    }
  }

  protected downloadReport(): void {
    downloadFile(
      `jobtrack-recusas-${this.clock.today()}.md`,
      this.report(),
      'text/markdown;charset=utf-8',
    );
  }
}
