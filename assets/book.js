(function(){
'use strict';
/* ── Stripe go-live switch ──────────────────────────────────────────────
   PAYMENTS_ENABLED = false: estimate-only booking (no payment choice,
   no Stripe Checkout call; booking request emailed as before).
   When Stripe is live (live secret key set in Cloudflare Pages env
   STRIPE_SECRET_KEY), flip this ONE line to true and bump the asset
   version query in the HTML — deposit/full choice, checkout redirect
   and payment email fields all come back. Checkout function is
   functions/api/create-checkout-session.js (unchanged). */
var PAYMENTS_ENABLED = false;
/* Web3Forms public access key — submissions are delivered to the Jack's Detailing LLC booking inbox. */
var WEB3FORMS_ACCESS_KEY = 'bce4e5fc-6a74-4d88-89c8-7cbec038da0c';
/* Second public access key — copy of each submission to productions@jdmeyersjr.com. */
var WEB3FORMS_COPY_ACCESS_KEY = 'be1dfd64-6002-4595-94b7-a8a01b20f969';
/* Third copy — Jack's public email jkessler059@gmail.com.
   PENDING: Web3Forms emails a new form's access key to the recipient
   address, so Jack must create/verify a form for jkessler059@gmail.com
   at web3forms.com and provide the key. Paste it between the quotes
   below (one-line change + asset version bump) and the third copy
   activates automatically; empty = disabled, no submit attempted. */
var WEB3FORMS_JACK_ACCESS_KEY = '';
/* Workspace copy — admin@jacksdetailingllc.com (verified linked email
   in Web3Forms Dec 20, 2026). PENDING: create a Web3Forms form with
   recipient admin@jacksdetailingllc.com in the dashboard and paste
   its access key below (one-line change + asset version bump);
   empty = disabled, no submit attempted. When active this becomes
   the primary business copy alongside productions@; internal Gmail
   primary stays until JD says drop it. */
var WEB3FORMS_ADMIN_ACCESS_KEY = '02f46104-ba0f-4fbb-a36a-082988b88ef9';

var SERVICES = {
  full:     { name:'Full Detail',      car:200, truck:250, from:false,
              caption:'<strong>Full Detail</strong> — complete interior and exterior clean, inside and out.',
              callouts:['Interior deep clean','Exterior hand wash','Wheels & tires','Windows & trim'] },
  interior: { name:'Interior Only',    car:150, truck:185, from:false,
              caption:'<strong>Interior Only</strong> — the cabin gets the full treatment: seats, carpets, dash and glass.',
              callouts:['Seats & carpets','Dash & console','Interior glass','Vacuum & wipe-down'] },
  exterior: { name:'Exterior Only',    car:50,  truck:75,  from:false,
              caption:'<strong>Exterior Only</strong> — hand wash, dry and exterior wipe-down for a clean shine.',
              callouts:['Hand wash','Hand dry','Exterior wipe-down'] },
  ceramic:  { name:'Ceramic Coating',  car:500, truck:600, from:true,
              caption:'<strong>Ceramic Coating</strong> — long-lasting protective layer over the paint. Paint correction included.',
              callouts:['Paint correction included','Protective coating','Water beading','Deep gloss'] }
};
var ADDONS = {
  glass: { name:'Glass Coating', price:100 },
  stain: { name:'Stain Removal', price:40 }
};
var STEP_NAMES = ['Service','Your Details', PAYMENTS_ENABLED ? 'Review & Pay' : 'Review'];

var state = {
  step: 1, vehicle: 'car', service: null,
  glass: false, stain: false, stainAreas: 1, mobile: false,
  location: 'shop', payment: 'deposit'
};

var $ = function(s, r){ return (r||document).querySelector(s); };
var $$ = function(s, r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); };
var caption = $('#bkCaption'), callouts = $('#bkCallouts');
var summaryEl = $('#bkSummary'), totalEl = $('#bkTotal');
var form = $('#bookingForm');

function money(n){ return '$' + n.toLocaleString('en-US'); }
function servicePrice(){ return state.service ? SERVICES[state.service][state.vehicle] : 0; }
function addonsTotal(){ return (state.glass?ADDONS.glass.price:0) + (state.stain?ADDONS.stain.price*state.stainAreas:0); }
function estimateText(){
  if(!state.service) return '—';
  var total = servicePrice() + addonsTotal();
  var t = (SERVICES[state.service].from ? 'from ' : '') + money(total);
  if(state.mobile) t += ' + mobile';
  return t;
}

function renderCaption(){
  if(state.service){
    caption.innerHTML = SERVICES[state.service].caption +
      (state.mobile ? ' We come to you — mobile service on request.' : '');
    var tags = SERVICES[state.service].callouts.slice();
    if(state.glass) tags.push('Glass coating');
    if(state.stain) tags.push('Stain removal × ' + state.stainAreas);
    if(state.mobile) tags.push('Mobile — we come to you');
    callouts.innerHTML = tags.map(function(t,i){
      return '<span style="animation-delay:' + (i*70) + 'ms">' + t + '</span>';
    }).join('');
  } else {
    caption.innerHTML = state.vehicle === 'truck'
      ? 'Truck / SUV / Van selected. Choose a service to see your estimate.'
      : 'Car / sedan selected. Choose a service to see your estimate.';
    callouts.innerHTML = '';
  }
}

function renderSummary(){
  var rows = '';
  rows += '<div class="row"><span>' + (state.vehicle==='truck'?'Truck / SUV / Van':'Car / Sedan') + '</span><span class="amt">' +
          (state.service ? (SERVICES[state.service].from?'from ':'') + money(servicePrice()) : '—') + '</span></div>';
  rows += '<div class="row"><span>' + (state.service ? SERVICES[state.service].name : 'Service not chosen yet') + '</span><span class="amt"></span></div>';
  if(state.glass) rows += '<div class="row"><span>+ Glass Coating</span><span class="amt">' + money(ADDONS.glass.price) + '</span></div>';
  if(state.stain) rows += '<div class="row"><span>+ Stain Removal (' + state.stainAreas + (state.stainAreas>1?' areas':' area') + ')</span><span class="amt">' + money(ADDONS.stain.price*state.stainAreas) + '</span></div>';
  if(state.mobile) rows += '<div class="row muted"><span>+ Mobile service</span><span class="amt">varies</span></div>';
  summaryEl.innerHTML = rows;
  var prev = totalEl.textContent, next = estimateText();
  totalEl.textContent = next;
  if(prev !== next){ totalEl.classList.remove('bump'); void totalEl.offsetWidth; totalEl.classList.add('bump'); }
  $$('.bk-price-amt').forEach(function(el){
    var key = el.getAttribute('data-service');
    if(SERVICES[key]) el.textContent = (SERVICES[key].from?'from ':'') + money(SERVICES[key][state.vehicle]);
  });
}

function totalDollars(){ return state.service ? servicePrice() + addonsTotal() : 0; }
function paymentAmount(){ return state.payment === 'deposit' ? Math.min(50, totalDollars()) : totalDollars(); }
function renderPayment(){
  if(!PAYMENTS_ENABLED) return;
  var total = totalDollars();
  var depAmt = $('#bkPayDepositAmt'), fullAmt = $('#bkPayFullAmt');
  if(!depAmt || !fullAmt) return;
  depAmt.textContent = money(Math.min(50, total || 50));
  fullAmt.textContent = total ? ((SERVICES[state.service].from ? 'from ' : '') + money(total)) : '—';
  if(total && total <= 50){
    $('#bkPayDepositName').textContent = 'Pay ' + money(total) + ' Now';
    $('#bkPayDepositDesc').textContent = 'That covers your full estimate — nothing due at your appointment.';
  } else {
    $('#bkPayDepositName').textContent = 'Pay $50 Deposit Now';
    $('#bkPayDepositDesc').textContent = 'Balance due at your appointment. Deposit is applied to your total.';
  }
}
function render(){ renderCaption(); renderSummary(); renderPayment(); }


/* ── Signable service agreement ── */
var AGREEMENT_VERSION = '2026-12-20 (v1)';
function agreementDateText(){
  return new Date().toLocaleDateString('en-US',
    { weekday:'long', month:'long', day:'numeric', year:'numeric' });
}
function initialInputs(){ return $$('.bk-initial-input'); }
function validInitials(v){ return /^[A-Za-z]{2,4}$/.test(v.trim()); }
function agreementState(){
  var inputs = initialInputs();
  var done = inputs.filter(function(i){ return validInitials(i.value); });
  var values = done.map(function(i){ return i.value.trim().toUpperCase(); });
  var mismatch = values.some(function(v){ return v !== values[0]; });
  return {
    total: inputs.length, done: done.length, mismatch: mismatch,
    name: fieldValue('bkSignName'),
    checked: document.getElementById('bkAgreeCheck').checked,
    complete: done.length === inputs.length &&
      fieldValue('bkSignName').length >= 2 &&
      document.getElementById('bkAgreeCheck').checked
  };
}
function renderAgreement(){
  var st = agreementState();
  initialInputs().forEach(function(i){
    i.closest('.bk-agree-sec').classList.toggle('done', validInitials(i.value));
  });
  var count = $('#bkAgreeCount');
  count.textContent = st.done + ' of ' + st.total + ' initialed';
  count.classList.toggle('done', st.done === st.total);
  var warn = $('#bkAgreeWarn');
  if(st.mismatch){
    warn.hidden = false;
    warn.textContent = 'Heads up: the initials don\u2019t all match. If that\u2019s a typo, fix it before sending \u2014 you can still book either way.';
  } else { warn.hidden = true; }
  var status = $('#bkAgreeStatus');
  if(st.complete){
    status.textContent = 'Agreement signed \u2014 you\u2019re ready to send your booking request.';
    status.classList.add('done');
  } else {
    var bits = [];
    if(st.done < st.total) bits.push('initial all ' + st.total + ' sections (' + st.done + ' done)');
    if(st.name.length < 2) bits.push('type your full legal name');
    if(!st.checked) bits.push('check the agreement box');
    status.textContent = 'To book, please ' + bits.join(', ') + '.';
    status.classList.remove('done');
  }
  return st;
}
function validateAgreement(){
  var st = renderAgreement();
  if(st.complete) return true;
  var firstBad = initialInputs().filter(function(i){ return !validInitials(i.value); })[0];
  initialInputs().forEach(function(i){
    i.closest('.bk-agree-sec').classList.toggle('missing', !validInitials(i.value));
  });
  document.getElementById('bkSignName').closest('.bk-field')
    .classList.toggle('missing', st.name.length < 2);
  document.querySelector('.bk-agree-check').classList.toggle('missing', !st.checked);
  showStepError('Please sign the service agreement to book: initial every section, type your full legal name, and check the agreement box.');
  var target = firstBad || (st.name.length < 2 ? document.getElementById('bkSignName')
                                               : document.getElementById('bkAgreeCheck'));
  if(target){
    target.scrollIntoView({behavior:'smooth', block:'center'});
    setTimeout(function(){ target.focus({preventScroll:true}); }, 350);
  }
  return false;
}
function agreementPayloadFields(){
  var now = new Date();
  return {
    'Service agreement': 'Signed \u2014 Jack\u2019s Detailing LLC Service Agreement, version ' + AGREEMENT_VERSION,
    'Agreement sections initialed': initialInputs().map(function(i){
      return i.getAttribute('data-section') + '. ' + i.getAttribute('data-title') +
        ': ' + i.value.trim().toUpperCase();
    }).join('; '),
    'Agreement signed name': fieldValue('bkSignName'),
    'Agreement date': agreementDateText(),
    'Agreement signed at': now.toLocaleString('en-US', { timeZone:'America/New_York' }) +
      ' ET (' + now.toISOString() + ')',
    'Agreement checkbox': 'I have read and agree \u2014 checked'
  };
}

/* ── Steps ── */
function showStep(n, fromBack, isInit){
  state.step = n;
  $$('.bk-step').forEach(function(s){
    var on = +s.getAttribute('data-step') === n;
    s.classList.toggle('active', on);
    s.classList.toggle('from-back', on && !!fromBack);
  });
  $$('#bkProgress span').forEach(function(bar, i){
    bar.className = i < n-1 ? 'done' : (i === n-1 ? 'now' : '');
  });
  $('#bkStepLabel').innerHTML = 'Step <strong>' + n + ' of 3</strong> · ' + STEP_NAMES[n-1];
  $('#bkBack').style.visibility = n === 1 ? 'hidden' : 'visible';
  $('#bkNext').innerHTML = n === 3
    ? '<span class="bk-spinner" aria-hidden="true"></span>' +
      (PAYMENTS_ENABLED ? 'Send Request &amp; Continue to Payment' : 'Send Booking Request')
    : 'Continue <span aria-hidden="true">→</span>';
  hideStepError();
  var heading = $('.bk-step.active h2');
  if(heading){ heading.setAttribute('tabindex','-1'); if(!isInit) heading.focus({preventScroll:true}); }
  var shell = $('#bkShell');
  if(shell && !isInit && window.innerWidth < 961) shell.scrollIntoView({behavior:'smooth', block:'start'});
}
function showStepError(msg){
  var e = $('#bkStepError'); e.textContent = msg; e.classList.add('show');
  e.classList.remove('show'); void e.offsetWidth; e.classList.add('show');
}
function hideStepError(){ $('#bkStepError').classList.remove('show'); }

function fieldValue(id){ var el = document.getElementById(id); return el ? el.value.trim() : ''; }
function setInvalid(id, bad){
  var el = document.getElementById(id);
  if(el) el.closest('.bk-field').classList.toggle('invalid', bad);
  return !bad;
}
function validateDetails(){
  var ok = true;
  ok = setInvalid('bkName', fieldValue('bkName').length < 2) && ok;
  ok = setInvalid('bkPhone', fieldValue('bkPhone').replace(/\D/g,'').length < 7) && ok;
  ok = setInvalid('bkEmail', !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fieldValue('bkEmail'))) && ok;
  ok = setInvalid('bkVehicle', fieldValue('bkVehicle').length < 3) && ok;
  var date = fieldValue('bkDate');
  var today = new Date(); today.setHours(0,0,0,0);
  var picked = date ? new Date(date + 'T12:00:00') : null;
  ok = setInvalid('bkDate', !picked || picked < today) && ok;
  if(state.location === 'mobile'){
    ok = setInvalid('bkAddress', fieldValue('bkAddress').length < 6) && ok;
  }
  return ok;
}

