// Loaded as a classic script in <head> so the saved theme applies before the first paint.
// Kept tiny on purpose; the theme switch itself lives in layout.js.
(function () {
  try {
    var theme = localStorage.getItem('testlab.theme');
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  } catch {
    // Storage blocked: follow the system theme.
  }
})();
