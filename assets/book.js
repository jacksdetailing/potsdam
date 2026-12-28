(function(){
'use strict';
/* ── Frictionless booking (2026-12-26) ─────────────────────────────
   Homepage + /book/ share this one-screen flow. Vehicle/service are
   preselected to the common case, the calendar prices every date,
   and one terms checkbox replaces the old multi-step agreement.
   Calendar prices are shown as totals only, with no labels or
   explanations for differences between dates.
   PAYMENTS_ENABLED stays false until live Stripe is verified; the
   staged deposit/pay-in-full choice returns by flipping this line. */
var PAYMENTS_ENABLED = false;
var WINDOW_DAYS = 4;
var PRICE_MULTIPLIER = 1.20;
var AGREEMENT_VERSION = '2026-12-26 (v4)';

/* Web3Forms public access keys. Booking recipients: internal primary
   + productions@ copy + admin@jacksdetailingllc.com copy. Jack's
   personal copy remains paused/empty until JD says to wire it. */
var WEB3FORMS_ACCESS_KEY = 'bce4e5fc-6a74-4d88-89c8-7cbec038da0c';
var WEB3FORMS_COPY_ACCESS_KEY = 'be1dfd64-6002-4595-94b7-a8a01b20f969';
var WEB3FORMS_JACK_ACCESS_KEY = '';
var WEB3FORMS_ADMIN_ACCESS_KEY = '02f46104-ba0f-4fbb-a36a-082988b88ef9';

var SERVICES = {
  full:     { name:'Full Detail',      car:200, truck:250, from:false },
  interior: { name:'Interior Only',    car:150, truck:185, from:false },
  exterior: { name:'Exterior Only',    car:50,  truck:75,  from:false },
  ceramic:  { name:'Ceramic Coating',  car:500, truck:600, from:true }
};
var ADDONS = {
  glass: { name:'Glass Coating', price:100 },
  stain: { name:'Stain Removal', price:40 }
};

var form = document.getElementById('bookingForm');
if(!form) return;

var state = {
  vehicle:'car', service:'full',
  glass:false, stain:false, stainAreas:1,
  location:'shop', window:'Flexible', payment:'deposit',
  selectedDate:null, monthOffset:0, promo:null
};

var $ = function(s,r){ return (r||document).querySelector(s); };
function track(name,params){
  try{
    var data=params||{};
    data.page_path=window.location.pathname;
    if(window.gtag) window.gtag('event',name,data);
    else { window.dataLayer=window.dataLayer||[]; window.dataLayer.push(Object.assign({event:name},data)); }
  }catch(e){}
}
function funnelParams(extra){
  var base={vehicle:state.vehicle,service:state.service,service_name:SERVICES[state.service].name};
  if(state.selectedDate) base.booking_date=dateKey(state.selectedDate);
  return Object.assign(base,extra||{});
}
var $$ = function(s,r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); };
function money(n){ return '$' + n.toLocaleString('en-US'); }
function round5(n){ return Math.round(n/5)*5; }
function fieldValue(id){ var el=document.getElementById(id); return el ? el.value.trim() : ''; }
function escapeHtml(s){ return String(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

/* Business-local "today" so the four-day window does not shift for a
   customer browsing from another timezone. */
function businessToday(){
  try{
    var parts = new Intl.DateTimeFormat('en-US',{
      timeZone:'America/New_York', year:'numeric', month:'numeric', day:'numeric'
    }).formatToParts(new Date());
    var y,m,d;
    parts.forEach(function(p){
      if(p.type==='year') y=+p.value;
      if(p.type==='month') m=+p.value;
      if(p.type==='day') d=+p.value;
    });
    return new Date(y,m-1,d);
  }catch(e){
    var now=new Date(); return new Date(now.getFullYear(),now.getMonth(),now.getDate());
  }
}
var TODAY = businessToday();
function dateKey(date){
  return date.getFullYear() + '-' + String(date.getMonth()+1).padStart(2,'0') + '-' + String(date.getDate()).padStart(2,'0');
}
function parseDateKey(key){
  if(!key) return null;
  var p=key.split('-'); return new Date(+p[0],+p[1]-1,+p[2]);
}
function dayDiff(date){
  var a=new Date(TODAY.getFullYear(),TODAY.getMonth(),TODAY.getDate());
  var b=new Date(date.getFullYear(),date.getMonth(),date.getDate());
  return Math.round((b-a)/86400000);
}
function prettyDate(date){
  return date.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'});
}
function shortDate(date){
  return date.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
}

function servicePrice(){ return SERVICES[state.service][state.vehicle]; }
function addonsTotal(){ return (state.glass?ADDONS.glass.price:0) + (state.stain?ADDONS.stain.price*state.stainAreas:0); }
function standardTotal(){ return servicePrice() + addonsTotal(); }
function adjustedTotal(){ return round5(standardTotal()*PRICE_MULTIPLIER); }
function totalForDate(date){ var d=dayDiff(date); return d>=0 && d<WINDOW_DAYS ? adjustedTotal() : standardTotal(); }
function selectedTotal(){ return state.selectedDate ? totalForDate(state.selectedDate) : null; }
function promoDiscountFor(total){
  if(!state.promo || total==null) return 0;
  var d = state.promo.type==='Percent' ? Math.round(total*state.promo.amount)/100 : state.promo.amount;
  return Math.min(Math.round(d*100)/100, total);
}
function discountedTotal(total){
  if(total==null) return null;
  return Math.max(0, Math.round((total-promoDiscountFor(total))*100)/100);
}
function estimateTextFor(total){
  if(total==null) return 'Pick a date';
  return (SERVICES[state.service].from?'from ':'') + money(total) + (state.location==='mobile'?' + mobile':'');
}
function paymentAmount(){
  var total=discountedTotal(selectedTotal() || standardTotal());
  return state.payment==='deposit' ? Math.min(50,total) : total;
}

function renderServicePrices(){
  $$('.bk-price-amt').forEach(function(el){
    var key=el.getAttribute('data-service');
    if(SERVICES[key]) el.textContent=(SERVICES[key].from?'from ':'')+money(SERVICES[key][state.vehicle]);
  });
}

function renderCalendar(){
  var cal=$('#bkCalendar'), label=$('#bkMonthLabel');
  if(!cal || !label) return;
  var first=new Date(TODAY.getFullYear(),TODAY.getMonth()+state.monthOffset,1);
  var year=first.getFullYear(), month=first.getMonth();
  label.textContent=first.toLocaleDateString('en-US',{month:'long',year:'numeric'});
  $('#bkPrevMonth').disabled = state.monthOffset<=0;
  $('#bkNextMonth').disabled = state.monthOffset>=2;

  var startDow=first.getDay();
  var daysInMonth=new Date(year,month+1,0).getDate();
  /* Current month starts at this week, not with rows of past dates. */
  var firstVisibleDay = state.monthOffset===0 ? Math.max(1,TODAY.getDate()-TODAY.getDay()) : 1;
  var firstVisibleDow = new Date(year,month,firstVisibleDay).getDay();
  var html='';
  for(var i=0;i<firstVisibleDow;i++) html+='<span class="qb-day blank" aria-hidden="true"></span>';
  for(var day=firstVisibleDay;day<=daysInMonth;day++){
    var date=new Date(year,month,day);
    var diff=dayDiff(date);
    var past=diff<0;
    var selected=state.selectedDate && dateKey(date)===dateKey(state.selectedDate);
    var price=totalForDate(date);
    var dow=date.toLocaleDateString('en-US',{weekday:'short'});
    var aria=prettyDate(date)+', '+(SERVICES[state.service].from?'from ':'')+money(price);
    html += '<button type="button" class="qb-day'+(diff===0?' today':'')+(selected?' selected':'')+'"'+
      ' data-date="'+dateKey(date)+'" role="radio" aria-checked="'+(selected?'true':'false')+'"'+
      ' aria-label="'+escapeHtml(aria)+'" tabindex="'+((selected || (!state.selectedDate && diff===0))?'0':'-1')+'"'+(past?' disabled':'')+'>'+
      '<span class="dow">'+dow+'</span><span class="dom">'+day+'</span>'+
      (past?'':'<span class="price">'+(SERVICES[state.service].from?'<span class="from">from</span>':'')+'<span>'+money(price)+'</span></span>')+
      '</button>';
  }
  cal.innerHTML=html;
  $$('.qb-day[data-date]',cal).forEach(function(btn){
    btn.addEventListener('click',function(){ selectDate(parseDateKey(btn.getAttribute('data-date')),btn,true); });
    btn.addEventListener('keydown',function(e){ calendarKeydown(e,btn); });
  });
}

function selectDate(date,btn,advance){
  state.selectedDate=date;
  $$('.qb-day[data-date]').forEach(function(b){
    var on=b.getAttribute('data-date')===dateKey(date);
    b.classList.toggle('selected',on);
    b.setAttribute('aria-checked',on?'true':'false');
    b.tabIndex=on?0:-1;
  });
  $('#bkDateError').hidden=true;
  hideError();
  renderSummary();
  track('booking_date_selected',funnelParams({estimate:selectedTotal(),currency:'USD',value:selectedTotal()}));
  if(btn) btn.focus({preventScroll:true});
  if(advance) advanceTo('qbAddonsBlock');
}
function calendarKeydown(e,btn){
  var delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
  if(!delta) return;
  e.preventDefault();
  var date=parseDateKey(btn.getAttribute('data-date'));
  date.setDate(date.getDate()+delta);
  if(dayDiff(date)<0) return;
  var targetMonth=(date.getFullYear()-TODAY.getFullYear())*12+(date.getMonth()-TODAY.getMonth());
  if(targetMonth<0 || targetMonth>2) return;
  if(targetMonth!==state.monthOffset){
    state.monthOffset=targetMonth;
    renderCalendar();
  }
  var next=document.querySelector('.qb-day[data-date="'+dateKey(date)+'"]');
  if(next && !next.disabled) selectDate(date,next);
}

function renderSummary(){
  var rows='';
  rows += '<div class="row"><span>'+escapeHtml(SERVICES[state.service].name)+' · '+(state.vehicle==='truck'?'Truck / SUV / Van':'Car / Sedan')+'</span><span class="amt">'+(SERVICES[state.service].from?'from ':'')+money(servicePrice())+'</span></div>';
  if(state.glass) rows += '<div class="row"><span>+ Glass Coating</span><span class="amt">'+money(ADDONS.glass.price)+'</span></div>';
  if(state.stain) rows += '<div class="row"><span>+ Stain Removal ('+state.stainAreas+(state.stainAreas>1?' areas':' area')+')</span><span class="amt">'+money(ADDONS.stain.price*state.stainAreas)+'</span></div>';
  if(state.location==='mobile') rows += '<div class="row"><span>+ Mobile service</span><span class="amt">varies</span></div>';
  if(state.selectedDate){
    rows += '<div class="row"><span>Preferred date</span><span class="amt">'+escapeHtml(shortDate(state.selectedDate))+' · '+escapeHtml(state.window)+'</span></div>';
  }else{
    rows += '<div class="row"><span>Preferred date</span><span class="amt">Pick a date</span></div>';
  }
  var baseTotal=selectedTotal() == null ? standardTotal() : selectedTotal();
  if(state.promo && promoDiscountFor(baseTotal)>0){
    rows += '<div class="row"><span>Promo '+escapeHtml(state.promo.code)+'</span><span class="amt">−'+money(promoDiscountFor(baseTotal))+'</span></div>';
  }
  $('#bkSummary').innerHTML=rows;
  $('#bkTotal').textContent=estimateTextFor(discountedTotal(baseTotal));
  renderPayment();
}
function renderPayment(){
  if(!PAYMENTS_ENABLED) return;
  var total=discountedTotal(selectedTotal() || standardTotal());
  var name=$('#bkPayDepositName');
  if(name) name.textContent = total<=50 ? 'Pay '+money(total)+' Now' : 'Pay $50 Deposit Now';
  $('#bkSubmitText').textContent = state.payment==='deposit'
    ? 'Send Request & Pay '+money(paymentAmount())
    : 'Send Request & Pay '+estimateTextFor(total);
}
function renderAll(){
  renderServicePrices();
  renderCalendar();
  renderSummary();
}

function setInvalid(id,bad){
  var el=document.getElementById(id);
  if(el) el.closest('.bk-field').classList.toggle('invalid',bad);
  return !bad;
}
function showError(msg){
  var e=$('#bkStepError'); e.textContent=msg; e.classList.add('show');
}
function hideError(){ $('#bkStepError').classList.remove('show'); }
function focusAndScroll(el){
  if(!el) return;
  el.scrollIntoView({behavior:'smooth',block:'center'});
  setTimeout(function(){ el.focus({preventScroll:true}); },350);
}
function validate(){
  hideError();
  var firstBad=null;
  if(!state.selectedDate){
    $('#bkDateError').hidden=false;
    firstBad=document.querySelector('.qb-day.today:not(:disabled)') || document.querySelector('.qb-day[data-date]:not(:disabled)');
  }else{
    $('#bkDateError').hidden=true;
  }
  var checks=[
    ['bkName',fieldValue('bkName').length<2],
    ['bkPhone',fieldValue('bkPhone').replace(/\D/g,'').length<7],
    ['bkEmail',!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fieldValue('bkEmail'))],
    ['bkVehicle',fieldValue('bkVehicle').length<3]
  ];
  if(state.location==='mobile') checks.push(['bkAddress',fieldValue('bkAddress').length<6]);
  checks.forEach(function(c){
    var ok=setInvalid(c[0],c[1]);
    if(!ok && !firstBad) firstBad=document.getElementById(c[0]);
  });
  var termsOk=document.getElementById('bkAgreeCheck').checked;
  $('#bkTermsBox').classList.toggle('invalid',!termsOk);
  if(!termsOk && !firstBad) firstBad=document.getElementById('bkAgreeCheck');
  if(firstBad){
    showError(!state.selectedDate ? 'Please pick a preferred date.' : 'A couple of details need attention — check the highlighted fields.');
    focusAndScroll(firstBad);
    return false;
  }
  return true;
}

function agreementFields(){
  var now=new Date();
  return {
    'Terms previewed':'Reviewed — Jack’s Detailing LLC Service Agreement, version '+AGREEMENT_VERSION+' (request stage; agreement confirmed with appointment/final price)',
    'Terms checkbox':'I understand this is a booking request, and I’ve reviewed the terms — checked',
    'Terms reviewed by':fieldValue('bkName'),
    'Terms reviewed at':now.toLocaleString('en-US',{timeZone:'America/New_York'})+' ET ('+now.toISOString()+')'
  };
}

function submit(){
  if(!validate()) return;
  var btn=$('#bkSubmit');
  if(btn.disabled) return;
  btn.disabled=true; btn.classList.add('loading'); hideError();

  var baseTotal=selectedTotal();
  var total=discountedTotal(baseTotal);
  var payload={
    access_key:WEB3FORMS_ACCESS_KEY,
    subject:'New booking request — '+SERVICES[state.service].name+' — '+fieldValue('bkName'),
    from_name:"Jack's Detailing LLC Website",
    replyto:fieldValue('bkEmail'),
    botcheck:document.getElementById('bkBotcheck').checked,
    'Booking source':window.location.pathname==='/'?'Homepage':'Booking page',
    'Customer name':fieldValue('bkName'),
    'Phone':fieldValue('bkPhone'),
    'Email':fieldValue('bkEmail'),
    'Vehicle type':state.vehicle==='truck'?'Truck / SUV / Van':'Car / Sedan',
    'Vehicle':fieldValue('bkVehicle'),
    'Service':SERVICES[state.service].name,
    'Add-ons':[state.glass?'Glass Coating (+$100)':null,
               state.stain?'Stain Removal ('+state.stainAreas+' area'+(state.stainAreas>1?'s':'')+', +'+money(ADDONS.stain.price*state.stainAreas)+')':null]
              .filter(Boolean).join(', ') || 'None',
    'Mobile service':state.location==='mobile'?'Yes — price varies, confirm before booking':'No',
    'Preferred date':prettyDate(state.selectedDate),
    'Preferred date ISO':dateKey(state.selectedDate),
    'Preferred time window':state.window,
    'Service location':state.location==='mobile'?'Mobile — '+fieldValue('bkAddress'):'At the shop — 6884 NY-56, Potsdam, NY 13676',
    'Price estimate':estimateTextFor(total),
    'Promo code':state.promo ? state.promo.code : 'None',
    'Promo discount':state.promo ? money(promoDiscountFor(baseTotal)) : '$0',
    'Notes / vehicle condition':fieldValue('bkNotes') || '—'
  };
  var agree=agreementFields();
  for(var k in agree) payload[k]=agree[k];
  if(PAYMENTS_ENABLED){
    payload['Payment choice']=state.payment==='deposit'?'Deposit':'Pay in full';
    payload['Payment amount due now']=money(paymentAmount());
  }

  function postToWeb3Forms(accessKey){
    var body={}; for(var key in payload) body[key]=payload[key];
    body.access_key=accessKey;
    return fetch('https://api.web3forms.com/submit',{
      method:'POST',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify(body)
    }).then(function(res){ return res.json().catch(function(){ return {success:res.ok}; }); });
  }
  postToWeb3Forms(WEB3FORMS_COPY_ACCESS_KEY).catch(function(){});
  if(WEB3FORMS_JACK_ACCESS_KEY) postToWeb3Forms(WEB3FORMS_JACK_ACCESS_KEY).catch(function(){});
  if(WEB3FORMS_ADMIN_ACCESS_KEY) postToWeb3Forms(WEB3FORMS_ADMIN_ACCESS_KEY).catch(function(){});

  function showReceived(message){
    form.hidden=true;
    if(message) $('#bkSuccessMsg').innerHTML=message;
    var success=$('#bkSuccess');
    success.hidden=false;
    success.scrollIntoView({behavior:'smooth',block:'center'});
  }

  postToWeb3Forms(WEB3FORMS_ACCESS_KEY)
    .then(function(data){
      if(!(data && data.success)) throw new Error('submit failed');
      track('booking_request_submitted',funnelParams({estimate:total,currency:'USD',value:total,location_type:state.location}));
      if(!PAYMENTS_ENABLED){
        showReceived('Thanks — your booking request is in. Jack’s Detailing LLC will confirm your appointment and final price by text or email. Need us sooner? Text <a href="sms:+13158540331">315-854-0331</a>.');
        return;
      }
      return fetch('/api/create-checkout-session',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          paymentChoice:state.payment,
          promoCode:state.promo ? state.promo.code : '',
          vehicle:state.vehicle,
          service:state.service,
          addons:{glass:state.glass,stainAreas:state.stain?state.stainAreas:0},
          customer:{name:fieldValue('bkName'),email:fieldValue('bkEmail'),phone:fieldValue('bkPhone')},
          booking:{
            date:prettyDate(state.selectedDate),
            dateISO:dateKey(state.selectedDate),
            window:state.window,
            location:state.location==='mobile'?'Mobile — '+fieldValue('bkAddress'):'At the shop',
            vehicleDesc:fieldValue('bkVehicle')
          }
        })
      }).then(function(res){ return res.json().catch(function(){ return {}; }); })
        .then(function(session){
          if(session && session.url){ window.location.href=session.url; return; }
          throw new Error('checkout unavailable');
        })
        .catch(function(){
          showReceived('Thanks — your booking request is in, but online payment couldn’t be started, so <strong>no payment was taken</strong>. Jack’s Detailing LLC will confirm your appointment and payment shortly. Need us sooner? Text <a href="sms:+13158540331">315-854-0331</a>.');
        });
    })
    .catch(function(){
      btn.disabled=false; btn.classList.remove('loading');
      showError('Sorry — your request didn’t go through. Please text us at 315-854-0331, or email admin@jacksdetailingllc.com and we’ll get you booked.');
      focusAndScroll($('#bkStepError'));
    });
}

