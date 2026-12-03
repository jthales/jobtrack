import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TEMPLATE_LANGUAGE_OPTIONS } from '../../core/domain/catalog';
import {
  COMMON_CURRENCIES,
  ImportMode,
  TemplateLanguage,
  ThemePreference,
  UserSettings,
} from '../../core/models';
import { BackupError } from '../../core/persistence/backup';
import { StorageMode } from '../../core/persistence/data-repository';
import { BackupService } from '../../core/services/backup.service';
import { DataStore } from '../../core/services/data-store';
import { PersistenceService } from '../../core/services/persistence.service';
import { ThemeService } from '../../core/services/theme.service';
import { ToastService } from '../../core/services/toast.service';
import { DialogService } from '../../shared/dialog/dialog.service';
import { FieldErrorComponent } from '../../shared/forms/field-error.component';
import { ImportDialogComponent, ImportDialogData } from './import.dialog';

const INTERVALS_PATTERN = /^\s*\d{1,3}(\s*[,;]\s*\d{1,3})*\s*$/;

function intervalsValidator(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value ?? '';
  if (!value.trim()) return { required: true };
  if (!INTERVALS_PATTERN.test(value)) return { intervals: true };
  const numbers = parseIntervals(value);
  return numbers.every((n) => n >= 1 && n <= 365) && numbers.length <= 6
    ? null
    : { intervals: true };
}

function parseIntervals(value: string): number[] {
  return [
    ...new Set(
      value
        .split(/[,;]/)
        .map((part) => Number(part.trim()))
        .filter((n) => Number.isInteger(n) && n > 0),
    ),
  ].sort((a, b) => a - b);
}

