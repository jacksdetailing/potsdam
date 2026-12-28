// Cloudflare Pages Function: POST /api/create-checkout-session
// Creates a Stripe Checkout Session for a booking deposit ($50 flat) or
// pay-in-full. Prices are computed server-side from the menu below; any
// amount sent by the client is ignored. Requires env var STRIPE_SECRET_KEY
// (set in Cloudflare Pages settings, never in code).

const MENU = {
  full:     { name: 'Full Detail',     car: 200, truck: 250 },
  interior: { name: 'Interior Only',   car: 150, truck: 185 },
  exterior: { name: 'Exterior Only',   car: 50,  truck: 75 },
  ceramic:  { name: 'Ceramic Coating', car: 500, truck: 600 }
};
const GLASS_PRICE = 100;
const STAIN_PRICE = 40;
const DEPOSIT_CENTS = 5000;
const WINDOW_DAYS = 4;
const PRICE_MULTIPLIER = 1.20;
const SITE = 'https://jacksdetailingllc.com';
import { validatePromo } from '../_promo.js';

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });
}

function clean(value, max) {
  return String(value == null ? '' : value).trim().slice(0, max || 200);
}

function businessToday(now) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric'
  }).formatToParts(now || new Date());
  const values = {};
  for (const part of parts) values[part.type] = Number(part.value);
  return Date.UTC(values.year, values.month - 1, values.day);
}

function bookingDateUtc(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean(value, 10));
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const date = new Date(utc);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return utc;
}

