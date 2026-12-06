// functions/turak.js  →  aihoy.app/turak  (magyar túrakereső, 217. kör)
import { kereso } from './_kereso.js';

export function onRequestGet(ctx) {
  return kereso(ctx, 'hu');
}
