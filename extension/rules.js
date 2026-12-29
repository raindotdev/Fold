const portalOrigin = 'https://elearning.paruluniversity.ac.in';
const cdnOrigin = 'https://edorer-elearning-parul-c5bfac.sgp1.cdn.digitaloceanspaces.com';
function fileType(name) {
  return /\.(pdf|docx?|pptx?)$/i.exec(name)?.[1].toLowerCase();
}
function allowedPDF(value) {
  return fileType(value)==='pdf' && allowedSource(value);
}
function allowedSource(value) {
  if (typeof value !== 'string' || !value.startsWith(cdnOrigin + '/') ||
      !fileType(value) || /[?#\\\s\x00-\x1f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.origin === cdnOrigin && url.href === value && !url.username && !url.password;
  } catch { return false; }
}
function cleanName(value, limit) {
  let name = Array.from(value.normalize('NFKC')
    .replace(/[<>:"/\\|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, '_')
    .replace(/\s+/g, ' ').replace(/^[. ]+/, '')).slice(0, limit).join('').replace(/[. ]+$/, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) name = '_' + name;
  return name || 'Untitled';
}
function savePath(subject, title) {
  const type = fileType(title);
  if (!type) throw new Error('Unsupported file type.');
  return 'Uni/' + cleanName(subject, 45) + '/' + cleanName(title.slice(0,-type.length-1), 60) + '.' + type;
}
function officeSource(src) {
  try {
    const frame = new URL(src);
    if (frame.origin !== 'https://view.officeapps.live.com' ||
        frame.pathname !== '/op/embed.aspx' || frame.searchParams.size !== 1 ||
        frame.username || frame.password || frame.hash) return;
    const file = frame.searchParams.get('src');
    if (allowedSource(file) && fileType(file) !== 'pdf') return file;
  } catch { return; }
}
function validMime(type, mime) {
  const expected = {
    pdf:'application/pdf',
    doc:'application/msword',
    docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ppt:'application/vnd.ms-powerpoint',
    pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  };
  return !mime || mime === 'application/octet-stream' || mime === expected[type];
}