function prettyDate(iso){
  if(!iso) return '—';
  return new Date(iso + 'T12:00:00').toLocaleDateString('en-US',
    { weekday:'long', month:'long', day:'numeric', year:'numeric' });
}
function renderReview(){
  var rows = [
    ['Vehicle', (state.vehicle==='truck'?'Truck / SUV / Van':'Car / Sedan') + ' — ' + fieldValue('bkVehicle'), 1],
    ['Service', SERVICES[state.service].name, 1],
    ['Add-ons', [state.glass?'Glass Coating':null,
                 state.stain?'Stain Removal ('+state.stainAreas+(state.stainAreas>1?' areas':' area')+')':null,
                 state.mobile?'Mobile service':null].filter(Boolean).join(', ') || 'None', 1],
    ['Preferred', prettyDate(fieldValue('bkDate')) + ' · ' + fieldValue('bkWindow'), 2],
    ['Location', state.location==='mobile' ? 'Mobile — ' + fieldValue('bkAddress')
                                           : 'At the shop — 6884 NY-56, Potsdam, NY 13676', 2],
    ['Contact', fieldValue('bkName') + ' · ' + fieldValue('bkPhone') + ' · ' + fieldValue('bkEmail'), 2]
  ];
  if(PAYMENTS_ENABLED){
    rows.push(['Payment', state.payment === 'deposit'
        ? (totalDollars() <= 50 ? 'Pay ' + money(totalDollars()) + ' now (covers full estimate)'
                                : '$50 deposit now, balance at appointment')
        : 'Pay in full now — ' + estimateText(), 3]);
  }
  rows.push(['Estimate', estimateText() + ' — final price confirmed before booking' +
    (state.mobile ? ' (mobile price varies)' : ''), null]);
  if(fieldValue('bkNotes')) rows.push(['Notes', fieldValue('bkNotes'), 2]);
  $('#bkReview').innerHTML = rows.map(function(r){
    return '<div class="bk-review-row"><span class="k">' + r[0] + '</span><span class="v">' +
      r[1].replace(/</g,'&lt;') +
      (r[2] ? '<button type="button" data-goto="' + r[2] + '">Edit</button>' : '') +
      '</span></div>';
  }).join('');
  $$('#bkReview [data-goto]').forEach(function(b){
    b.addEventListener('click', function(){ showStep(+b.getAttribute('data-goto'), true); });
  });
}

