import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { RecruiterContact } from '../../core/models';
import { safeUrl, whatsappLink } from '../../core/utils/url.utils';

/** Quick shortcuts to open the contact on LinkedIn, WhatsApp or e-mail. */
@Component({
  selector: 'app-contact-links',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (linkedin(); as url) {
      <a
        class="btn btn-sm btn-icon btn-ghost"
        [href]="url"
        target="_blank"
        rel="noopener noreferrer"
        [attr.aria-label]="'Abrir LinkedIn de ' + contact().fullName"
        title="Abrir LinkedIn"
      >
        <span class="li">in</span>
      </a>
    }
    @if (whatsapp(); as url) {
      <a
        class="btn btn-sm btn-icon btn-ghost"
        [href]="url"
        target="_blank"
        rel="noopener noreferrer"
        [attr.aria-label]="'Abrir WhatsApp de ' + contact().fullName"
        title="Abrir WhatsApp"
      >
        <svg lucideIcon="message-circle"></svg>
      </a>
    }
    @if (contact().email) {
      <a
        class="btn btn-sm btn-icon btn-ghost"
        [href]="'mailto:' + contact().email"
        [attr.aria-label]="'Enviar e-mail para ' + contact().fullName"
        title="Enviar e-mail"
      >
        <svg lucideIcon="mail"></svg>
      </a>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      gap: 2px;
    }
    .li {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 16px;
      border-radius: 3px;
      background: #0a66c2;
      color: #fff;
      font-size: 10px;
      font-weight: 700;
      font-family: Arial, sans-serif;
    }
  `,
})
export class ContactLinksComponent {
  readonly contact = input.required<RecruiterContact>();
  protected readonly linkedin = computed(() => safeUrl(this.contact().linkedinUrl));
  protected readonly whatsapp = computed(() => whatsappLink(this.contact().whatsapp));
}
