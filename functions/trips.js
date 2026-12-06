// functions/trips.js  →  aihoy.app/trips  (English trip search, round 217)
import { kereso } from './_kereso.js';

export function onRequestGet(ctx) {
  return kereso(ctx, 'en');
}