function next(){
  hideStepError();
  if(state.step === 1 && !state.service){
    showStepError('Please choose a service to continue.');
    return;
  }
  if(state.step === 2){
    if(!validateDetails()){
      showStepError('A couple of details need attention — check the highlighted fields.');
      var bad = $('.bk-field.invalid input, .bk-field.invalid select');
      if(bad) bad.focus();
      return;
    }
    renderReview();
    var signName = document.getElementById('bkSignName');
    if(!signName.value.trim()){ signName.value = fieldValue('bkName'); renderAgreement(); }
  }
  if(state.step === 3){ if(validateAgreement()) submit(); return; }
  showStep(state.step + 1);
}

/* ── Submit ── */
function submit(){
  var btn = $('#bkNext');
  if(btn.disabled) return;
  btn.disabled = true; btn.classList.add('loading');
  hideStepError();

  var payload = {
    access_key: WEB3FORMS_ACCESS_KEY,
    subject: 'New booking request — ' + SERVICES[state.service].name + ' — ' + fieldValue('bkName'),
    from_name: "Jack's Detailing LLC Website",
    replyto: fieldValue('bkEmail'),
    botcheck: document.getElementById('bkBotcheck').checked,
    'Customer name': fieldValue('bkName'),
    'Phone': fieldValue('bkPhone'),
    'Email': fieldValue('bkEmail'),
    'Vehicle type': state.vehicle === 'truck' ? 'Truck / SUV / Van' : 'Car / Sedan',
    'Vehicle': fieldValue('bkVehicle'),
    'Service': SERVICES[state.service].name,
    'Add-ons': [state.glass?'Glass Coating (+$100)':null,
                state.stain?'Stain Removal ('+state.stainAreas+' area'+(state.stainAreas>1?'s':'')+', +'+money(ADDONS.stain.price*state.stainAreas)+')':null]
               .filter(Boolean).join(', ') || 'None',
    'Mobile service': state.mobile ? 'Yes — price varies, confirm before booking' : 'No',
    'Preferred date': prettyDate(fieldValue('bkDate')),
    'Preferred time window': fieldValue('bkWindow'),
    'Service location': state.location === 'mobile' ? 'Mobile — ' + fieldValue('bkAddress')
                                                    : 'At the shop — 6884 NY-56, Potsdam, NY 13676',
    'Price estimate': estimateText(),
    'Notes / vehicle condition': fieldValue('bkNotes') || '—'
  };
  var agreeFields = agreementPayloadFields();
  for(var ak in agreeFields) payload[ak] = agreeFields[ak];
  if(PAYMENTS_ENABLED){
    payload['Payment choice'] = state.payment === 'deposit' ? 'Deposit' : 'Pay in full';
    payload['Payment amount due now'] = money(paymentAmount()) +
      (state.payment === 'full' && SERVICES[state.service].from ? ' (starting price)' : '');
  }

  function postToWeb3Forms(accessKey){
    var body = {};
    for(var k in payload) body[k] = payload[k];
    body.access_key = accessKey;
    return fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(body)
    }).then(function(res){ return res.json().catch(function(){ return { success: res.ok }; }); });
  }
  /* Copies to productions inbox and (once key is set) Jack's public
     email; never block or fail the customer on a copy. Primary success
     is driven by the internal inbox submission below. */
  postToWeb3Forms(WEB3FORMS_COPY_ACCESS_KEY).catch(function(){});
  if(WEB3FORMS_JACK_ACCESS_KEY){
    postToWeb3Forms(WEB3FORMS_JACK_ACCESS_KEY).catch(function(){});
  }
  if(WEB3FORMS_ADMIN_ACCESS_KEY){
    postToWeb3Forms(WEB3FORMS_ADMIN_ACCESS_KEY).catch(function(){});
  }
  function showReceived(paymentNote){
    form.style.display = 'none';
    if(paymentNote) $('#bkSuccessMsg').innerHTML = paymentNote;
    $('#bkSuccess').classList.add('show');
    $('#bkSuccess').scrollIntoView({behavior:'smooth', block:'center'});
  }
  postToWeb3Forms(WEB3FORMS_ACCESS_KEY)
    .then(function(data){
      if(!(data && data.success)) throw new Error('submit failed');
      if(!PAYMENTS_ENABLED){
        showReceived('Thanks — your booking request is in. Jack\u2019s Detailing LLC will confirm your ' +
          'appointment and final price by phone, text or email. Need us sooner? Call or text ' +
          '<a href="tel:+13158540331">315-854-0331</a>.');
        return;
      }
      /* Booking request is in. Now start Stripe Checkout; if payments
         aren't configured yet or Stripe errors, keep the booking and
         say plainly that no payment was taken. */
      return fetch('/api/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentChoice: state.payment,
          vehicle: state.vehicle,
          service: state.service,
          addons: { glass: state.glass, stainAreas: state.stain ? state.stainAreas : 0 },
          customer: { name: fieldValue('bkName'), email: fieldValue('bkEmail'), phone: fieldValue('bkPhone') },
          booking: {
            date: prettyDate(fieldValue('bkDate')),
            window: fieldValue('bkWindow'),
            location: state.location === 'mobile' ? 'Mobile — ' + fieldValue('bkAddress') : 'At the shop',
            vehicleDesc: fieldValue('bkVehicle')
          }
        })
      }).then(function(res){ return res.json().catch(function(){ return {}; }); })
        .then(function(session){
          if(session && session.url){ window.location.href = session.url; return; }
          throw new Error('checkout unavailable');
        })
        .catch(function(){
          showReceived('Thanks — your booking request is in, but online payment couldn\u2019t be started, so <strong>no payment was taken</strong>. ' +
            'Jack\u2019s Detailing LLC will confirm your appointment and payment shortly. Need us sooner? Call or text ' +
            '<a href="tel:+13158540331">315-854-0331</a>.');
        });
    })
    .catch(function(){
      btn.disabled = false; btn.classList.remove('loading');
      showStepError('Sorry — your request didn\u2019t go through. Please call or text us at 315-854-0331, or email jkessler059@gmail.com and we\u2019ll get you booked.');
    });
}