/* ── Wiring ── */
function advanceTo(id){
  var target=document.getElementById(id);
  if(!target) return;
  var reduce=window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.setTimeout(function(){
    target.scrollIntoView({behavior:reduce?'auto':'smooth',block:'start'});
  },220);
}
$$('input[name="vehicleType"]').forEach(function(r){
  r.addEventListener('change',function(){ state.vehicle=r.value; renderAll(); track('booking_vehicle_selected',funnelParams()); });
  r.addEventListener('click',function(){ advanceTo('qbServiceBlock'); });
});
$$('input[name="service"]').forEach(function(r){
  r.addEventListener('change',function(){ state.service=r.value; renderAll(); track('booking_service_selected',funnelParams()); });
  r.addEventListener('click',function(){ advanceTo('qbDateBlock'); });
});
$('#addonNone').addEventListener('change',function(e){
  if(e.target.checked){
    state.glass=false; state.stain=false;
    $('#addonGlass').checked=false; $('#addonStain').checked=false;
    $('#stainAreasRow').classList.remove('show');
    renderAll();
    track('booking_no_addons_selected',funnelParams());
    advanceTo('qbDetailsBlock');
  }
});
$('#addonGlass').addEventListener('change',function(e){
  state.glass=e.target.checked;
  if(state.glass) $('#addonNone').checked=false;
  renderAll();
  if(state.glass) track('booking_addon_selected',funnelParams({addon:'glass_coating'}));
});
$('#addonStain').addEventListener('change',function(e){
  state.stain=e.target.checked;
  if(state.stain) $('#addonNone').checked=false;
  $('#stainAreasRow').classList.toggle('show',state.stain);
  renderAll();
  if(state.stain) track('booking_addon_selected',funnelParams({addon:'stain_removal'}));
});
$('#areasMinus').addEventListener('click',function(){
  state.stainAreas=Math.max(1,state.stainAreas-1);
  $('#areasOut').textContent=state.stainAreas; renderAll();
});
$('#areasPlus').addEventListener('click',function(){
  state.stainAreas=Math.min(4,state.stainAreas+1);
  $('#areasOut').textContent=state.stainAreas; renderAll();
});
$$('input[name="window"]').forEach(function(r){
  r.addEventListener('change',function(){ state.window=r.value; renderSummary(); });
});
function setLocation(loc){
  state.location=loc;
  $$('input[name="location"]').forEach(function(r){ r.checked=r.value===loc; });
  $('#mobileAddrField').classList.toggle('show',loc==='mobile');
  var note=$('#bkLocationNote');
  if(loc==='mobile'){
    note.textContent='Mobile service on request in the North Country; price confirmed first.';
  }else{
    note.innerHTML='<a class="address-link" href="https://www.google.com/maps/search/?api=1&query=6884%20NY-56%2C%20Potsdam%2C%20NY%2013676" target="_blank" rel="noopener">6884 NY-56, Potsdam, NY 13676</a>';
  }
  renderSummary();
}
$$('input[name="location"]').forEach(function(r){
  r.addEventListener('change',function(){ setLocation(r.value); });
});
$$('input[name="payment"]').forEach(function(r){
  r.addEventListener('change',function(){ state.payment=r.value; renderSummary(); });
});
$('#bkPrevMonth').addEventListener('click',function(){
  if(state.monthOffset>0){ state.monthOffset--; renderCalendar(); }
});
$('#bkNextMonth').addEventListener('click',function(){
  if(state.monthOffset<2){ state.monthOffset++; renderCalendar(); }
});
var detailsStarted=false;
['bkName','bkPhone','bkEmail','bkVehicle','bkAddress'].forEach(function(id){
  document.getElementById(id).addEventListener('input',function(){
    setInvalid(id,false);
    if(!detailsStarted){ detailsStarted=true; track('booking_details_started',funnelParams()); }
  });
});
document.getElementById('bkAgreeCheck').addEventListener('change',function(){
  $('#bkTermsBox').classList.remove('invalid');
});
var promoBtn=document.getElementById('bkPromoApply');
if(promoBtn){
  promoBtn.addEventListener('click',function(){
    var input=document.getElementById('bkPromo');
    var msg=document.getElementById('bkPromoMsg');
    var code=input.value.trim().toUpperCase();
    function show(text,ok){ msg.hidden=false; msg.textContent=text; msg.className='qb-promo-msg '+(ok?'ok':'err'); }
    if(!code){ state.promo=null; renderSummary(); show('Enter a code first.',false); return; }
    promoBtn.disabled=true;
    fetch('/api/promo',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({code:code,total:selectedTotal() || standardTotal(),service:state.service})
    }).then(function(res){ return res.json().catch(function(){ return {}; }); })
      .then(function(data){
        promoBtn.disabled=false;
        if(data && data.valid){
          state.promo={code:data.code,type:data.type,amount:data.amount};
          renderSummary();
          show('Promo applied: −'+money(promoDiscountFor(selectedTotal() || standardTotal()))+'.',true);
          track('booking_promo_applied',funnelParams({promo_code:data.code}));
        }else{
          state.promo=null; renderSummary();
          show((data && data.message) || 'That code isn’t valid.',false);
        }
      })
      .catch(function(){
        promoBtn.disabled=false; state.promo=null; renderSummary();
        show('Promo codes are unavailable right now.',false);
      });
  });
}
form.addEventListener('submit',function(e){ e.preventDefault(); submit(); });

