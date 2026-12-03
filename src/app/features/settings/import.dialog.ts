import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ImportMode } from '../../core/models';
import { ParsedBackup } from '../../core/persistence/backup';
import { AppDatePipe } from '../../shared/pipes/date.pipes';

export interface ImportDialogData {
  parsed: ParsedBackup;
  fileName: string;
  hasExistingData: boolean;
}

@Component({
  selector: 'app-import-dialog',
  imports: [LucideDynamicIcon, AppDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dialog" role="dialog" aria-labelledby="import-title">
      <header class="dialog-header">
        <div>
          <h2 id="import-title">Importar backup</h2>
          <p>
            {{ data.fileName }}
            @if (data.parsed.exportedAt) {
              · exportado em {{ data.parsed.exportedAt | appDate }}
            }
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
      <div class="dialog-body stack">
        <div class="callout callout-success">
          <svg lucideIcon="circle-check"></svg>
          <span>
            Arquivo válido: <strong>{{ data.parsed.summary.applications }}</strong> candidaturas,
            <strong>{{ data.parsed.summary.contacts }}</strong> contatos,
            <strong>{{ data.parsed.summary.interactions }}</strong> interações,
            <strong>{{ data.parsed.summary.followUps }}</strong> follow-ups e
            <strong>{{ data.parsed.summary.templates }}</strong> modelos.
          </span>
        </div>
        @if (data.parsed.skipped > 0) {
          <div class="callout callout-warning">
            <svg lucideIcon="triangle-exclamation-point"></svg>
            <span
              >{{ data.parsed.skipped }} registro(s) inválido(s) ou duplicado(s) serão
              ignorados.</span
            >
          </div>
        }
        <fieldset class="stack-sm" style="border: 0; padding: 0; margin: 0">
          <legend class="field-label mb-3">Como importar?</legend>
          <label class="radio-card">
            <input
              type="radio"
              name="mode"
              value="merge"
              [checked]="mode() === 'merge'"
              (change)="mode.set('merge')"
            />
            <div>
              <strong>Mesclar com os dados atuais</strong>
              <span
                >Registros com o mesmo identificador não são duplicados; a versão mais recente
                prevalece.</span
              >
            </div>
          </label>
          <label class="radio-card">
            <input
              type="radio"
              name="mode"
              value="replace"
              [checked]="mode() === 'replace'"
              (change)="mode.set('replace')"
            />
            <div>
              <strong>Substituir tudo</strong>
              <span>Apaga os dados atuais deste navegador e usa somente os do arquivo.</span>
            </div>
          </label>
        </fieldset>
        @if (mode() === 'replace' && data.hasExistingData) {
          <div class="callout callout-danger">
            <svg lucideIcon="triangle-exclamation-point"></svg>
            <span
              >Seus dados atuais serão <strong>substituídos</strong>. Considere exportar um backup
              antes.</span
            >
          </div>
        }
      </div>
      <footer class="dialog-footer">
        <span class="spacer"></span>
        <button type="button" class="btn" (click)="ref.close()">Cancelar</button>
        <button
          type="button"
          class="btn"
          [class.btn-danger]="mode() === 'replace'"
          [class.btn-primary]="mode() === 'merge'"
          (click)="ref.close(mode())"
        >
          <svg lucideIcon="upload"></svg
          >{{ mode() === 'merge' ? 'Mesclar dados' : 'Substituir dados' }}
        </button>
      </footer>
    </div>
  `,
})
export class ImportDialogComponent {
  protected readonly data = inject<ImportDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<ImportMode>>(DialogRef);
  protected readonly mode = signal<ImportMode>(this.data.hasExistingData ? 'merge' : 'replace');
}