/* ── Wiring ── */
/* Radio only: the vehicle year/make/model text field also uses name="vehicle",
   and letting its change event set state.vehicle made estimates $NaN. */
$$('input[type="radio"][name="vehicle"]').forEach(function(r){
  r.addEventListener('change', function(){ state.vehicle = r.value; render(); });
});
$$('input[type="radio"][name="service"]').forEach(function(r){
  r.addEventListener('change', function(){ state.service = r.value; hideStepError(); render(); });
});
$('#addonGlass').addEventListener('change', function(e){ state.glass = e.target.checked; render(); });
$('#addonStain').addEventListener('change', function(e){
  state.stain = e.target.checked;
  $('#stainAreasRow').classList.toggle('show', state.stain);
  render();
});
$('#addonMobile').addEventListener('change', function(e){
  state.mobile = e.target.checked;
  if(state.mobile) setLocation('mobile');
  render();
});
$('#areasMinus').addEventListener('click', function(){
  state.stainAreas = Math.max(1, state.stainAreas - 1);
  $('#areasOut').textContent = state.stainAreas; render();
});
$('#areasPlus').addEventListener('click', function(){
  state.stainAreas = Math.min(4, state.stainAreas + 1);
  $('#areasOut').textContent = state.stainAreas; render();
});
function setLocation(loc){
  state.location = loc;
  $$('input[name="location"]').forEach(function(r){ r.checked = r.value === loc; });
  $('#mobileAddrField').classList.toggle('show', loc === 'mobile');
  if(loc === 'mobile' && !state.mobile){
    state.mobile = true; $('#addonMobile').checked = true;
  }
  if(loc === 'shop' && state.mobile){
    state.mobile = false; $('#addonMobile').checked = false;
  }
  render();
}
$$('input[name="location"]').forEach(function(r){
  r.addEventListener('change', function(){ setLocation(r.value); });
});
['bkName','bkPhone','bkEmail','bkVehicle','bkDate','bkAddress'].forEach(function(id){
  document.getElementById(id).addEventListener('input', function(){ setInvalid(id, false); });
});
$('#bkBack').addEventListener('click', function(){ if(state.step > 1) showStep(state.step - 1, true); });
form.addEventListener('submit', function(e){ e.preventDefault(); next(); });

