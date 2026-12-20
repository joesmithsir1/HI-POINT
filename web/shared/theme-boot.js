(function () {
  var stored = null;
  try {
    stored = localStorage.getItem('hp-theme');
  } catch (error) {
    stored = null;
  }
  var theme = stored === 'light' || stored === 'dark' ? stored : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  var splash = null;
  try {
    splash = sessionStorage.getItem('hp-splash');
  } catch (error) {
    splash = null;
  }
  if (splash === 'play') document.documentElement.setAttribute('data-splash', 'play');
})();
