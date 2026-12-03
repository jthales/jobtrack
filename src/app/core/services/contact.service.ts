import { inject, Injectable } from '@angular/core';
import { deleteContact, toContactInput, upsertContact } from '../domain/contact.ops';
import { ContactInput, ID, RecruiterContact } from '../models';
import { DataStore } from './data-store';

@Injectable({ providedIn: 'root' })
export class ContactService {
  private readonly store = inject(DataStore);

  get(id: ID): RecruiterContact | undefined {
    return this.store.contactsById().get(id);
  }

  toInput(contact: RecruiterContact): ContactInput {
    return toContactInput(this.store.state(), contact);
  }

  /** Creates/updates a contact, optionally linking it to an application in the same step. */
  save(input: ContactInput, id?: ID, linkToApplicationId?: ID): RecruiterContact {
    return this.store.runWithResult((data, ctx) =>
      upsertContact(data, input, ctx, id, linkToApplicationId),
    );
  }

  remove(id: ID): void {
    this.store.run((data) => deleteContact(data, id));
  }
}
