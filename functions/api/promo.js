// Cloudflare Pages Function: POST /api/promo
// Validates one promo code server-side against the Ledger Promo Codes
// tab (via its public-data mirror). Returns only that code's discount.
import { validatePromo } from '../_promo.js';

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });
}

export async function onRequestPost(context) {
  let input;
  try { input = await context.request.json(); }
  catch (_) { return json({ valid: false, message: 'That code isn’t valid.' }, 400); }
  const result = await validatePromo({
    code: input && input.code,
    total: input && input.total,
    service: input && input.service
  });
  return json(result);
}
