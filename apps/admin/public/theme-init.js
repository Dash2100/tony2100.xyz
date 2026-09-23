// Apply the saved theme before first paint (no flash). Loaded as a blocking
// classic script from index.html.
try {
  var t = localStorage.getItem('editor-theme');
  if (t === 'dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.documentElement.classList.add('dark');
  }
} catch (e) {}
