function ExecuteScript() {
  if (window.top !== window.self || location.href !== 'http://127.0.0.1:8787/phis-simulator/v8'
      || document.documentElement.dataset.simulator !== 'phis-v1'
      || !window.VHM_V8) return '{"ok":false,"status":"WRONG_ENVIRONMENT"}';
  return window.VHM_V8.run(true);
}