// Returns { totalCents, chargeCents, serviceName } or throws {status,error}.
// Amounts are computed here, not trusted from the client.
function computeCharge(input, now) {
  const bad = (error) => { const e = new Error(error); e.status = 400; e.code = error; throw e; };
  if (!input || typeof input !== 'object') bad('invalid_request');
  const paymentChoice = input.paymentChoice;
  if (paymentChoice !== 'deposit' && paymentChoice !== 'full') bad('invalid_payment_choice');
  const vehicle = input.vehicle;
  if (vehicle !== 'car' && vehicle !== 'truck') bad('invalid_vehicle');
  const svc = MENU[input.service];
  if (!svc) bad('invalid_service');
  const addons = (input.addons && typeof input.addons === 'object') ? input.addons : {};
  const glass = addons.glass === true;
  let stainAreas = 0;
  if (addons.stainAreas != null) {
    if (!Number.isInteger(addons.stainAreas) || addons.stainAreas < 0 || addons.stainAreas > 4) {
      bad('invalid_stain_areas');
    }
    stainAreas = addons.stainAreas;
  }
  const customer = (input.customer && typeof input.customer === 'object') ? input.customer : {};
  const name = clean(customer.name, 120);
  const email = clean(customer.email, 254);
  if (name.length < 2) bad('invalid_name');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) bad('invalid_email');

  const booking = (input.booking && typeof input.booking === 'object') ? input.booking : {};
  const dateISO = clean(booking.dateISO, 10);
  const bookingUtc = bookingDateUtc(dateISO);
  if (bookingUtc == null) bad('invalid_booking_date');
  const dayDiff = Math.round((bookingUtc - businessToday(now)) / 86400000);
  if (dayDiff < 0 || dayDiff > 120) bad('invalid_booking_date');

  const standardDollars = svc[vehicle] + (glass ? GLASS_PRICE : 0) + stainAreas * STAIN_PRICE;
  const totalDollars = dayDiff < WINDOW_DAYS ? Math.round((standardDollars * PRICE_MULTIPLIER) / 5) * 5 : standardDollars;
  const totalCents = totalDollars * 100;
  const chargeCents = paymentChoice === 'deposit'
    ? Math.min(DEPOSIT_CENTS, totalCents)
    : totalCents;
  return { paymentChoice, vehicle, service: input.service, serviceName: svc.name,
           glass, stainAreas, name, email, dateISO, dayDiff,
           standardDollars, totalDollars, totalCents, chargeCents };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  let input;
  try { input = await request.json(); }
  catch (_) { return json({ error: 'invalid_request' }, 400); }

  let charge;
  try { charge = computeCharge(input); }
  catch (e) { return json({ error: e.code || 'invalid_request' }, e.status || 400); }

  // Promo: re-validated server-side against the Ledger; any client-sent
  // discount amount is ignored. Invalid code = no discount, never a block.
  charge.promoCode = '';
  charge.promoDiscountCents = 0;
  const promoCode = clean(input.promoCode, 40);
  if (promoCode) {
    const promo = await validatePromo({ code: promoCode, total: charge.totalDollars, service: charge.service });
    if (promo.valid) {
      charge.promoCode = promo.code;
      charge.promoDiscountCents = Math.round(promo.discount * 100);
      const netCents = Math.max(0, charge.totalCents - charge.promoDiscountCents);
      charge.chargeCents = charge.paymentChoice === 'deposit'
        ? Math.min(DEPOSIT_CENTS, netCents)
        : netCents;
    }
  }

  if (!env || !env.STRIPE_SECRET_KEY) {
    return json({ error: 'payments_not_configured' }, 503);
  }

  const booking = (input.booking && typeof input.booking === 'object') ? input.booking : {};
  const deposit = charge.paymentChoice === 'deposit';
  const lineName = deposit
    ? "Jack's Detailing LLC — $50 booking deposit"
    : "Jack's Detailing LLC — " + charge.serviceName + ' (pay in full)';
  const meta = (v) => clean(v, 499);
  const params = new URLSearchParams();
  params.set('mode', 'payment');
  params.set('success_url', SITE + '/book/?paid=success');
  params.set('cancel_url', SITE + '/book/?paid=cancelled');
  params.set('customer_email', charge.email);
  params.set('line_items[0][quantity]', '1');
  params.set('line_items[0][price_data][currency]', 'usd');
  params.set('line_items[0][price_data][unit_amount]', String(charge.chargeCents));
  params.set('line_items[0][price_data][product_data][name]', lineName);
  params.set('line_items[0][price_data][product_data][description]',
    deposit
      ? 'Deposit applied to your ' + charge.serviceName + ' total; balance due before service begins. Final price confirmed before work begins.'
      : charge.serviceName + ' paid in full at the estimate shown; final price confirmed before work begins.');
  params.set('metadata[payment_choice]', charge.paymentChoice);
  params.set('metadata[service]', charge.serviceName);
  params.set('metadata[vehicle_type]', charge.vehicle === 'truck' ? 'Truck / SUV / Van' : 'Car / Sedan');
  params.set('metadata[vehicle]', meta(booking.vehicleDesc));
  params.set('metadata[customer_name]', meta(charge.name));
  params.set('metadata[phone]', meta(input.customer && input.customer.phone));
  params.set('metadata[preferred_date]', meta(booking.date));
  params.set('metadata[preferred_window]', meta(booking.window));
  params.set('metadata[location]', meta(booking.location));
  params.set('metadata[estimate_total_cents]', String(charge.totalCents));
  if (charge.promoCode) {
    params.set('metadata[promo_code]', charge.promoCode);
    params.set('metadata[promo_discount_cents]', String(charge.promoDiscountCents));
  }
  params.set('metadata[preferred_date_iso]', charge.dateISO);
  params.set('metadata[addons]', meta([
    charge.glass ? 'Glass Coating' : null,
    charge.stainAreas ? 'Stain Removal x' + charge.stainAreas : null
  ].filter(Boolean).join(', ') || 'None'));
  params.set('payment_intent_data[description]',
    "Jack's Detailing LLC booking — " + charge.serviceName + ' — ' + charge.name);

  let res;
  try {
    res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + env.STRIPE_SECRET_KEY,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: params.toString()
    });
  } catch (_) {
    return json({ error: 'payment_provider_unavailable' }, 502);
  }
  let data = null;
  try { data = await res.json(); } catch (_) { /* handled below */ }
  if (!res.ok || !data || !data.url) {
    return json({ error: 'payment_provider_error' }, 502);
  }
  return json({ url: data.url });
}

export const _test = { computeCharge, MENU, DEPOSIT_CENTS };
