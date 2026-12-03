/** Unique identifier (UUID v4). */
export type ID = string;

/** Calendar date without time, formatted as `YYYY-MM-DD` (local time). */
export type ISODate = string;

/** Full timestamp in ISO 8601 (UTC). */
export type ISODateTime = string;

/** Base fields shared by every persisted entity. */
export interface Entity {
  id: ID;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/** Fields managed by the data layer, never provided by forms. */
export type EntityManagedKeys = keyof Entity;
