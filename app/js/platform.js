/* ReadFlow: ponte para o navegador (telemóvel/PWA). No Windows é o Electron (preload.js) que define «readflowApp»;
   aqui define-se o equivalente web: versão, procurar/instalar atualizações (service worker), copiar texto e o «Instalar no telemóvel». */
(function (root) {
  'use strict';
  const proto = (root.location && root.location.protocol) || '';
  if (root.readflowApp || typeof navigator === 'undefined' || !/^https?:$/.test(proto)) return;       // Electron (file://) já tem a sua ponte
  const RF = (root.RF = root.RF || {});
  const sw = navigator.serviceWorker || null;
  const listeners = [];
  let reg = null, reloading = false, installPrompt = null;
  const emit = (p) => { RF.updateInfo = p; for (const f of listeners) { try { f(p); } catch (e) { /* ecrã */ } } };
  const current = () => (RF.changelog && RF.changelog.current) || '';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /** Pergunta ao service worker em espera que versão traz (para dizer «Versão X pronta»). */
  function versionOf(worker) {
    return new Promise((resolve) => {
      try { const ch = new MessageChannel(); ch.port1.onmessage = (e) => resolve(String(e.data || '')); worker.postMessage({ type: 'version' }, [ch.port2]); setTimeout(() => resolve(''), 1500); }
      catch (e) { resolve(''); }
    });
  }
  async function ready(worker) { emit({ status: 'downloaded', version: await versionOf(worker) }); notifyReady(); }
  function notifyReady() { if (RF.ui && RF.ui.toastAchievements && RF.updateInfo) RF.ui.toastAchievements([{ type: 'info', name: root.RF.i18n ? RF.i18n.t('Há uma nova versão do ReadFlow. Toca para a instalar.') : 'New version', go: 'updates' }]); }

  async function register() {
    if (!sw) return null;
    try {
      reg = await sw.register('sw.js', { scope: './', updateViaCache: 'none' });      // «none»: ao procurar versões novas nunca usa ficheiros antigos da cache do navegador
      const watch = (worker) => worker && worker.addEventListener('statechange', () => { if (worker.state === 'installed' && sw.controller) ready(worker); });
      reg.addEventListener('updatefound', () => { emit({ status: 'available', version: '' }); watch(reg.installing); });
      if (reg.waiting && sw.controller) ready(reg.waiting);
      sw.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; root.location.reload(); } });     // a versão nova assumiu o comando: recarrega
    } catch (e) { reg = null; }
    return reg;
  }
  /** Procura uma versão nova (sem avisos se não houver). */
  async function check(manual) {
    if (!reg) return { status: 'unavailable' };
    if (manual) emit({ status: 'checking' });
    try { await reg.update(); } catch (e) { if (manual) emit({ status: 'error' }); return { status: 'error' }; }
    await sleep(manual ? 900 : 50);
    if (reg.waiting) { if (manual) await ready(reg.waiting); }
    else if (reg.installing) { if (manual) emit({ status: 'available', version: '' }); }
    else if (manual) emit({ status: 'none' });
    return { status: 'checked' };
  }

  const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => !!((root.matchMedia && root.matchMedia('(display-mode: standalone)').matches) || navigator.standalone);
  if (root.addEventListener) root.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });

  root.readflowApp = {
    web: true,
    getVersion: async () => current(),
    checkUpdates: () => check(true),
    installUpdate: async () => { if (reg && reg.waiting) reg.waiting.postMessage({ type: 'skip' }); else root.location.reload(); },
    onUpdateStatus: (cb) => { listeners.push(cb); },
    copyText: async (text) => {
      try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(String(text)); return true; } } catch (e) { /* cai para o método antigo */ }
      try { const ta = document.createElement('textarea'); ta.value = String(text); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return !!ok; } catch (e) { return false; }
    },
    notify: async (p) => {
      try { if (reg && root.Notification && Notification.permission === 'granted') { await reg.showNotification(String((p && p.title) || 'ReadFlow'), { body: String((p && p.body) || ''), icon: 'icons/icon-192.png' }); return true; } } catch (e) { /* sem permissão */ }
      return false;
    }
  };
  /** Ajuda para instalar no ecrã principal. */
  RF.installHelp = {
    isIOS, standalone,
    canPrompt: () => !!installPrompt,
    prompt: async () => { if (!installPrompt) return false; installPrompt.prompt(); const r = await installPrompt.userChoice.catch(() => null); installPrompt = null; return !!(r && r.outcome === 'accepted'); }
  };

  register().then(() => {
    check(false);
    if (root.document && document.addEventListener) document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(false); });
    setInterval(() => check(false), 30 * 60 * 1000);
  });
})(typeof window !== 'undefined' ? window : globalThis);
