
(function(){
  var btn=document.getElementById('hamburger'),menu=document.getElementById('mobileMenu');
  if(btn&&menu){btn.setAttribute('aria-expanded','false');btn.addEventListener('click',function(){var o=menu.classList.toggle('open');btn.classList.toggle('open',o);btn.setAttribute('aria-expanded',o?'true':'false');});
    menu.querySelectorAll('a').forEach(function(a){a.addEventListener('click',function(){btn.classList.remove('open');menu.classList.remove('open');btn.setAttribute('aria-expanded','false');});});}
  var bc=document.getElementById('btnCar'),bt=document.getElementById('btnTruck');
  function setVehicle(t){if(!bc||!bt)return;bc.classList.toggle('active',t==='car');bt.classList.toggle('active',t==='truck');
    document.querySelectorAll('.price-car').forEach(function(e){e.style.display=t==='car'?'':'none';});
    document.querySelectorAll('.price-truck').forEach(function(e){e.style.display=t==='truck'?'':'none';});}
  if(bc&&bt){bc.addEventListener('click',function(){setVehicle('car');});bt.addEventListener('click',function(){setVehicle('truck');});}
  var items=[].slice.call(document.querySelectorAll('.g-clickable')),ov=document.getElementById('lbOverlay');
  if(ov&&items.length){var cur=0,im=document.getElementById('lbImg'),cap=document.getElementById('lbCaption');
    function show(){var s=items[cur].querySelector('img');im.src=s.src;im.alt=s.alt;cap.textContent=s.alt;}
    function open(i){cur=i;show();ov.classList.add('open');document.body.style.overflow='hidden';}
    function close(){ov.classList.remove('open');document.body.style.overflow='';}
    items.forEach(function(el,i){var img=el.querySelector('img');el.setAttribute('tabindex','0');el.setAttribute('role','button');if(img)el.setAttribute('aria-label','View photo: '+img.alt);el.addEventListener('click',function(){open(i);});el.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();open(i);}});});
    document.getElementById('lbClose').addEventListener('click',close);
    ov.addEventListener('click',function(e){if(e.target===ov)close();});
    document.getElementById('lbPrev').addEventListener('click',function(e){e.stopPropagation();cur=(cur-1+items.length)%items.length;show();});
    document.getElementById('lbNext').addEventListener('click',function(e){e.stopPropagation();cur=(cur+1)%items.length;show();});
    document.addEventListener('keydown',function(e){if(!ov.classList.contains('open'))return;
      if(e.key==='Escape')close();if(e.key==='ArrowLeft'){cur=(cur-1+items.length)%items.length;show();}
      if(e.key==='ArrowRight'){cur=(cur+1)%items.length;show();}});}
})();

/* High-end polish (2026-12-19): reveal-on-scroll, subtle parallax, header shadow.
   Safeguards: prefers-reduced-motion = no motion; parallax only on wide
   screens with a fine pointer (never touch/mobile); content visible without JS. */
