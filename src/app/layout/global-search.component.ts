import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { DataStore } from '../core/services/data-store';
import { matchesQuery, normalizeText } from '../core/utils/text.utils';
import { StatusBadgeComponent } from '../shared/ui/status-badge.component';
import { ApplicationStatus } from '../core/models';

interface SearchResult {
  id: string;
  kind: 'application' | 'contact';
  title: string;
  subtitle: string;
  route: string[];
  status: ApplicationStatus | null;
}

/** Global search (Ctrl+K) across companies, job titles, recruiters, technologies and countries. */
@Component({
  selector: 'app-global-search',
  imports: [LucideDynamicIcon, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="search" (focusout)="onFocusOut($event)">
      <div class="input-icon">
        <svg lucideIcon="search"></svg>
        <input
          #input
          class="input"
          type="search"
          role="combobox"
          aria-label="Buscar empresas, cargos, recrutadores, tecnologias ou países"
          aria-autocomplete="list"
          aria-controls="global-search-results"
          [attr.aria-expanded]="open()"
          [attr.aria-activedescendant]="open() && results().length ? 'gs-' + active() : null"
          placeholder="Buscar empresa, cargo, recrutador, tecnologia..."
          [value]="query()"
          (input)="onInput($event)"
          (focus)="open.set(query().length > 0)"
          (keydown)="onKeydown($event)"
          autocomplete="off"
        />
        <span class="kbd shortcut hide-mobile" aria-hidden="true">Ctrl K</span>
      </div>
      @if (open()) {
        <div
          class="panel"
          id="global-search-results"
          role="listbox"
          aria-label="Resultados da busca"
        >
          @for (result of results(); track result.kind + result.id; let i = $index) {
            <button
              type="button"
              role="option"
              tabindex="-1"
              class="result"
              [id]="'gs-' + i"
              [class.active]="i === active()"
              [attr.aria-selected]="i === active()"
              (mousedown)="$event.preventDefault()"
              (click)="go(result)"
              (mouseenter)="active.set(i)"
            >
              <svg
                [lucideIcon]="result.kind === 'application' ? 'briefcase-business' : 'users'"
              ></svg>
              <span class="grow">
                <span class="title truncate">{{ result.title }}</span>
                <span class="sub truncate">{{ result.subtitle }}</span>
              </span>
              @if (result.status) {
                <app-status-badge [status]="result.status" [short]="true" />
              }
            </button>
          } @empty {
            <div class="none">Nenhum resultado para "{{ query() }}".</div>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .search {
      position: relative;
      width: 100%;
      max-width: 460px;
    }
    .input {
      background: var(--surface-2);
      border-color: transparent;
      padding-right: 56px;
    }
    .input:focus {
      background: var(--surface);
    }
    .shortcut {
      position: absolute;
      right: 8px;
      top: 50%;
      transform: translateY(-50%);
    }
    .panel {
      position: absolute;
      top: calc(100% + 6px);
      left: 0;
      right: 0;
      z-index: 50;
      max-height: min(420px, 70dvh);
      overflow-y: auto;
      padding: 4px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow-lg);
      animation: pop-in 0.12s ease-out;
    }
    .result {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 8px 10px;
      border: 0;
      border-radius: var(--radius-sm);
      background: none;
      text-align: left;
      > svg {
        color: var(--text-3);
      }
      &.active {
        background: var(--surface-hover);
      }
    }
    .title {
      display: block;
      font-weight: 500;
      font-size: 13px;
    }
    .sub {
      display: block;
      font-size: 12px;
      color: var(--text-3);
    }
    .none {
      padding: 14px;
      color: var(--text-3);
      font-size: 13px;
      text-align: center;
    }
  `,
})
export class GlobalSearchComponent {
  private readonly store = inject(DataStore);
  private readonly router = inject(Router);
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input');

  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly active = signal(0);

  protected readonly results = computed<SearchResult[]>(() => {
    const query = this.query().trim();
    if (!query) return [];
    const byApp = this.store.contactsByApplication();
    const apps = this.store
      .applications()
      .filter((app) => {
        const contacts = byApp.get(app.id) ?? [];
        return matchesQuery(query, [
          this.store.companyName(app.companyId),
          app.jobTitle,
          app.techStack.join(' '),
          app.country,
          app.location,
          ...contacts.map((c) => c.fullName),
        ]);
      })
      .slice(0, 7)
      .map<SearchResult>((app) => ({
        id: app.id,
        kind: 'application',
        title: app.jobTitle,
        subtitle: [
          this.store.companyName(app.companyId),
          app.country,
          app.archived ? 'Arquivada' : '',
        ]
          .filter(Boolean)
          .join(' · '),
        route: ['/applications', app.id],
        status: app.status,
      }));
    const contacts = this.store
      .contacts()
      .filter((c) =>
        matchesQuery(query, [
          c.fullName,
          this.store.companyName(c.companyId),
          c.jobTitle,
          c.email,
          c.country,
        ]),
      )
      .slice(0, 5)
      .map<SearchResult>((c) => ({
        id: c.id,
        kind: 'contact',
        title: c.fullName,
        subtitle: [c.jobTitle, this.store.companyName(c.companyId)].filter(Boolean).join(' · '),
        route: ['/contacts', c.id],
        status: null,
      }));
    // Direct hits on the result's own title/company rank above matches found only
    // through related fields (e.g. an application matched by its recruiter's name).
    const terms = normalizeText(query).split(/\s+/).filter(Boolean);
    const score = (result: SearchResult) => {
      const own = normalizeText(`${result.title} ${result.subtitle}`);
      return terms.every((term) => own.includes(term)) ? 0 : 1;
    };
    return [...apps, ...contacts]
      .map((result, index) => ({ result, index, score: score(result) }))
      .sort((a, b) => a.score - b.score || a.index - b.index)
      .map(({ result }) => result);
  });

  focus(): void {
    this.input().nativeElement.focus();
    this.input().nativeElement.select();
  }

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.active.set(0);
    this.open.set(this.query().length > 0);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.results().length;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.open.set(true);
        if (count) this.active.set((this.active() + 1) % count);
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (count) this.active.set((this.active() - 1 + count) % count);
        break;
      case 'Enter': {
        const result = this.results()[this.active()];
        if (result) {
          event.preventDefault();
          this.go(result);
        } else if (this.query().trim()) {
          this.goToList();
        }
        break;
      }
      case 'Escape':
        if (this.open()) {
          event.stopPropagation();
          this.open.set(false);
        } else {
          this.input().nativeElement.blur();
        }
        break;
    }
  }

  protected onFocusOut(event: FocusEvent): void {
    const target = event.relatedTarget as Node | null;
    if (!target || !(event.currentTarget as HTMLElement).contains(target)) this.open.set(false);
  }

  protected go(result: SearchResult): void {
    this.open.set(false);
    this.query.set('');
    void this.router.navigate(result.route);
  }

  private goToList(): void {
    this.open.set(false);
    void this.router.navigate(['/applications'], { queryParams: { q: this.query().trim() } });
    this.query.set('');
  }
}
