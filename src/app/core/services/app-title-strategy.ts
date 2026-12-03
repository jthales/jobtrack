import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { FollowUpService } from './follow-up.service';

/** Route title + count of urgent follow-ups in the browser tab: "(3) Dashboard · JobTrack". */
@Injectable({ providedIn: 'root' })
export class AppTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly followUps = inject(FollowUpService);
  private readonly pageTitle = signal('JobTrack');
  private readonly urgent = computed(() => this.followUps.urgent().length);

  constructor() {
    super();
    effect(() => {
      const count = this.urgent();
      this.title.setTitle(count > 0 ? `(${count}) ${this.pageTitle()}` : this.pageTitle());
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.pageTitle.set(this.buildTitle(snapshot) ?? 'JobTrack');
  }
}
