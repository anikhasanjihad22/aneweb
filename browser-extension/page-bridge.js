(() => {
  if (!(['https://aneweb-lyart.vercel.app'].includes(location.origin) || ['http:', 'https:'].includes(location.protocol) && ['localhost', '127.0.0.1'].includes(location.hostname))) return;
  if (window !== window.top || window.__cinehubBrowserBridge) return;
  window.__cinehubBrowserBridge = true;
  const pending = new Map(), resources = new Map();
  let ready;
  window.cinehubPlatformHostReady = new Promise(resolve => {ready = resolve; setTimeout(resolve, 2000);});
  let connected = false;
  function call(type, payload, signal) {
    if (!connected) return Promise.reject(new Error('CineHub extension is inactive. Reload the CineHub tab to retry.'));
    if (signal?.aborted) return Promise.reject(signal.reason || new DOMException('Aborted', 'AbortError'));
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const finish = (error, value) => {
        pending.delete(id); clearTimeout(timer); signal?.removeEventListener('abort', abort);
        error ? reject(error) : resolve(value);
      };
      const abort = () => {window.postMessage({cinehubHost: 1, direction: 'request', id, type: 'cancel'}, location.origin); finish(signal.reason || new DOMException('Aborted', 'AbortError'));};
      const timeoutMs = type === 'verify' ? 95_000 : type === 'prepare' ? 65_000 : 25_000;
      const timer = setTimeout(() => {window.postMessage({cinehubHost: 1, direction: 'request', id, type: 'cancel'}, location.origin); finish(new Error('CineHub browser host request timed out.'));}, timeoutMs);
      pending.set(id, finish); signal?.addEventListener('abort', abort, {once: true});
      window.postMessage({cinehubHost: 1, direction: 'request', id, type, payload}, location.origin);
    });
  }
  const host = {
    version: 1, kind: 'browser-extension',
    capabilities: {restrictedHeaders: true, isolatedCookies: true, manualRedirects: true, mediaDelivery: true, publicDestinationChecks:true, crossOriginMediaOrigin: true},
    request: (request, signal) => call('request', request, signal),
    verifyProvider: (request, signal) => call('verify', request, signal),
    async prepareMediaSource(source) {
      const id = crypto.randomUUID();
      const result = await call('prepare', {...source, id});
      const blobs = [];
      try {
        const urls = new Map();
        // Children arrive before parents, so placeholder replacement is deterministic.
        for (const playlist of result.playlists || []) {
          let text = playlist.text;
          for (const [key, value] of urls) text = text.split(key).join(value);
          const url = URL.createObjectURL(new Blob([text], {type: 'application/vnd.apple.mpegurl'}));
          blobs.push(url); urls.set(playlist.key, url);
        }
        const sourceUrl = urls.get(result.source) || result.source;
        resources.set(id, blobs);
        return {...source, id, source: sourceUrl, headers: undefined, ...(result.playlists?.length ? {format: 'hls'} : {})};
      } catch (error) {blobs.forEach(url => URL.revokeObjectURL(url)); void call('release', {id}).catch(() => {}); throw error;}
    },
    async releaseMediaSource(id) {
      (resources.get(id) || []).forEach(url => URL.revokeObjectURL(url)); resources.delete(id);
      if (connected) await call('release', {id});
    },
  };
  window.addEventListener('message', event => {
    if (event.source !== window || event.origin !== location.origin || event.data?.cinehubHost !== 1 || event.data.direction !== 'response') return;
    const message = event.data;
    if (message.type === 'status') {
      connected = message.connected === true;
      if (message.websiteAccess === false) {
        for (const finish of [...pending.values()]) finish(new Error('Website access is required. Open the CineHub extension and choose Allow all websites.'));
        for (const blobs of resources.values()) blobs.forEach(url => URL.revokeObjectURL(url)); resources.clear();
      }
      if (connected) {if (!window.cinehubPlatformHost) window.cinehubPlatformHost = host;}
      else {
        if (window.cinehubPlatformHost === host) delete window.cinehubPlatformHost;
        for (const finish of [...pending.values()]) finish(new Error('CineHub browser host disconnected.'));
        for (const blobs of resources.values()) blobs.forEach(url => URL.revokeObjectURL(url)); resources.clear();
      }
      ready();
      window.dispatchEvent(new Event('cinehub-platform-host-change'));
    } else pending.get(message.id)?.(message.error ? new Error(message.error) : undefined, message.value);
  });
  window.postMessage({cinehubHost: 1, direction: 'request', type: 'status'}, location.origin);
})();
