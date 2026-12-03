import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { createGlobalPositionStrategy } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
import { inject, Injectable, Injector } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ConfirmDialogComponent, ConfirmDialogData } from './confirm-dialog.component';

export interface OpenDialogOptions<D> {
  data?: D;
  variant?: 'modal' | 'drawer';
  width?: string;
  disableClose?: boolean;
}

/** Thin wrapper around CDK Dialog with the app's modal and drawer presets. */
@Injectable({ providedIn: 'root' })
export class DialogService {
  private readonly dialog = inject(Dialog);
  private readonly injector = inject(Injector);

  open<R, D = unknown, C = unknown>(
    component: ComponentType<C>,
    options: OpenDialogOptions<D> = {},
  ): DialogRef<R, C> {
    const drawer = options.variant === 'drawer';
    return this.dialog.open<R, D, C>(component, {
      data: options.data,
      width: options.width ?? (drawer ? '680px' : '520px'),
      panelClass: drawer ? 'jt-drawer-panel' : 'jt-modal-panel',
      backdropClass: ['cdk-overlay-dark-backdrop', 'jt-backdrop'],
      hasBackdrop: true,
      disableClose: options.disableClose ?? false,
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      closeOnNavigation: true,
      positionStrategy: drawer
        ? createGlobalPositionStrategy(this.injector).end('0').top('0')
        : undefined,
    });
  }

  /** Opens a dialog and resolves with its result (or `undefined` when dismissed). */
  async openForResult<R, D = unknown, C = unknown>(
    component: ComponentType<C>,
    options: OpenDialogOptions<D> = {},
  ): Promise<R | undefined> {
    return firstValueFrom(this.open<R, D, C>(component, options).closed);
  }

  /** Confirmation dialog. Resolves to `true` only when the user confirms. */
  async confirm(data: ConfirmDialogData): Promise<boolean> {
    const result = await this.openForResult<boolean, ConfirmDialogData>(ConfirmDialogComponent, {
      data,
      width: '440px',
    });
    return result === true;
  }
}