/* Date min = today */
var d = new Date();
var iso = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
document.getElementById('bkDate').min = iso;

/* Preselect from URL: /book/?service=full|interior|exterior|ceramic|mobile */
var params = new URLSearchParams(window.location.search);
var pre = params.get('service');
if(pre === 'mobile'){
  state.mobile = true; $('#addonMobile').checked = true; setLocation('mobile');
} else if(pre && SERVICES[pre]){
  state.service = pre;
  var radio = document.querySelector('input[name="service"][value="' + pre + '"]');
  if(radio) radio.checked = true;
}
if(params.get('vehicle') === 'truck'){
  state.vehicle = 'truck';
  document.querySelector('input[name="vehicle"][value="truck"]').checked = true;
}

$$('input[type="radio"][name="payment"]').forEach(function(r){
  r.addEventListener('change', function(){
    state.payment = r.value;
    if(state.step === 3) renderReview();
    render();
  });
});

/* Return from Stripe Checkout: /book/?paid=success|cancelled */
var paid = params.get('paid');
if(paid === 'success' || paid === 'cancelled'){
  var banner = $('#bkPayBanner');
  banner.hidden = false;
  banner.innerHTML = paid === 'success'
    ? '<strong>Payment received — thank you!</strong> Your booking request was sent and your payment is in. ' +
      'Jack\u2019s Detailing LLC will confirm your exact appointment by phone, text or email. Questions? Call or text ' +
      '<a href="tel:+13158540331">315-854-0331</a>.'
    : '<strong>Payment not completed.</strong> No charge was made. If you already sent the booking request, it may still be with us — ' +
      'call or text <a href="tel:+13158540331">315-854-0331</a> to confirm, or complete the form below to book.';
  banner.scrollIntoView({behavior:'smooth', block:'center'});
}

if(PAYMENTS_ENABLED){
  var payFs = $('#bkPayFieldset'); if(payFs) payFs.hidden = false;
  var revH = $('#bkReviewHeading'); if(revH) revH.textContent = 'Review & Pay';
}

/* Agreement wiring */
initialInputs().forEach(function(i){
  i.addEventListener('input', function(){
    i.value = i.value.replace(/[^A-Za-z]/g,'').toUpperCase();
    i.closest('.bk-agree-sec').classList.remove('missing');
    renderAgreement();
  });
});
document.getElementById('bkSignName').addEventListener('input', function(){
  this.closest('.bk-field').classList.remove('missing'); renderAgreement();
});
document.getElementById('bkAgreeCheck').addEventListener('change', function(){
  document.querySelector('.bk-agree-check').classList.remove('missing'); renderAgreement();
});
$('#bkAgreeExpand').addEventListener('click', function(){
  var sc = $('#bkAgreeScroll'), open = sc.classList.toggle('expanded');
  this.setAttribute('aria-expanded', open ? 'true' : 'false');
  this.textContent = open ? 'Collapse agreement' : 'Expand agreement';
});
document.getElementById('bkSignDate').value = agreementDateText();
renderAgreement();

render();
showStep(1, false, true);
})();
