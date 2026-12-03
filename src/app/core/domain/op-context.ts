import {
  AppData,
  CURRENT_SCHEMA_VERSION,
  DEFAULT_SETTINGS,
  Entity,
  ID,
  ISODate,
  ISODateTime,
} from '../models';
import { todayISO } from '../utils/date.utils';
import { generateId } from '../utils/id.utils';

/** Everything a domain operation needs from the outside world (clock + id generator). */
export interface OpContext {
  now: ISODateTime;
  today: ISODate;
  newId: () => ID;
}

export function createOpContext(date: Date = new Date()): OpContext {
  return { now: date.toISOString(), today: todayISO(date), newId: generateId };
}

export function newEntity(ctx: OpContext): Entity {
  return { id: ctx.newId(), createdAt: ctx.now, updatedAt: ctx.now };
}

export function createEmptyData(now: ISODateTime = new Date().toISOString()): AppData {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt: now,
    applications: [],
    companies: [],
    contacts: [],
    applicationContacts: [],
    interactions: [],
    followUps: [],
    timelineEvents: [],
    templates: [],
    settings: { ...DEFAULT_SETTINGS, followUpIntervals: [...DEFAULT_SETTINGS.followUpIntervals] },
  };
}

/** Result of an operation that also produces an entity. */
export interface OpResult<T> {
  data: AppData;
  value: T;
}

export function replaceById<T extends Entity>(list: T[], id: ID, update: (item: T) => T): T[] {
  return list.map((item) => (item.id === id ? update(item) : item));
}
