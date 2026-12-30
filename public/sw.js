/**
 * BentoPDF Service Worker
 * Caches WASM files and static assets for offline support and faster loading
 * Supports both local and CDN delivery with deduplication
 * Version: 1.1.0
 */

const CACHE_VERSION = 'bentopdf-v13';
const CACHE_NAME = `${CACHE_VERSION}-static`;

const trustedCdnOrigins = new Set(['https://cdn.jsdelivr.net']);

const getBasePath = () => {
  const scope = self.registration?.scope || self.location.href;
  const url = new URL(scope);
  return url.pathname.replace(/\/$/, '') || '';
};

const PRECACHE_ASSETS = [];

const buildCriticalAssets = () => {
  const basePath = getBasePath();
  return PRECACHE_ASSETS.map(
    (asset) => `${basePath}/${asset.replace(/^\/+/, '')}`
  );
};

self.addEventListener('install', (event) => {
  const CRITICAL_ASSETS = buildCriticalAssets();
  // console.log('🚀 [ServiceWorker] Installing version:', CACHE_VERSION);
  // console.log('📍 [ServiceWorker] Base path detected:', basePath || '/');
  // console.log('📦 [ServiceWorker] Will cache', CRITICAL_ASSETS.length, 'critical assets');

  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        // console.log('[ServiceWorker] Caching critical assets...');
        return cacheInBatches(cache, CRITICAL_ASSETS, 5);
      })
      .then(() => {
        // console.log('✅ [ServiceWorker] All critical assets cached successfully!');
        // console.log('⏭️  [ServiceWorker] Skipping waiting, activating immediately...');
        return self.skipWaiting();
      })
      .catch((error) => {
        console.error('[ServiceWorker] Cache installation failed:', error);
      })
  );
});

self.addEventListener('activate', (event) => {
  // console.log('🔄 [ServiceWorker] Activating version:', CACHE_VERSION);

  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName.startsWith('bentopdf-') && cacheName !== CACHE_NAME) {
              // console.log('[ServiceWorker] Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => {
        // console.log('✅ [ServiceWorker] Activated successfully!');
        // console.log('🎯 [ServiceWorker] Taking control of all pages...');
        return self.clients.claim();
      })
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  const isCDN = trustedCdnOrigins.has(url.origin);
  const isLocal = url.origin === location.origin;

  if (!isLocal && !isCDN) {
    return;
  }
  if (
    isLocal &&
    (url.searchParams.has('t') ||
      url.searchParams.has('import') ||
      url.searchParams.has('direct'))
  ) {
    // console.log('🔧 [Dev Mode] Skipping Vite HMR request:', url.pathname);
    return;
  }

  if (
    isLocal &&
    (url.pathname.includes('/@vite') ||
      url.pathname.includes('/@id') ||
      url.pathname.includes('/@fs'))
  ) {
    return;
  }

  if (isLocal && ENGINE_FILE.test(url.pathname)) {
    event.respondWith(decompressedEngineFile(event.request));
    return;
  }

  if (isLocal && url.pathname.includes('/locales/')) {
    event.respondWith(networkFirstStrategy(event.request));
  } else if (shouldCache(url.pathname, isCDN)) {
    event.respondWith(cacheFirstStrategyWithDedup(event.request, isCDN));
  } else if (
    isLocal &&
    (url.pathname.endsWith('.html') ||
      url.pathname === '/' ||
      /^\/(en|ar|be|ca|da|de|es|fa|fr|id|it|ja|ko|nl|pl|pt|ru|sk|sv|tr|uk|vi|zh|zh-TW)(\/|$)/.test(
        url.pathname
      ))
  ) {
    event.respondWith(networkFirstStrategy(event.request));
  }
});

/**
 * The LibreOffice engine ships only as .gz files. Serving the unpacked files
 * as a stream spares the page from holding about 250 MB in blobs, which fails
 * with "Failed to fetch" when the browser has little storage left.
 */
const ENGINE_FILE = /\/libreoffice-wasm\/soffice\.(wasm|data)$/;

