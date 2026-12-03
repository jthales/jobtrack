import { Entity } from './common.model';

export interface Company extends Entity {
  name: string;
  website: string;
  country: string;
  notes: string;
}
