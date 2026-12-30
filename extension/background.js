importScripts('rules.js');
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
let job = null;
let viewerSaving = false;
const fail = message => { throw new Error(message); };
async function send(tab, message) {
  const answer = await chrome.tabs.sendMessage(tab,message).catch(() => null);
  if (!answer) fail('Refresh the classroom tab and reopen Fold.');
  if (answer.error) fail(answer.error);
  return answer;
}
async function save(url, filename) {
  if (!allowedSource(url) || fileType(url)!==fileType(filename)) fail('Unapproved file address. Queue stopped.');
  const id = await chrome.downloads.download({url, filename, conflictAction:'uniquify', saveAs:false})
    .catch(() => fail('Chrome refused the download. Check Downloads.'));
  for (;;) {
    const [item] = await chrome.downloads.search({id});
    if (!item) fail('Download disappeared. Check Chrome Downloads.');
    if (item.state === 'interrupted') fail('Download interrupted · ' + (item.error || 'Unknown error'));
    if ((item.finalUrl && item.finalUrl !== url) || !validMime(fileType(filename),item.mime)) {
      if (item.state === 'in_progress') await chrome.downloads.cancel(id).catch(()=>{});
      fail('Unexpected redirect or file type. Check Chrome Downloads before opening.');
    }
    if (item.state === 'complete') {
      if (item.fileSize === 0) fail('Empty file. Check Chrome Downloads.');
      return;
    }
    await wait(750);
  }
}
async function run(j) {
  // Keep the MV3 worker awake while waiting for a slow viewer response.
  const timer = setInterval(()=>chrome.runtime.getPlatformInfo(),20000);
  try {
    let page = await send(j.tab,{type:'scan'});
    if (page.viewer) {
      if (page.current !== j.titles[0] || page.topic !== j.topic || page.subject !== j.subject)
        fail('Viewer changed. Refresh Fold.');
      if (fileType(page.current)!=='pdf' && j.titles.length===1) {
        const {url}=await send(j.tab,{type:'currentOffice',title:page.current,subject:j.subject,topic:j.topic});
        if (j.stop) { j.phase='Stopped'; return; }
        j.phase='Saving';
        await save(url,savePath(j.subject,page.current));
        j.done=1;
        j.phase='Complete';
        return;
      }
      const returned = await send(j.tab,{type:'back',subject:j.subject,topic:j.topic,title:page.current});
      if (returned.title) j.titles[0] = returned.title;
      page = await send(j.tab,{type:'scan'});
    }
    if (!j.subject || !j.topic || page.subject !== j.subject || page.topic !== j.topic ||
        j.titles.some(t => page.titles.filter(v=>v===t).length !== 1))
      fail('Missing or duplicate titles, or topic changed. Refresh the list.');
    const seen = new Set();
    for (const title of j.titles) {
      if (j.stop) break;
      j.current = title;
      j.phase = 'Opening';
      const info = {title,subject:j.subject,topic:j.topic};
      const {url,name,missing} = await send(j.tab,{...info,type:'resolve'});
      if (missing) {
        (j.missing ??= []).push(title);
      } else if (!j.stop) {
        if (seen.has(url)) fail('Two selections resolved to the same file. Check the topic.');
        seen.add(url);
        j.phase = 'Saving';
        await save(url,savePath(j.subject,name || title));
        j.done++;
      }
      j.phase = 'Returning to topic';
      await send(j.tab,{...info,type:'back'});
      if (!j.stop && j.done + (j.missing?.length || 0) < j.titles.length) {
        j.phase = 'Waiting';
        await wait(1000 + Math.random()*1000);
      }
    }
    j.phase = j.stop ? 'Stopped' : j.missing?.length ? 'Finished with missing files' : 'Complete';
    j.current = '';
  } catch (e) {
    j.phase = 'Stopped';
    j.error = e.message;
  } finally {
    if (j.missing?.length) {
      j.error = [j.error, 'No content URL in the portal: ' + j.missing.join(', ')].filter(Boolean).join('\n');
    }
    clearInterval(timer);
    j.running = false;
    chrome.action.setBadgeBackgroundColor({color:j.error?'#a93427':'#137568'});
    chrome.action.setBadgeText({text:j.error?'!':String(j.done)});
  }
}
async function downloadViewer(tab, selection) {
  if (viewerSaving || job?.running) return {error:'Fold is busy. Try again when the current download finishes.'};
  viewerSaving = true;
  const timer = setInterval(()=>chrome.runtime.getPlatformInfo(),20000);
  try {
    const {url,title,subject} = await send(tab,{type:'viewerDownloadSource',selection});
    await save(url,savePath(subject,title));
    return {ok:true};
  } catch (e) {
    return {error:e.message};
  } finally {
    clearInterval(timer);
    viewerSaving = false;
  }
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
  if (m.type === 'downloadViewer' && s.frameId === 0 && s.url?.startsWith(portalOrigin + '/') &&
      Number.isInteger(s.tab?.id) && Number.isInteger(m.selection)) {
    downloadViewer(s.tab.id,m.selection).then(reply);
    return true;
  }
  if (s.url !== chrome.runtime.getURL('popup.html')) return;
  if (m.type === 'start' && !viewerSaving && !job?.running && m.titles?.length) {
    job = {tab:m.tab, subject:m.subject, topic:m.topic, titles:m.titles, done:0, running:true, phase:'Checking'};
    chrome.action.setBadgeText({text:'…'});
    run(job);
  }
  if (m.type === 'stop' && job?.running) job.stop = true;
  reply(job);
});
