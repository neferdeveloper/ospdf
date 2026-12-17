try {
  document.documentElement.dataset.theme = localStorage.getItem('ospdf-theme-version') === 'studio-v2'
    ? localStorage.getItem('ospdf-theme') || 'dark'
    : 'dark';
} catch {
  document.documentElement.dataset.theme = 'dark';
}
