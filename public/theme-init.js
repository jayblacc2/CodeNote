// Apply saved theme before first paint to avoid flash (external file so CSP needs no inline script).
;(function () {
  try {
    var s = JSON.parse(localStorage.getItem('codenote:v1:settings') || '{}')
    var t = (s.theme && s.theme.mode) || 'system'
    var dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  } catch (e) {}
})()
