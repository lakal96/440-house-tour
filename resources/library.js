'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const token=/^[a-zA-Z0-9_-]{43}$/;
  const home=new URL('../',location.href), here=new URL('./',location.href);
  const modal=$('reader');
  const input=$('inv');
  let key,docs=[],active,number=0,revision=0,currentURL,chosen='All',tourOnly=false;
  const notice=t=>{$('notice').textContent=t;};
  const ui=(tag,cl,text)=>{const e=document.createElement(tag);e.className=cl;e.textContent=text;return e};
  async function get(id){
    if(!/^(library|[ds]\d+)$/.test(id))throw Error();
    const response=await fetch('./'+id+'.bin',{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error();
    const ab=await response.arrayBuffer();
    return crypto.subtle.decrypt({name:'AES-GCM',iv:ab.slice(0,12),additionalData:new TextEncoder().encode('library-v1/'+id)},key,ab.slice(12));
  }
  function feedback(t){if(modal.open){$('loading').textContent=t;return}notice(t)}
  async function download(doc,button){
    const before=button.textContent;button.disabled=true;button.textContent='Loading…';notice('');
    try{
      const bytes=await get(doc.id);
      const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
      const a=document.createElement('a');a.download=doc.name;a.href=url;a.rel='noopener';a.target='_blank';document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),120000);
    }catch{
      if(modal.open){$('sheet').hidden=true}
      feedback('Unable to download. Check your connection and try again.');
    }finally{button.disabled=false;button.textContent=before}
  }
  function zoom(big){
    $('sheet').classList.toggle('big',big);$('zoom').textContent=big?'Fit page':'Zoom in';
    $('stage').scrollTo(0,0);
  }
  function clear(){revision++;$('sheet').hidden=true;$('sheet').removeAttribute('src');if(currentURL)URL.revokeObjectURL(currentURL);currentURL=null}
  async function show(i){
    if(i<0||i>=active.pages.length)return;
    clear();zoom(false);number=i;
    const job=revision;
    $('loading').textContent='Opening page…';
    $('page').textContent=(i+1)+' / '+active.pages.length;
    $('prev').disabled=i===0;$('next').disabled=i===active.pages.length-1;
    try{
      const data=await get(active.pages[i]);
      if(job!==revision)return;
      currentURL=URL.createObjectURL(new Blob([data],{type:'image/webp'}));
      const img=$('sheet');img.alt=active.title+', page '+(i+1);img.src=currentURL;
      await img.decode();
      if(job!==revision)return;
      $('loading').textContent='';img.hidden=false;
    }catch{if(job===revision)$('loading').textContent='Preview unavailable. Try Get PDF to see the original.'}
  }
  function preview(doc){
    active=doc;$('fileTitle').textContent=doc.title;modal.showModal();show(0);
  }
  function render(){
    const rows=docs.filter(d=>chosen==='All'||d.group===chosen);
    $('count').textContent=rows.length+(rows.length===1?' file':' files');
    $('collection').replaceChildren(...rows.map(doc=>{
      const card=document.createElement('article'),body=document.createElement('div');
      const cover=ui('button','cover','');cover.setAttribute('aria-label','Preview '+doc.title);
      const img=document.createElement('img');img.alt='';img.src='data:image/webp;base64,'+doc.cover;cover.append(img);
      body.append(ui('div','tag',doc.code+'   /   '+doc.group+'   /   '+doc.pages.length+' pages'),ui('h2','',doc.title),ui('p','description',doc.description));
      const actions=ui('div','actions',''),see=ui('button','primary','Preview'),save=ui('button','','PDF ↓  '+(doc.size/1000000).toFixed(1)+' MB');
      save.setAttribute('aria-label','Download '+doc.title+' PDF');cover.onclick=see.onclick=()=>preview(doc);save.onclick=()=>download(doc,save);
      actions.append(see,save);card.append(cover,body,actions);return card;
    }));
  }
  async function enter(text){
    if(!token.test(text)){notice('Check that the link includes the full invitation after the # sign.');return}
    if(!globalThis.crypto?.subtle){notice('Please open this invitation in a current browser over HTTPS.');return}
    try{
      notice('Opening the collection…');
      key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0)),{name:'AES-GCM'},false,['decrypt']);
      docs=JSON.parse(new TextDecoder().decode(await get('library')));
      if(!Array.isArray(docs)||docs.length!==7)throw Error();
      $('heading').textContent='Drawing library';
      $('subtitle').textContent='Review the full drawing set or choose a trade pack. Download the blank pricing form to prepare a quote.';
      $('mode').textContent='Guest access';$('gate').hidden=true;$('library').hidden=false;$('lock').hidden=false;
      render();notice('');
    }catch{key=null;docs=[];notice('Could not open this invitation. Check the complete link and your connection.')}
  }
  $('filters').onclick=e=>{
    if(!e.target.dataset.filter)return;
    chosen=e.target.dataset.filter;
    for(const el of $('filters').children)el.setAttribute('aria-pressed',el===e.target?'true':'false');
    render()
  };
  $('prev').onclick=()=>show(number-1);$('next').onclick=()=>show(number+1);
  $('close').onclick=()=>modal.close();modal.onclose=()=>{clear();active=null};
  modal.onkeydown=e=>{if(e.key==='ArrowLeft')show(number-1);if(e.key==='ArrowRight')show(number+1)};
  $('zoom').onclick=$('sheet').onclick=()=>zoom(!$('sheet').classList.contains('big'));
  $('save').onclick=()=>download(active,$('save'));
  $('lock').onclick=()=>{history.replaceState(null,'',here.pathname);location.reload()};
  $('tour').onclick=()=>{
    $('gate').hidden=false;
    tourOnly=!!docs.length;
    input.value='';input.focus();input.placeholder='Paste your tour link';
    $('gate').scrollIntoView({block:'center'});
  };
  $('unlock').onsubmit=e=>{
    e.preventDefault();let value=input.value.trim();input.value='';
    try{
      const dest=new URL(value);
      if(dest.origin!==location.origin||!token.test(dest.hash.slice(1)))throw Error();
      if(dest.pathname===home.pathname){location.assign(home.href+dest.hash);return}
      if(dest.pathname!==here.pathname||tourOnly)throw Error();
      if(dest.hash===location.hash)enter(dest.hash.slice(1));else location.replace(here.href+dest.hash);
    }catch{notice(tourOnly?'Paste the original full walkthrough link.':'Paste the complete 440 House invitation, including https and the # sign.')}
  };
  window.addEventListener('hashchange',()=>location.reload());
  if(location.hash)enter(location.hash.slice(1));
})();
