// Runs before the page is drawn, so a dark screen never flashes white.
(() => {
  const saved = localStorage.getItem('qb_theme');
  if (saved === 'dark' || saved === 'light') document.documentElement.dataset.theme = saved;
})();
