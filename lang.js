/* Language picker, shared by the home page and the blog pages */
(function(){
  var LANGS=[['en','gb','English'],['km','kh','ភាសាខ្មែរ'],['fr','fr','Français'],['es','es','Español'],['de','de','Deutsch'],['zh-CN','cn','中文'],['ja','jp','日本語'],['th','th','ไทย'],['vi','vn','Tiếng Việt'],['lo','la','ລາວ'],['ms','my','Bahasa Melayu']];
  var SITE='https://lonely-beach.org/', PROXY='https://lonely--beach-org.translate.goog/';
  var onProxy=/translate\.goog$/.test(location.hostname);
  var qs=new URLSearchParams(location.search);
  function setCookie(v){
    var exp=v?'':'; expires=Thu, 01 Jan 1970 00:00:00 GMT', val=v?'/en/'+v:'';
    document.cookie='googtrans='+val+'; path=/'+exp;
    var h=location.hostname; if(h.indexOf('.')>0){document.cookie='googtrans='+val+'; path=/; domain=.'+h.replace(/^www\./,'')+exp;}
  }
  // ?lang= coming back from the proxy (or a shared link)
  if(!onProxy && qs.has('lang')){var q=qs.get('lang');setCookie(q==='en'?'':q);qs.delete('lang');history.replaceState(null,'',location.pathname+(qs.toString()?'?'+qs:'')+location.hash);}
  function current(){
    if(onProxy) return qs.get('_x_tr_tl')||'en';
    var m=document.cookie.match(/googtrans=\/en\/([^;]+)/); return m?decodeURIComponent(m[1]):'en';
  }
  var cur=current(), info=LANGS.filter(function(l){return l[0]===cur})[0]||LANGS[0];
  var flag=document.getElementById('langFlag'), code=document.getElementById('langCode');
  flag.src='/flags/'+info[1]+'.svg'; code.textContent=info[0].slice(0,2).toUpperCase();
  var panel=document.getElementById('langPanel'), list=document.getElementById('langList'), btn=document.getElementById('langBtn');
  LANGS.forEach(function(l){
    var b=document.createElement('button'); b.type='button'; b.lang=l[0];
    if(l[0]===info[0]) b.setAttribute('aria-current','true');
    b.innerHTML='<img src="/flags/'+l[1]+'.svg" width="28" height="21" alt="" loading="lazy"><span>'+l[2]+'</span>';
    b.onclick=function(){choose(l[0])}; list.appendChild(b);
  });
  function open(){panel.hidden=false;list.querySelector('button').focus()}
  function close(){panel.hidden=true;btn.focus()}
  btn.onclick=open; document.getElementById('langClose').onclick=close;
  panel.addEventListener('click',function(e){if(e.target===panel)close()});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!panel.hidden)close()});
  function proxyUrl(l){return PROXY+location.pathname.slice(1)+'?_x_tr_sl=en&_x_tr_tl='+l+'&_x_tr_hl='+l+location.hash}
  function choose(l){
    if(l===info[0]){close();return}
    if(onProxy){location.href=l==='en'?SITE+location.pathname.slice(1)+'?lang=en'+location.hash:proxyUrl(l);return}
    setCookie(l==='en'?'':l); location.reload();
  }
  if(cur==='en'||onProxy) return;
  // keep names untranslated
  var NAMES=/(Lonely Beach|Coral Island|Koh Rong|Koh Touch|Long Set|Preaek Svay|Sok San|Sihanoukville|Dany|Luis|Martin|Teddy)/g;
  var NAMES1=new RegExp(NAMES.source);
  var w=document.createTreeWalker(document.getElementById('main')||document.body,NodeFilter.SHOW_TEXT,{acceptNode:function(n){return n.parentNode&&!/SCRIPT|STYLE/.test(n.parentNode.nodeName)&&NAMES1.test(n.nodeValue)?1:2}}),nodes=[],n;
  while(n=w.nextNode())nodes.push(n);
  nodes.forEach(function(t){
    var parts=t.nodeValue.split(NAMES); if(parts.length<2)return; var f=document.createDocumentFragment();
    parts.forEach(function(p,i){if(!p)return; if(i%2){var s=document.createElement('span');s.className='notranslate';s.translate=false;s.textContent=p;f.appendChild(s)}else f.appendChild(document.createTextNode(p))});
    t.parentNode.replaceChild(f,t);
  });
  window.gtInit=function(){new google.translate.TranslateElement({pageLanguage:'en',autoDisplay:false},'gt_el')};
  var done=false;
  function fallback(){if(done)return;done=true;location.replace(proxyUrl(cur))}
  var s=document.createElement('script'); s.src='https://translate.google.com/translate_a/element.js?cb=gtInit'; s.async=true; s.onerror=fallback;
  document.head.appendChild(s);
  setTimeout(function(){if(!(window.google&&google.translate&&google.translate.TranslateElement))fallback();else done=true},9000);
})();
