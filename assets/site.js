
(function(){
  var btn=document.getElementById('hamburger'),menu=document.getElementById('mobileMenu');
  if(btn&&menu){btn.addEventListener('click',function(){btn.classList.toggle('open');menu.classList.toggle('open');});
    menu.querySelectorAll('a').forEach(function(a){a.addEventListener('click',function(){btn.classList.remove('open');menu.classList.remove('open');});});}
  var bc=document.getElementById('btnCar'),bt=document.getElementById('btnTruck');
  function setVehicle(t){if(!bc)return;bc.classList.toggle('active',t==='car');bt.classList.toggle('active',t==='truck');
    document.querySelectorAll('.price-car').forEach(function(e){e.style.display=t==='car'?'':'none';});
    document.querySelectorAll('.price-truck').forEach(function(e){e.style.display=t==='truck'?'':'none';});}
  if(bc){bc.addEventListener('click',function(){setVehicle('car');});bt.addEventListener('click',function(){setVehicle('truck');});}
  var items=[].slice.call(document.querySelectorAll('.g-clickable')),ov=document.getElementById('lbOverlay');
  if(ov&&items.length){var cur=0,im=document.getElementById('lbImg'),cap=document.getElementById('lbCaption');
    function show(){var s=items[cur].querySelector('img');im.src=s.src;im.alt=s.alt;cap.textContent=s.alt;}
    function open(i){cur=i;show();ov.classList.add('open');document.body.style.overflow='hidden';}
    function close(){ov.classList.remove('open');document.body.style.overflow='';}
    items.forEach(function(el,i){el.addEventListener('click',function(){open(i);});});
    document.getElementById('lbClose').addEventListener('click',close);
    ov.addEventListener('click',function(e){if(e.target===ov)close();});
    document.getElementById('lbPrev').addEventListener('click',function(e){e.stopPropagation();cur=(cur-1+items.length)%items.length;show();});
    document.getElementById('lbNext').addEventListener('click',function(e){e.stopPropagation();cur=(cur+1)%items.length;show();});
    document.addEventListener('keydown',function(e){if(!ov.classList.contains('open'))return;
      if(e.key==='Escape')close();if(e.key==='ArrowLeft'){cur=(cur-1+items.length)%items.length;show();}
      if(e.key==='ArrowRight'){cur=(cur+1)%items.length;show();}});}
})();