(function(){
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var nav = document.querySelector('body > nav');

  /* Reveal on scroll (once, staggered within a group) */
  if(!reduced && 'IntersectionObserver' in window){
    var targets = document.querySelectorAll(
      '.min-section > h2, .min-svc, .min-addons, .min-more, .review-card, ' +
      '.min-gallery a, .min-final, .service-card, .price-box, .split-photo, ' +
      '.cta-band, .page-hero h1, .page-hero .lede');
    if(targets.length){
      document.documentElement.classList.add('js-reveal');
      var io = new IntersectionObserver(function(entries){
        entries.forEach(function(en){
          if(en.isIntersecting){ en.target.classList.add('in'); io.unobserve(en.target); }
        });
      }, {threshold: 0.1, rootMargin: '0px 0px -6% 0px'});
      var seen = new Map();
      targets.forEach(function(el){
        var parent = el.parentElement;
        var i = seen.get(parent) || 0; seen.set(parent, i + 1);
        el.classList.add('reveal');
        el.style.transitionDelay = Math.min(i, 4) * 70 + 'ms';
        io.observe(el);
      });
      /* Failsafe: never leave anything hidden */
      setTimeout(function(){
        document.querySelectorAll('.reveal:not(.in)').forEach(function(el){
          var r = el.getBoundingClientRect();
          if(r.top < window.innerHeight) el.classList.add('in');
        });
      }, 1600);
    }
  }

  /* Parallax + header shadow, rAF-throttled, transform/background only */
  var fineWide = window.matchMedia &&
    window.matchMedia('(min-width: 821px) and (hover: hover) and (pointer: fine)').matches;
  var pxItems = [];   /* {el, factor, max, base} */
  var bands = [];
  if(!reduced && fineWide){
    document.documentElement.classList.add('px-on');
    var heroImg = document.querySelector('.min-hero-img');
    if(heroImg && heroImg.parentElement){
      var wrap = document.createElement('div');
      wrap.className = 'px-wrap';
      heroImg.parentElement.insertBefore(wrap, heroImg);
      wrap.appendChild(heroImg);
      pxItems.push({el: heroImg, factor: 0.055, max: 26, base: 'scale(1.12)'});
    }
    document.querySelectorAll('.min-gallery img').forEach(function(img){
      pxItems.push({el: img, factor: 0.03, max: 12, base: 'scale(1.07)'});
    });
    document.querySelectorAll('.min-final, .cta-band').forEach(function(b){ bands.push(b); });
  }

  var ticking = false;
  function update(){
    ticking = false;
    if(nav){
      var hero=document.querySelector('.min-hero');
      var threshold=hero ? Math.max(24, hero.offsetTop + hero.offsetHeight - 120) : 24;
      nav.classList.toggle('scrolled', window.scrollY > threshold);
    }
    if(reduced || !fineWide) return;
    var vh = window.innerHeight;
    pxItems.forEach(function(it){
      var r = it.el.getBoundingClientRect();
      if(r.bottom < -80 || r.top > vh + 80) return;
      var offset = (r.top + r.height / 2 - vh / 2) * -it.factor;
      offset = Math.max(-it.max, Math.min(it.max, offset));
      it.el.style.transform = it.base + ' translateY(' + offset.toFixed(1) + 'px)';
    });
    bands.forEach(function(b){
      var r = b.getBoundingClientRect();
      if(r.bottom < 0 || r.top > vh) return;
      var p = 30 + ((vh - r.top) / (vh + r.height)) * 40; /* 30% -> 70% */
      b.style.backgroundPosition = '50% ' + p.toFixed(1) + '%';
    });
  }
  function request(){ if(!ticking){ ticking = true; requestAnimationFrame(update); } }
  window.addEventListener('scroll', request, {passive: true});
  window.addEventListener('resize', request, {passive: true});
  update();
})();


(function(){
  document.addEventListener('click',function(e){
    var btn=e.target.closest('[data-copy-address]');
    if(!btn) return;
    var text=btn.getAttribute('data-copy-address');
    var original=btn.innerHTML;
    function done(){
      btn.innerHTML='Copied';
      btn.classList.add('copied');
      setTimeout(function(){ btn.innerHTML=original; btn.classList.remove('copied'); },1800);
    }
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(done).catch(function(){ fallback(); });
    }else fallback();
    function fallback(){
      var ta=document.createElement('textarea');
      ta.value=text; ta.style.position='fixed'; ta.style.opacity='0';
      document.body.appendChild(ta); ta.select();
      try{ document.execCommand('copy'); done(); }catch(err){}
      ta.remove();
    }
  });
})();


(function(){
  function track(name,params){
    try{
      if(window.gtag) window.gtag('event',name,params||{});
      else { window.dataLayer=window.dataLayer||[]; window.dataLayer.push(Object.assign({event:name},params||{})); }
    }catch(e){}
  }
  document.addEventListener('click',function(e){
    var a=e.target.closest('a');
    if(a){
      var href=a.getAttribute('href')||'';
      var label=(a.textContent||'').replace(/\s+/g,' ').trim().slice(0,60);
      if(href==='#book' || href==='/book/' || href.indexOf('/book/?')===0){
        track('book_now_click',{link_text:label,link_url:href,page_path:window.location.pathname});
      }else if(href.indexOf('sms:')===0){
        track('text_click',{link_text:label,page_path:window.location.pathname});
      }else if(a.classList.contains('address-link')){
        track('address_click',{page_path:window.location.pathname});
      }
    }
    if(e.target.closest('[data-copy-address]')){
      track('copy_address',{page_path:window.location.pathname});
    }
  });
})();