/* Preselect from links such as /book/?service=interior&vehicle=truck. */
var params=new URLSearchParams(window.location.search);
var preService=params.get('service');
if(preService==='mobile'){
  setLocation('mobile');
}else if(preService && SERVICES[preService]){
  state.service=preService;
  var serviceRadio=document.querySelector('input[name="service"][value="'+preService+'"]');
  if(serviceRadio) serviceRadio.checked=true;
}
if(params.get('vehicle')==='truck'){
  state.vehicle='truck';
  document.querySelector('input[name="vehicleType"][value="truck"]').checked=true;
}
var preDate=params.get('date');
if(preDate){
  var parsed=parseDateKey(preDate);
  if(parsed && dayDiff(parsed)>=0){
    var offset=(parsed.getFullYear()-TODAY.getFullYear())*12+(parsed.getMonth()-TODAY.getMonth());
    if(offset>=0 && offset<=2){ state.monthOffset=offset; state.selectedDate=parsed; }
  }
}

if(PAYMENTS_ENABLED){
  var payFieldset=$('#bkPayFieldset');
  if(payFieldset) payFieldset.hidden=false;
}
var paid=params.get('paid');
if(paid==='success' || paid==='cancelled'){
  var banner=$('#bkPayBanner');
  banner.hidden=false;
  banner.innerHTML=paid==='success'
    ? '<strong>Payment received — thank you!</strong> Your booking request was sent and your payment is in. Jack’s Detailing LLC will confirm your exact appointment by text or email. Questions? Text <a href="sms:+13158540331">315-854-0331</a>.'
    : '<strong>Payment not completed.</strong> No charge was made. If you already sent the booking request, it may still be with us — text <a href="sms:+13158540331">315-854-0331</a> to confirm, or complete the form below to book.';
}

renderAll();
})();
