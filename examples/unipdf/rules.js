const portalOrigin = 'https://elearning.paruluniversity.ac.in';
const cdnOrigin = 'https://edorer-elearning-parul-c5bfac.sgp1.cdn.digitaloceanspaces.com';
function allowedPDF(value) {
  if (typeof value !== 'string' || !value.startsWith(cdnOrigin + '/') ||
      !/\.pdf$/i.test(value) || /[?#\\\s\x00-\x1f]/.test(value)) return false;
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
  return 'Uni/' + cleanName(subject, 45) + '/' + cleanName(title.replace(/\.pdf$/i,''), 60) + '.pdf';
}
