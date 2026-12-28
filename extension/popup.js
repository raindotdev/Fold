const $ = id => document.getElementById(id);
const ask = (type,data={}) => chrome.runtime.sendMessage({type,...data});
let tab, page, busy=false, timer;
function status(text,error=false) {
  $('status').textContent=text;
  $('status').classList.toggle('error',error);
}
function boxes() { return [...$('files').querySelectorAll('input')]; }
function selected() { return boxes().filter(b=>b.checked).map(b=>b.value); }
function update() {
  const count=selected().length, total=boxes().length;
  $('count').textContent=count ? count+' of '+total+' selected' : total+(total===1?' file':' files');
  $('all').textContent=count===total?'Deselect all':'Select all';
  $('action').textContent=count ? 'Download '+count+(count===1?' file':' files') : 'Download selected';
  $('action').disabled=!count;
}
function showJob(j) {
  $('current').hidden=$('show').hidden=true;
  $('action').classList.remove('download');
  busy=j.running;
  $('list').hidden=true;
  $('refresh').disabled=busy;
  $('subject').textContent=j.subject;
  $('topic').textContent=j.topic;
  $('bar').hidden=false;
  $('bar').max=j.titles.length;
  $('bar').value=j.done;
  status([j.phase+' · '+j.done+' of '+j.titles.length+' saved',j.current,j.error].filter(Boolean).join('\n'),!!j.error);
  $('action').textContent=busy?(j.stop?'Stopping…':'Stop queue'):'Return to list';
  $('action').disabled=busy && !!j.stop;
  if (busy) timer=setTimeout(async()=>{
    const next=await ask('status');
    if (next) showJob(next);
    else {busy=false; $('refresh').disabled=false; status('Queue lost. Check Chrome Downloads.',true);}
  },600);
}
async function load(initial=false) {
  clearTimeout(timer);
  $('current').hidden=$('show').hidden=true;
  $('action').classList.add('download');
  $('action').textContent='Download selected';
  $('action').disabled=true;
  $('list').hidden=$('bar').hidden=true;
  $('files').replaceChildren();
  const j=await ask('status');
  if (j?.running || (initial && j?.tab===tab)) return showJob(j);
  await chrome.action.setBadgeText({text:''});
  page=await chrome.tabs.sendMessage(tab,{type:'scan'}).catch(()=>null);
  if (!page) return status('Open a Parul University classroom topic. Reload the portal tab once after installing.');
  $('subject').textContent=page.subject || 'Study materials';
  $('topic').textContent=page.topic || '';
  if (page.viewer) {
    if (!page.current || !page.subject || !page.topic) return status('Wait for the viewer to load. Fold supports PDFs and original Word files on the university CDN.');
    $('current').hidden=$('show').hidden=false;
    $('current').replaceChildren(fileTitle(page.current));
    const word=/\.docx?$/i.test(page.current);
    $('action').textContent=word?'Download Word file':'Download this PDF';
    $('action').disabled=false;
    return status(word?'Save the original Word document.':'Fold reopens the PDF to verify it, then returns to the topic.');
  }
  if (!page.subject || !page.topic || !page.titles?.length) return status(page.links?'Open the Word link in the portal, then open Fold to download it.':'Open a topic with PDFs or a Word document, then refresh.');
  for (const title of page.titles) {
    const label=document.createElement('label'), box=document.createElement('input');
    label.style.setProperty('--delay',Math.min(5,$('files').childElementCount)*22+'ms');
    box.type='checkbox'; box.value=title;
    label.append(fileTitle(title),box);
    $('files').append(label);
  }
  $('list').hidden=false;
  status(page.links?'Open Word links once in the portal to include them here.':'Keep this topic open until downloads finish.');
  update();
}
function fileTitle(name) {
  const title=document.createElement('span');
  title.className='title';
  title.textContent=name;
  return title;
}
$('all').onclick=()=>{
  const select=selected().length!==boxes().length;
  for(const b of boxes()) b.checked=select;
  update();
};
$('files').onchange=update;
$('refresh').onclick=()=>{
  $('refresh').classList.add('spinning');
  load();
};
$('refresh').onanimationend=()=>$('refresh').classList.remove('spinning');
$('action').onclick=async()=>{
  if (busy) return ask('stop');
  if (!$('bar').hidden) return load();
  $('action').disabled=true;
  showJob(await ask('start',{tab,subject:page.subject,topic:page.topic,titles:page.viewer?[page.current]:selected()}));
};
chrome.tabs.query({active:true,currentWindow:true}).then(([t])=>{tab=t.id;load(true);});

$('show').onclick=async()=>{
  $('show').disabled=$('action').disabled=true;
  const result=await chrome.tabs.sendMessage(tab,{type:'back',title:page.current,topic:page.topic,subject:page.subject}).catch(()=>null);
  $('show').disabled=false;
  if (result?.ok) return load();
  status(result?.error || 'Reload the portal tab and try again.',true);
};

function toggleGuide(open) {
  $('guide').hidden = !open;
  document.querySelector('main').hidden = open;
  $('refresh').hidden = open;
  $('help').setAttribute('aria-expanded', String(open));
  $('help').textContent = open ? 'Done' : 'How to use';
  window.scrollTo(0, 0);
  $('help').focus({preventScroll:true});
}
$('help').onclick = () => toggleGuide($('guide').hidden);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('guide').hidden) {
    event.preventDefault();
    toggleGuide(false);
  }
});
