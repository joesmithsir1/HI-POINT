(function () {
  var stored = null;
  try {
    stored = localStorage.getItem('hp-theme');
  } catch (error) {
    stored = null;
  }
  var theme = stored === 'light' || stored === 'dark' ? stored : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  var seen = '1';
  try {
    seen = sessionStorage.getItem('hp-splash');
  } catch (error) {
    seen = '1';
  }
  if (seen === null) document.documentElement.setAttribute('data-splash', 'play');
})();
