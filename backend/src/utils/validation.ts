import { validate as isUuid } from 'uuid';

export function validateUuid(value: string): boolean {
  return isUuid(value);
}