async function decompressedEngineFile(request) {
  const headers = {
    'Content-Type': request.url.endsWith('.wasm')
      ? 'application/wasm'
      : 'application/octet-stream',
  };
  if (request.method === 'HEAD') {
    return new Response(null, {
      headers: { ...headers, 'X-Engine-Stream': '1' },
    });
  }

  const packed = await cacheFirstStrategyWithDedup(
    new Request(`${request.url}.gz`),
    false
  );
  if (!packed.ok || !packed.body) return packed;

  // Some servers send .gz files with Content-Encoding, already unpacked here.
  const unpacked = /gzip/i.test(packed.headers.get('Content-Encoding') || '')
    ? packed.body
    : packed.body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(unpacked, { headers });
}

/**
 * Cache-first strategy with deduplication
 * Ensures we only cache CDN OR local version, never both
 */
async function cacheFirstStrategyWithDedup(request, isCDN) {
  const url = new URL(request.url);
  const fileName = url.pathname.split('/').pop();

  try {
    const cachedResponse = await findCachedFile(request.url);
    if (cachedResponse) {
      // console.log('⚡ [Cache HIT] Instant load:', fileName);
      return cachedResponse;
    }

    // console.log(`📥 [Cache MISS] Downloading from ${isCDN ? 'CDN' : 'local'}:`, fileName);

    const networkResponse = await fetch(request);

    if (
      networkResponse &&
      networkResponse.status === 200 &&
      !networkResponse.redirected
    ) {
      // A failed cache write (such as a full storage quota on the large WASM
      // files) must not fail the request, because the download itself worked.
      const clone = networkResponse.clone();
      try {
        const buffer = await clone.arrayBuffer();
        if (buffer.byteLength > 0) {
          const cache = await caches.open(CACHE_NAME);
          await removeDuplicateCache(cache, fileName, isCDN);
          await cache.put(
            request,
            new Response(buffer, {
              status: networkResponse.status,
              statusText: networkResponse.statusText,
              headers: networkResponse.headers,
            })
          );
        }
      } catch (cacheError) {
        console.warn('[ServiceWorker] Could not cache:', fileName, cacheError);
      }
    }

    return networkResponse;
  } catch (error) {
    if (isCDN) {
      console.warn(`⚠️ [CDN Failed] Trying local fallback for: ${fileName}`);
      const basePath = getBasePath();
      const localPath = getLocalPathForCDNUrl(url.pathname);

      if (localPath) {
        const localUrl = `${basePath}${localPath}${fileName}`;
        try {
          const cachedLocal = await findCachedFile(
            new URL(localUrl, location.origin).href
          );
          if (cachedLocal) {
            return cachedLocal;
          }
          const fallbackResponse = await fetch(localUrl);
          if (
            fallbackResponse &&
            fallbackResponse.status === 200 &&
            !fallbackResponse.redirected
          ) {
            const fbClone = fallbackResponse.clone();
            const fbBuffer = await fbClone.arrayBuffer();
            if (fbBuffer.byteLength > 0) {
              const cache = await caches.open(CACHE_NAME);
              await cache.put(
                localUrl,
                new Response(fbBuffer, {
                  status: fallbackResponse.status,
                  statusText: fallbackResponse.statusText,
                  headers: fallbackResponse.headers,
                })
              );
            }
            return fallbackResponse;
          }
        } catch (fallbackError) {
          console.error(
            '[ServiceWorker] Both CDN and local failed for:',
            fileName
          );
        }
      }
    }
    throw error;
  }
}

async function findCachedFile(requestUrl) {
  const cache = await caches.open(CACHE_NAME);

  const exactMatch = await cache.match(requestUrl);
  if (exactMatch) {
    const clone = exactMatch.clone();
    const buffer = await clone.arrayBuffer();
    if (buffer.byteLength > 0) {
      return exactMatch;
    }
    await cache.delete(requestUrl);
  }
  return null;
}

async function removeDuplicateCache(cache, fileName, isCDN) {
  const requests = await cache.keys();

  for (const req of requests) {
    const reqUrl = new URL(req.url);
    if (reqUrl.pathname.split('/').pop() === fileName) {
      const reqIsCDN = trustedCdnOrigins.has(reqUrl.origin);
      if (reqIsCDN !== isCDN) {
        await cache.delete(req);
      }
    }
  }
}

