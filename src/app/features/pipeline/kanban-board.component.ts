import {
  CdkDrag,
  CdkDragDrop,
  CdkDragPlaceholder,
  CdkDropList,
  CdkDropListGroup,
} from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { lastActivityDate, needsRecruiterContact } from '../../core/domain/application.ops';
import { isClosedStatus, PRIORITY_META, STATUS_LIST, StatusMeta } from '../../core/domain/catalog';
import { getFollowUpState } from '../../core/domain/follow-up.ops';
import { Application, ApplicationStatus } from '../../core/models';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { diffInDays } from '../../core/utils/date.utils';
import { AppDatePipe, RelativeDatePipe } from '../../shared/pipes/date.pipes';
import { PriorityIndicatorComponent } from '../../shared/ui/priority-indicator.component';
import { ActionsService } from '../actions.service';
import { ApplicationActionsMenuComponent } from '../applications/application-actions-menu.component';

interface Column {
  meta: StatusMeta;
  cards: Application[];
}

/** Pipeline with the 12 recruitment stages; cards can be dragged between columns. */
@Component({
  selector: 'app-kanban-board',
  imports: [
    CdkDropListGroup,
    CdkDropList,
    CdkDrag,
    CdkDragPlaceholder,
    LucideDynamicIcon,
    PriorityIndicatorComponent,
    ApplicationActionsMenuComponent,
    AppDatePipe,
    RelativeDatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kanban-board.component.html',
  styleUrl: './kanban-board.component.scss',
})
export class KanbanBoardComponent {
  readonly applications = input.required<Application[]>();
  /** Statuses to display (all when empty). */
  readonly statuses = input<ApplicationStatus[]>([]);

  protected readonly store = inject(DataStore);
  protected readonly clock = inject(ClockService);
  private readonly actions = inject(ActionsService);
  private readonly router = inject(Router);

  protected readonly columns = computed<Column[]>(() => {
    const visible = this.statuses();
    const groups = new Map<ApplicationStatus, Application[]>();
    for (const app of this.applications()) {
      const list = groups.get(app.status) ?? [];
      list.push(app);
      groups.set(app.status, list);
    }
    return STATUS_LIST.filter((meta) => !visible.length || visible.includes(meta.value)).map(
      (meta) => ({
        meta,
        cards: (groups.get(meta.value) ?? []).sort(
          (a, b) =>
            PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight ||
            b.updatedAt.localeCompare(a.updatedAt),
        ),
      }),
    );
  });

  protected contactsCount(app: Application): number {
    return this.store.contactsByApplication().get(app.id)?.length ?? 0;
  }

  protected needsContact(app: Application): boolean {
    return needsRecruiterContact(app, this.contactsCount(app));
  }

  protected nextFollowUp(app: Application): string | null {
    return this.store.nextFollowUpByApplication().get(app.id) ?? null;
  }

  protected followUpState(date: string) {
    return getFollowUpState({ dueDate: date, completedAt: null }, this.clock.today());
  }

  protected staleDays(app: Application): number {
    return isClosedStatus(app.status) ? 0 : diffInDays(lastActivityDate(app), this.clock.today());
  }

  protected isStale(app: Application): boolean {
    return this.staleDays(app) >= this.store.settings().staleThresholdDays;
  }

  protected open(app: Application): void {
    void this.router.navigate(['/applications', app.id]);
  }

  protected onKey(event: Event, app: Application): void {
    if (event.target === event.currentTarget) this.open(app);
  }

  protected drop(event: CdkDragDrop<ApplicationStatus, ApplicationStatus, Application>): void {
    const target = event.container.data;
    const app = event.item.data;
    if (event.previousContainer === event.container || app.status === target) return;
    this.actions.moveStatus(app, target);
  }
}
