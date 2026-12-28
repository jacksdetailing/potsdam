// Promo validation against the Ledger "Promo Codes" tab, mirrored to a
// public-data sheet (IMPORTRANGE) so the Ledger itself stays private.
// This runs server-side only; the code list never reaches the browser.
const MIRROR_ID = '1juQtp82J-UD8k7JB7eusydneoqNooW7Np-8tXjFGrn4';
const MIRROR_GID = '1889423872';
const SERVICE_NAMES = {
  full: 'Full Detail', interior: 'Interior Only',
  exterior: 'Exterior Only', ceramic: 'Ceramic Coating'
};

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function businessDateKey(now) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(now || new Date());
  const v = {};
  for (const p of parts) v[p.type] = p.value;
  return v.year + '-' + v.month + '-' + v.day;
}

function num(value) {
  const n = parseFloat(String(value == null ? '' : value).replace(/[$,%\s]/g, ''));
  return Number.isFinite(n) ? n : null;
}

// Pure check over parsed sheet rows. Returns {valid, discount, type, amount, code}
// or {valid:false, message}. totalDollars is the pre-discount estimate.
function evaluatePromo(rows, input, now) {
  const invalid = { valid: false, message: 'That code isn’t valid.' };
  const code = String((input && input.code) || '').trim().toUpperCase();
  const total = num(input && input.total);
  if (!code || code.length > 40 || total == null || total <= 0) return invalid;
  if (!rows || rows.length < 2) return { valid: false, message: 'Promo codes are unavailable right now.' };
  const header = rows[0].map(h => String(h).trim().toLowerCase());
  const col = name => header.indexOf(name);
  const idx = {
    code: col('code'), type: col('type'), amount: col('amount'), active: col('active'),
    start: col('start'), end: col('end'), maxUses: col('max uses'), uses: col('uses'),
    minSpend: col('min spend'), restriction: col('service restriction')
  };
  if (idx.code < 0 || idx.type < 0 || idx.amount < 0) {
    return { valid: false, message: 'Promo codes are unavailable right now.' };
  }
  const today = businessDateKey(now);
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (String(row[idx.code] || '').trim().toUpperCase() !== code) continue;
    const active = String(row[idx.active] || '').trim().toLowerCase();
    if (active !== 'yes' && active !== 'true') return invalid;
    const start = String(row[idx.start] || '').trim().slice(0, 10);
    const end = String(row[idx.end] || '').trim().slice(0, 10);
    if (start && today < start) return invalid;
    if (end && today > end) return { valid: false, message: 'That code has expired.' };
    const maxUses = num(row[idx.maxUses]);
    const uses = num(row[idx.uses]) || 0;
    if (maxUses != null && maxUses > 0 && uses >= maxUses) {
      return { valid: false, message: 'That code has been fully used.' };
    }
    const minSpend = num(row[idx.minSpend]);
    if (minSpend != null && total < minSpend) {
      return { valid: false, message: 'That code needs a minimum of $' + minSpend + '.' };
    }
    const restriction = String(row[idx.restriction] || '').trim();
    if (restriction) {
      const allowed = restriction.split(',').map(s => s.trim().toLowerCase());
      const serviceKey = String((input && input.service) || '').toLowerCase();
      const serviceName = (SERVICE_NAMES[serviceKey] || '').toLowerCase();
      if (!allowed.includes(serviceKey) && !allowed.includes(serviceName)) {
        return { valid: false, message: 'That code doesn’t apply to this service.' };
      }
    }
    const typeRaw = String(row[idx.type] || '').trim().toLowerCase();
    const amount = num(row[idx.amount]);
    if (amount == null || amount <= 0) return invalid;
    let discount;
    if (typeRaw.startsWith('percent')) {
      if (amount > 100) return invalid;
      discount = Math.round(total * amount) / 100;
    } else if (typeRaw.startsWith('fixed')) {
      discount = amount;
    } else return invalid;
    discount = Math.min(Math.round(discount * 100) / 100, total);
    if (discount <= 0) return invalid;
    return { valid: true, code, type: typeRaw.startsWith('percent') ? 'Percent' : 'Fixed', amount, discount };
  }
  return invalid;
}

async function validatePromo(input, fetchFn) {
  const url = 'https://docs.google.com/spreadsheets/d/' + MIRROR_ID +
    '/export?format=csv&gid=' + MIRROR_GID;
  let res;
  try {
    res = await (fetchFn || fetch)(url, { headers: { 'Cache-Control': 'no-cache' } });
  } catch (_) {
    return { valid: false, message: 'Promo codes are unavailable right now.' };
  }
  if (!res || !res.ok) return { valid: false, message: 'Promo codes are unavailable right now.' };
  const text = await res.text();
  return evaluatePromo(parseCsv(text), input);
}

export { parseCsv, evaluatePromo, validatePromo, MIRROR_ID };