/**
 * Network-first strategy: Try network first, fallback to cache
 * Perfect for HTML files that might update
 */
async function networkFirstStrategy(request) {
  try {
    const networkResponse = await fetch(request);

    if (
      networkResponse &&
      networkResponse.status === 200 &&
      !networkResponse.redirected
    ) {
      const clone = networkResponse.clone();
      const buffer = await clone.arrayBuffer();
      if (buffer.byteLength > 0) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(
          request,
          new Response(buffer, {
            status: networkResponse.status,
            statusText: networkResponse.statusText,
            headers: networkResponse.headers,
          })
        );
      }
    }

    return networkResponse;
  } catch (error) {
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      // console.log('[Offline Mode] Serving from cache:', request.url.split('/').pop());
      return cachedResponse;
    }
    throw error;
  }
}

/**
 * Map CDN URL path to local path
 * Returns the local directory path for a given CDN package
 */
function getLocalPathForCDNUrl(pathname) {
  if (pathname.includes('/@matbee/libreoffice-converter')) {
    return '/libreoffice-wasm/';
  }
  return null;
}

/**
 * Determine if a URL should be cached
 * Handles both local and CDN URLs
 */
const CACHEABLE_EXTENSIONS =
  /\.(js|mjs|css|wasm|whl|zip|json|png|jpg|jpeg|gif|svg|woff|woff2|ttf|gz|br)$/;

function shouldCache(pathname, isCDN = false) {
  if (isCDN) {
    return (
      pathname.includes('/@bentopdf/pymupdf-wasm') ||
      pathname.includes('/@bentopdf/gs-wasm') ||
      pathname.includes('/@matbee/libreoffice-converter') ||
      CACHEABLE_EXTENSIONS.test(pathname)
    );
  }

  return (
    pathname.includes('/libreoffice-wasm/') ||
    pathname.includes('/embedpdf/') ||
    pathname.includes('/assets/') ||
    CACHEABLE_EXTENSIONS.test(pathname)
  );
}

/**
 * Cache assets in batches to avoid overwhelming the browser
 */
async function cacheInBatches(cache, urls, batchSize = 5) {
  for (let i = 0; i < urls.length; i += batchSize) {
    const batch = urls.slice(i, i + batchSize);

    await Promise.all(
      batch.map(async (url) => {
        try {
          const response = await fetch(url);
          if (response.ok && response.status === 200) {
            const clone = response.clone();
            const buffer = await clone.arrayBuffer();
            if (buffer.byteLength > 0) {
              await cache.put(url, response);
            }
          }
        } catch (error) {
          console.warn('[ServiceWorker] Failed to cache:', url, error.message);
        }
      })
    );
  }
}

self.addEventListener('message', (event) => {
  if (!event.data) return;

  if (event.origin && event.origin !== self.location.origin) {
    return;
  }

  const source = event.source;
  if (source && typeof source === 'object' && 'url' in source) {
    try {
      const sourceOrigin = new URL(source.url).origin;
      if (sourceOrigin !== self.location.origin) {
        return;
      }
    } catch (e) {
      return;
    }
  }

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (event.data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.delete(CACHE_NAME).then(() => {
        console.log('[ServiceWorker] Cache cleared');
      })
    );
    return;
  }

  if (
    event.data.type === 'SET_TRUSTED_CDN_HOSTS' &&
    Array.isArray(event.data.hosts)
  ) {
    for (const origin of event.data.hosts) {
      if (typeof origin !== 'string') continue;
      try {
        const parsed = new URL(origin);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          continue;
        }
        trustedCdnOrigins.add(parsed.origin);
      } catch (e) {
        console.warn(
          '[ServiceWorker] Ignoring malformed trusted-host origin:',
          origin,
          e
        );
      }
    }
  }
});

// console.log('🎉 [ServiceWorker] Script loaded successfully! Ready to cache assets.');
// console.log('📊 [ServiceWorker] Cache version:', CACHE_VERSION);