@Component({
  selector: 'app-settings-page',
  imports: [ReactiveFormsModule, RouterLink, LucideDynamicIcon, FieldErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.page.html',
  styleUrl: './settings.page.scss',
})
export class SettingsPage {
  protected readonly store = inject(DataStore);
  protected readonly theme = inject(ThemeService);
  private readonly persistence = inject(PersistenceService);
  private readonly backup = inject(BackupService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  protected readonly languageOptions = TEMPLATE_LANGUAGE_OPTIONS;
  protected readonly themeOptions: { value: ThemePreference; label: string; icon: string }[] = [
    { value: 'light', label: 'Claro', icon: 'sun' },
    { value: 'dark', label: 'Escuro', icon: 'moon' },
    { value: 'system', label: 'Sistema', icon: 'monitor' },
  ];

  protected readonly busy = signal(false);
  protected readonly mode = this.store.storageMode;
  protected readonly backend = this.store.storageBackend;
  protected readonly serverInfo = this.persistence.serverInfo;
  /** Records that exist only in this browser's own storage (not in the JSON database). */
  protected readonly browserOnly = signal(0);
  protected readonly localAvailable = this.persistence.localAvailable;

  protected readonly form = this.fb.group({
    homeCountry: ['', [Validators.maxLength(100)]],
    defaultCurrency: ['BRL'],
    templateLanguage: ['pt' as TemplateLanguage],
    followUpIntervals: ['3, 7, 14', [intervalsValidator]],
    defaultFollowUpDays: [7, [Validators.required, Validators.min(1), Validators.max(365)]],
    staleThresholdDays: [14, [Validators.required, Validators.min(1), Validators.max(365)]],
    inAppNotifications: [true],
  });

  protected readonly currencies = computed(() => {
    const current = this.store.settings().defaultCurrency;
    const list: string[] = [...COMMON_CURRENCIES];
    return list.includes(current) ? list : [...list, current];
  });

  protected readonly counts = computed(() => ({
    applications: this.store.applications().length,
    companies: this.store.companies().length,
    contacts: this.store.contacts().length,
    interactions: this.store.interactions().length,
    followUps: this.store.followUps().length,
    templates: this.store.templates().length,
  }));

  /** Approximate size of the serialized dataset (UTF-16 chars ≈ bytes for ASCII-heavy JSON). */
  protected readonly sizeLabel = computed(() => {
    const bytes = new Blob([JSON.stringify(this.store.state())]).size;
    return bytes < 1024
      ? `${bytes} B`
      : bytes < 1024 * 1024
        ? `${(bytes / 1024).toFixed(1)} KB`
        : `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  });

  constructor() {
    // Keep the form in sync with external changes (import, other tab) unless the user is editing.
    effect(() => {
      const settings = this.store.settings();
      untracked(() => {
        if (!this.form.dirty) this.form.reset(this.toFormValue(settings));
      });
    });
    void this.persistence.refreshServerInfo();
    effect(() => {
      if (this.store.status() === 'ready' && this.backend() === 'server') {
        untracked(() => void this.refreshBrowserOnly());
      }
    });
  }

  private async refreshBrowserOnly(): Promise<void> {
    this.browserOnly.set(this.backend() === 'server' ? await this.store.browserOnlyRecords() : 0);
  }

  private toFormValue(settings: UserSettings) {
    return {
      homeCountry: settings.homeCountry,
      defaultCurrency: settings.defaultCurrency,
      templateLanguage: settings.templateLanguage,
      followUpIntervals: settings.followUpIntervals.join(', '),
      defaultFollowUpDays: settings.defaultFollowUpDays,
      staleThresholdDays: settings.staleThresholdDays,
      inAppNotifications: settings.inAppNotifications,
    };
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const value = this.form.getRawValue();
    try {
      this.store.updateSettings({
        ...value,
        homeCountry: value.homeCountry.trim() || 'Brasil',
        followUpIntervals: parseIntervals(value.followUpIntervals),
      });
      this.form.reset(this.toFormValue(this.store.settings()));
      this.toast.success('Preferências salvas.');
    } catch (error) {
      this.toast.fromError(error);
    }
  }

  protected discard(): void {
    this.form.reset(this.toFormValue(this.store.settings()));
  }

  protected setTheme(theme: ThemePreference): void {
    this.theme.set(theme);
  }

  // ---- Storage mode ----

  protected async switchMode(mode: StorageMode, carry: boolean): Promise<void> {
    const copy =
      mode === 'session'
        ? carry
          ? {
              title: 'Usar modo temporário com cópia dos dados?',
              message:
                'Uma cópia dos seus dados atuais será usada nesta aba. Alterações feitas no modo temporário NÃO afetam seus dados permanentes e somem ao fechar a aba.',
              confirmLabel: 'Ativar modo temporário',
            }
          : {
              title: 'Usar modo temporário vazio?',
              message:
                'Você começará do zero nesta aba. Seus dados permanentes continuam guardados e voltam quando você sair do modo temporário ou abrir uma nova aba.',
              confirmLabel: 'Ativar modo temporário',
            }
        : carry
          ? {
              title: 'Salvar dados desta sessão permanentemente?',
              message:
                'Os dados do modo temporário vão SUBSTITUIR os dados permanentes (deste navegador ou do banco de dados JSON). Para combinar os dois, exporte um backup antes e use a importação com "Mesclar".',
              confirmLabel: 'Substituir e salvar',
              tone: 'danger' as const,
            }
          : {
              title: 'Descartar dados temporários?',
              message:
                'Os dados desta sessão serão descartados e seus dados permanentes serão carregados novamente.',
              confirmLabel: 'Descartar e voltar',
              tone: 'danger' as const,
            };
    if (!(await this.dialogs.confirm(copy))) return;
    this.busy.set(true);
    try {
      await this.store.switchStorageMode(mode, carry);
      this.toast.success(
        mode === 'session'
          ? 'Modo temporário ativado nesta aba.'
          : 'Armazenamento permanente ativado.',
      );
    } catch (error) {
      this.toast.fromError(error);
    } finally {
      this.busy.set(false);
    }
  }

  // ---- JSON database ----

  protected async useDatabase(): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: 'Usar o banco de dados JSON?',
      message:
        'Este navegador passa a ler e salvar no arquivo do banco, compartilhado com os outros navegadores. Se o banco estiver vazio, os dados deste navegador são copiados para ele; se já tiver dados, você poderá mesclar os deste navegador depois. Nada é apagado deste navegador.',
      confirmLabel: 'Usar banco de dados JSON',
    });
    if (!confirmed) return;
    await this.runBusy(async () => {
      await this.store.switchBackend('server', false);
      if (this.store.status() === 'ready') {
        this.toast.success('Banco de dados JSON ativado neste navegador.');
      }
    });
  }

  protected async useBrowser(): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: 'Usar só este navegador?',
      message:
        'Este navegador volta a usar os dados salvos nele, que podem estar desatualizados em relação ao banco, e deixa de sincronizar com os outros. O arquivo do banco de dados JSON não é alterado.',
      confirmLabel: 'Usar só este navegador',
    });
    if (!confirmed) return;
    await this.runBusy(async () => {
      await this.store.switchBackend('browser', false);
      this.browserOnly.set(0);
      this.toast.success('Usando o armazenamento deste navegador.');
    });
  }

  protected async mergeBrowserData(): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: 'Mesclar dados deste navegador?',
      message:
        'Os registros salvos só neste navegador serão adicionados ao banco de dados JSON. Registros com o mesmo identificador não são duplicados: fica a versão alterada mais recentemente.',
      confirmLabel: 'Mesclar',
    });
    if (!confirmed) return;
    await this.runBusy(async () => {
      const added = await this.store.importBrowserData();
      await this.refreshBrowserOnly();
      this.toast.success(`${added} registro(s) adicionados ao banco de dados JSON.`);
    });
  }

  private async runBusy(task: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await task();
    } catch (error) {
      this.toast.fromError(error);
    } finally {
      this.busy.set(false);
    }
  }

  // ---- Backup ----

  protected exportJson(): void {
    this.backup.exportJson();
    this.toast.success('Backup exportado.');
  }

  protected exportCsv(): void {
    if (!this.store.applications().length) {
      this.toast.info('Não há candidaturas para exportar.');
      return;
    }
    this.backup.exportCsv();
    this.toast.success('Planilha CSV exportada.');
  }

  protected pickFile(): void {
    this.fileInput().nativeElement.click();
  }

  protected async onFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!/\.json$/i.test(file.name) && file.type !== 'application/json') {
      this.toast.error('Selecione um arquivo .json exportado pelo JobTrack.');
      return;
    }
    try {
      const parsed = await this.backup.readBackupFile(file);
      const mode = await this.dialogs.openForResult<ImportMode, ImportDialogData>(
        ImportDialogComponent,
        {
          data: { parsed, fileName: file.name, hasExistingData: this.store.hasData() },
          width: '560px',
        },
      );
      if (!mode) return;
      this.backup.applyImport(parsed, mode);
      this.toast.success(
        mode === 'merge' ? 'Backup mesclado com sucesso.' : 'Dados substituídos pelo backup.',
      );
    } catch (error) {
      if (error instanceof BackupError) this.toast.error(error.message);
      else this.toast.fromError(error);
    }
  }

  protected async loadSample(): Promise<void> {
    if (this.store.hasData()) {
      const confirmed = await this.dialogs.confirm({
        title: 'Adicionar dados de exemplo?',
        message:
          'Candidaturas, contatos e follow-ups fictícios serão adicionados aos seus dados atuais. Você pode excluí-los depois.',
        confirmLabel: 'Adicionar exemplos',
      });
      if (!confirmed) return;
    }
    this.backup.loadSampleData();
    this.toast.success('Dados de exemplo carregados.');
    void this.router.navigateByUrl('/');
  }

  protected async clearAll(): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: 'Apagar todos os dados?',
      message:
        (this.backend() === 'server' && this.mode() === 'local'
          ? 'Todas as candidaturas, contatos, interações, follow-ups e modelos personalizados do banco de dados JSON serão apagados, para todos os navegadores. Fica só a cópia do dia em data/backups.'
          : 'Todas as candidaturas, contatos, interações, follow-ups e modelos personalizados deste navegador serão apagados permanentemente. Esta ação não pode ser desfeita.') +
        '\n\nRecomendamos exportar um backup antes.',
      confirmLabel: 'Apagar tudo',
      tone: 'danger',
      requireText: 'APAGAR',
    });
    if (!confirmed) return;
    this.busy.set(true);
    try {
      await this.backup.clearAll();
      this.form.markAsPristine();
      this.toast.success('Todos os dados foram apagados.');
    } catch (error) {
      this.toast.fromError(error);
    } finally {
      this.busy.set(false);
    }
  }
}
