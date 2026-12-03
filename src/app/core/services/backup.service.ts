import { inject, Injectable } from '@angular/core';
import {
  CONTRACT_TYPE_OPTIONS,
  labelOf,
  OUTREACH_META,
  platformLabel,
  PRIORITY_META,
  REJECTION_REASON_OPTIONS,
  SENIORITY_OPTIONS,
  STATUS_META,
  WORK_MODEL_OPTIONS,
} from '../domain/catalog';
import { buildSampleData } from '../domain/sample-data';
import { ImportMode } from '../models';
import { createBackup, mergeAppData, ParsedBackup, parseBackup } from '../persistence/backup';
import { toCsv } from '../utils/csv.utils';
import { formatDate, todayISO } from '../utils/date.utils';
import { downloadFile, readFileAsText } from '../utils/download.utils';
import { DataStore } from './data-store';

@Injectable({ providedIn: 'root' })
export class BackupService {
  private readonly store = inject(DataStore);

  exportJson(): void {
    const backup = createBackup(this.store.state());
    downloadFile(
      `jobtrack-backup-${todayISO()}.json`,
      JSON.stringify(backup, null, 2),
      'application/json;charset=utf-8',
    );
  }

  buildApplicationsCsv(): string {
    const companies = this.store.companiesById();
    const contacts = this.store.contactsByApplication();
    const nextFollowUps = this.store.nextFollowUpByApplication();
    const headers = [
      'Empresa',
      'Cargo',
      'Status',
      'Prioridade',
      'Data da candidatura',
      'Plataforma',
      'País',
      'Localização',
      'Modalidade',
      'Contratação',
      'Nível',
      'Salário mínimo',
      'Salário máximo',
      'Moeda',
      'Stack',
      'Contatos',
      'Última interação',
      'Próximo follow-up',
      'Currículo',
      'Link da vaga',
      'Link de acompanhamento',
      'Arquivada',
      'Motivos da recusa',
      'Observações',
    ];
    const rows = this.store.applications().map((app) => [
      companies.get(app.companyId)?.name ?? '',
      app.jobTitle,
      STATUS_META[app.status].label,
      PRIORITY_META[app.priority].label,
      app.appliedAt ? formatDate(app.appliedAt) : '',
      platformLabel(app.platform, app.platformOther),
      app.country,
      app.location,
      labelOf(WORK_MODEL_OPTIONS, app.workModel),
      labelOf(CONTRACT_TYPE_OPTIONS, app.contractType),
      labelOf(SENIORITY_OPTIONS, app.seniority),
      app.salaryMin,
      app.salaryMax,
      app.currency,
      app.techStack.join(', '),
      (contacts.get(app.id) ?? [])
        .map((c) => {
          const status = this.store.outreachOf(app.id, c.id)?.outreachStatus ?? 'to_contact';
          return `${c.fullName} (${OUTREACH_META[status].label})`;
        })
        .join(', '),
      app.lastInteractionAt ? formatDate(app.lastInteractionAt) : '',
      nextFollowUps.has(app.id) ? formatDate(nextFollowUps.get(app.id)) : '',
      app.resumeVersion,
      app.jobUrl,
      app.trackingUrl,
      app.archived ? 'Sim' : 'Não',
      (app.rejection?.reasons ?? []).map((r) => labelOf(REJECTION_REASON_OPTIONS, r)).join(', '),
      app.notes,
    ]);
    return toCsv(headers, rows);
  }

  exportCsv(): void {
    // BOM so Excel detects UTF-8 accents correctly.
    downloadFile(
      `jobtrack-candidaturas-${todayISO()}.csv`,
      '﻿' + this.buildApplicationsCsv(),
      'text/csv;charset=utf-8',
    );
  }

  async readBackupFile(file: File): Promise<ParsedBackup> {
    const text = await readFileAsText(file);
    return parseBackup(text);
  }

  applyImport(parsed: ParsedBackup, mode: ImportMode): void {
    if (mode === 'replace') {
      this.store.replaceAll(parsed.data);
    } else {
      this.store.replaceAll(mergeAppData(this.store.state(), parsed.data));
    }
  }

  loadSampleData(): void {
    const sample = buildSampleData(todayISO());
    if (this.store.hasData()) {
      this.store.replaceAll(mergeAppData(this.store.state(), sample));
    } else {
      this.store.replaceAll({
        ...sample,
        settings: { ...sample.settings, theme: this.store.settings().theme },
      });
    }
  }

  clearAll(): Promise<void> {
    return this.store.clearAll();
  }
}
