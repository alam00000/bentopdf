if (typeof global !== 'undefined') {
  var Module = (global.Module = global.Module || {});
}
function GROWABLE_HEAP_I8() {
  if (wasmMemory.buffer != HEAP8.buffer) {
    updateMemoryViews();
  }
  return HEAP8;
}
function GROWABLE_HEAP_U8() {
  if (wasmMemory.buffer != HEAP8.buffer) {
    updateMemoryViews();
  }
  return HEAPU8;
}
function GROWABLE_HEAP_I16() {
  if (wasmMemory.buffer != HEAP8.buffer) {
    updateMemoryViews();
  }
  return HEAP16;
}
function GROWABLE_HEAP_U16() {
  if (wasmMemory.buffer != HEAP8.buffer) {
    updateMemoryViews();
  }
  return HEAPU16;
}
function GROWABLE_HEAP_I32() {
  if (wasmMemory.buffer != HEAP8.buffer) {
    updateMemoryViews();
  }
  return HEAP32;
}
function GROWABLE_HEAP_U32() {
  if (wasmMemory.buffer != HEAP8.buffer) {
    updateMemoryViews();
  }
  return HEAPU32;
}
function GROWABLE_HEAP_F32() {
  if (wasmMemory.buffer != HEAP8.buffer) {
    updateMemoryViews();
  }
  return HEAPF32;
}
function GROWABLE_HEAP_F64() {
  if (wasmMemory.buffer != HEAP8.buffer) {
    updateMemoryViews();
  }
  return HEAPF64;
}
var Module = typeof Module != 'undefined' ? Module : {};
var ENVIRONMENT_IS_WEB = typeof window == 'object';
var ENVIRONMENT_IS_WORKER = typeof WorkerGlobalScope != 'undefined';
var ENVIRONMENT_IS_NODE =
  typeof process == 'object' &&
  typeof process.versions == 'object' &&
  typeof process.versions.node == 'string' &&
  process.type != 'renderer';
var ENVIRONMENT_IS_SHELL =
  !ENVIRONMENT_IS_WEB && !ENVIRONMENT_IS_NODE && !ENVIRONMENT_IS_WORKER;
var ENVIRONMENT_IS_PTHREAD =
  ENVIRONMENT_IS_WORKER && self.name?.startsWith('em-pthread');
if (ENVIRONMENT_IS_NODE) {
  var worker_threads = require('worker_threads');
  global.Worker = worker_threads.Worker;
  ENVIRONMENT_IS_WORKER = !worker_threads.isMainThread;
  ENVIRONMENT_IS_PTHREAD =
    ENVIRONMENT_IS_WORKER && worker_threads['workerData'] == 'em-pthread';
}
if (!('preRun' in Module)) Module['preRun'] = [];
Module.preRun.push(function () {
  ENV.SAL_LOG = '+WARN';
});
var Module = typeof Module != 'undefined' ? Module : {};
Module['expectedDataFileDownloads'] ??= 0;
Module['expectedDataFileDownloads']++;
(() => {
  var isPthread =
    typeof ENVIRONMENT_IS_PTHREAD != 'undefined' && ENVIRONMENT_IS_PTHREAD;
  var isWasmWorker =
    typeof ENVIRONMENT_IS_WASM_WORKER != 'undefined' &&
    ENVIRONMENT_IS_WASM_WORKER;
  if (isPthread || isWasmWorker) return;
  var isNode =
    typeof process === 'object' &&
    typeof process.versions === 'object' &&
    typeof process.versions.node === 'string';
  function loadPackage(metadata) {
    var PACKAGE_PATH = '';
    if (typeof window === 'object') {
      PACKAGE_PATH = window['encodeURIComponent'](
        window.location.pathname.substring(
          0,
          window.location.pathname.lastIndexOf('/')
        ) + '/'
      );
    } else if (
      typeof process === 'undefined' &&
      typeof location !== 'undefined'
    ) {
      PACKAGE_PATH = encodeURIComponent(
        location.pathname.substring(0, location.pathname.lastIndexOf('/')) + '/'
      );
    }
    var PACKAGE_NAME = 'soffice.data';
    var REMOTE_PACKAGE_BASE = 'soffice.data';
    var REMOTE_PACKAGE_NAME = Module['locateFile']
      ? Module['locateFile'](REMOTE_PACKAGE_BASE, '')
      : REMOTE_PACKAGE_BASE;
    var REMOTE_PACKAGE_SIZE = metadata['remote_package_size'];
    function fetchRemotePackage(packageName, packageSize, callback, errback) {
      if (isNode) {
        require('fs').readFile(packageName, (err, contents) => {
          if (err) {
            errback(err);
          } else {
            callback(contents.buffer);
          }
        });
        return;
      }
      Module['dataFileDownloads'] ??= {};
      fetch(packageName)
        .catch((cause) =>
          Promise.reject(new Error(`Network Error: ${packageName}`, { cause }))
        )
        .then((response) => {
          if (!response.ok) {
            return Promise.reject(
              new Error(`${response.status}: ${response.url}`)
            );
          }
          if (!response.body && response.arrayBuffer) {
            return response.arrayBuffer().then(callback);
          }
          const reader = response.body.getReader();
          const iterate = () =>
            reader
              .read()
              .then(handleChunk)
              .catch((cause) =>
                Promise.reject(
                  new Error(
                    `Unexpected error while handling : ${response.url} ${cause}`,
                    { cause }
                  )
                )
              );
          const chunks = [];
          const headers = response.headers;
          const total = Number(headers.get('Content-Length') ?? packageSize);
          let loaded = 0;
          const handleChunk = ({ done, value }) => {
            if (!done) {
              chunks.push(value);
              loaded += value.length;
              Module['dataFileDownloads'][packageName] = { loaded, total };
              let totalLoaded = 0;
              let totalSize = 0;
              for (const download of Object.values(
                Module['dataFileDownloads']
              )) {
                totalLoaded += download.loaded;
                totalSize += download.total;
              }
              Module['setStatus']?.(
                `Downloading data... (${totalLoaded}/${totalSize})`
              );
              return iterate();
            } else {
              const packageData = new Uint8Array(
                chunks.map((c) => c.length).reduce((a, b) => a + b, 0)
              );
              let offset = 0;
              for (const chunk of chunks) {
                packageData.set(chunk, offset);
                offset += chunk.length;
              }
              callback(packageData.buffer);
            }
          };
          Module['setStatus']?.('Downloading data...');
          return iterate();
        });
    }
    function handleError(error) {
      console.error('package error:', error);
    }
    var fetchedCallback = null;
    var fetched = Module['getPreloadedPackage']
      ? Module['getPreloadedPackage'](REMOTE_PACKAGE_NAME, REMOTE_PACKAGE_SIZE)
      : null;
    if (!fetched)
      fetchRemotePackage(
        REMOTE_PACKAGE_NAME,
        REMOTE_PACKAGE_SIZE,
        (data) => {
          if (fetchedCallback) {
            fetchedCallback(data);
            fetchedCallback = null;
          } else {
            fetched = data;
          }
        },
        handleError
      );
    function runWithFS(Module) {
      function assert(check, msg) {
        if (!check) throw msg + new Error().stack;
      }
      Module['FS_createPath']('/', 'android', true, true);
      Module['FS_createPath']('/android', 'default-document', true, true);
      Module['FS_createPath']('/', 'instdir', true, true);
      Module['FS_createPath']('/instdir', 'presets', true, true);
      Module['FS_createPath']('/instdir/presets', 'autotext', true, true);
      Module['FS_createPath']('/instdir/presets', 'basic', true, true);
      Module['FS_createPath']('/instdir/presets/basic', 'Standard', true, true);
      Module['FS_createPath']('/instdir/presets', 'config', true, true);
      Module['FS_createPath']('/instdir/presets', 'gallery', true, true);
      Module['FS_createPath']('/instdir', 'program', true, true);
      Module['FS_createPath']('/instdir/program', 'resource', true, true);
      Module['FS_createPath'](
        '/instdir/program/resource',
        'common',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/program/resource/common',
        'fonts',
        true,
        true
      );
      Module['FS_createPath']('/instdir/program', 'services', true, true);
      Module['FS_createPath']('/instdir/program', 'shell', true, true);
      Module['FS_createPath']('/instdir/program', 'types', true, true);
      Module['FS_createPath']('/instdir', 'share', true, true);
      Module['FS_createPath']('/instdir/share', 'config', true, true);
      Module['FS_createPath'](
        '/instdir/share/config',
        'soffice.cfg',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg',
        'cui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/cui',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg',
        'desktop',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/desktop',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg',
        'editeng',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/editeng',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg',
        'filter',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/filter',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg',
        'formula',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/formula',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg',
        'fps',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/fps',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg',
        'modules',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules',
        'StartModule',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/StartModule',
        'menubar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules',
        'scalc',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/scalc',
        'menubar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/scalc',
        'popupmenu',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/scalc',
        'statusbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/scalc',
        'toolbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/scalc',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules',
        'schart',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/schart',
        'menubar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/schart',
        'popupmenu',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/schart',
        'statusbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/schart',
        'toolbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/schart',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules',
        'sdraw',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/sdraw',
        'menubar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/sdraw',
        'popupmenu',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/sdraw',
        'statusbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/sdraw',
        'toolbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/sdraw',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules',
        'sglobal',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/sglobal',
        'menubar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/sglobal',
        'popupmenu',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/sglobal',
        'statusbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/sglobal',
        'toolbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules',
        'simpress',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/simpress',
        'menubar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/simpress',
        'popupmenu',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/simpress',
        'statusbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/simpress',
        'toolbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/simpress',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules',
        'smath',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/smath',
        'menubar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/smath',
        'popupmenu',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/smath',
        'statusbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/smath',
        'toolbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/smath',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules',
        'sweb',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/sweb',
        'menubar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/sweb',
        'popupmenu',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/sweb',
        'statusbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/sweb',
        'toolbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules',
        'swform',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swform',
        'menubar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swform',
        'popupmenu',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swform',
        'statusbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swform',
        'toolbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules',
        'swreport',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swreport',
        'menubar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swreport',
        'popupmenu',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swreport',
        'statusbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swreport',
        'toolbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules',
        'swriter',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swriter',
        'menubar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swriter',
        'popupmenu',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swriter',
        'statusbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swriter',
        'toolbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swriter',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules',
        'swxform',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swxform',
        'menubar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swxform',
        'popupmenu',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swxform',
        'statusbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/modules/swxform',
        'toolbar',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg',
        'sfx',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/sfx',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg',
        'simpress',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg',
        'svt',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/svt',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg',
        'svx',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/svx',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg',
        'uui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/uui',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg',
        'vcl',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/vcl',
        'ui',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg',
        'writerperfect',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/soffice.cfg/writerperfect',
        'ui',
        true,
        true
      );
      Module['FS_createPath']('/instdir/share/config', 'wizard', true, true);
      Module['FS_createPath'](
        '/instdir/share/config/wizard',
        'form',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/config/wizard/form',
        'styles',
        true,
        true
      );
      Module['FS_createPath']('/instdir/share', 'filter', true, true);
      Module['FS_createPath']('/instdir/share', 'fontconfig', true, true);
      Module['FS_createPath'](
        '/instdir/share/fontconfig',
        'conf.d',
        true,
        true
      );
      Module['FS_createPath']('/instdir/share', 'fonts', true, true);
      Module['FS_createPath']('/instdir/share/fonts', 'truetype', true, true);
      Module['FS_createPath']('/instdir/share', 'gallery', true, true);
      Module['FS_createPath']('/instdir/share', 'liblangtag', true, true);
      Module['FS_createPath'](
        '/instdir/share/liblangtag',
        'common',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/liblangtag/common',
        'bcp47',
        true,
        true
      );
      Module['FS_createPath'](
        '/instdir/share/liblangtag/common',
        'supplemental',
        true,
        true
      );
      Module['FS_createPath']('/instdir/share', 'registry', true, true);
      Module['FS_createPath']('/instdir/share/registry', 'res', true, true);
      function DataRequest(start, end, audio) {
        this.start = start;
        this.end = end;
        this.audio = audio;
      }
      DataRequest.prototype = {
        requests: {},
        open: function (mode, name) {
          this.name = name;
          this.requests[name] = this;
          Module['addRunDependency'](`fp ${this.name}`);
        },
        send: function () {},
        onload: function () {
          var byteArray = this.byteArray.subarray(this.start, this.end);
          this.finish(byteArray);
        },
        finish: function (byteArray) {
          var that = this;
          Module['FS_createDataFile'](
            this.name,
            null,
            byteArray,
            true,
            true,
            true
          );
          Module['removeRunDependency'](`fp ${that.name}`);
          this.requests[this.name] = null;
        },
      };
      var files = metadata['files'];
      for (var i = 0; i < files.length; ++i) {
        new DataRequest(
          files[i]['start'],
          files[i]['end'],
          files[i]['audio'] || 0
        ).open('GET', files[i]['filename']);
      }
      function processPackageData(arrayBuffer) {
        assert(arrayBuffer, 'Loading data file failed.');
        assert(
          arrayBuffer.constructor.name === ArrayBuffer.name,
          'bad input to processPackageData'
        );
        var byteArray = new Uint8Array(arrayBuffer);
        DataRequest.prototype.byteArray = byteArray;
        var files = metadata['files'];
        for (var i = 0; i < files.length; ++i) {
          DataRequest.prototype.requests[files[i].filename].onload();
        }
        Module['removeRunDependency']('datafile_soffice.data');
      }
      Module['addRunDependency']('datafile_soffice.data');
      Module['preloadResults'] ??= {};
      Module['preloadResults'][PACKAGE_NAME] = { fromCache: false };
      if (fetched) {
        processPackageData(fetched);
        fetched = null;
      } else {
        fetchedCallback = processPackageData;
      }
    }
    if (Module['calledRun']) {
      runWithFS(Module);
    } else {
      (Module['preRun'] ??= []).push(runWithFS);
    }
  }
  loadPackage({
    files: [
      {
        filename: '/android/default-document/example.odt',
        start: 0,
        end: 277168,
      },
      {
        filename: '/android/default-document/example_test.ods',
        start: 277168,
        end: 284865,
      },
      {
        filename: '/instdir/presets/autotext/mytexts.bau',
        start: 284865,
        end: 285550,
      },
      {
        filename: '/instdir/presets/basic/Standard/Module1.xba',
        start: 285550,
        end: 286674,
      },
      {
        filename: '/instdir/presets/basic/Standard/dialog.xlb',
        start: 286674,
        end: 286962,
      },
      {
        filename: '/instdir/presets/basic/Standard/script.xlb',
        start: 286962,
        end: 287311,
      },
      {
        filename: '/instdir/presets/basic/dialog.xlc',
        start: 287311,
        end: 287650,
      },
      {
        filename: '/instdir/presets/basic/script.xlc',
        start: 287650,
        end: 287989,
      },
      {
        filename: '/instdir/presets/config/autotbl.fmt',
        start: 287989,
        end: 323302,
      },
      {
        filename: '/instdir/presets/gallery/sg30.sdv',
        start: 323302,
        end: 325350,
      },
      {
        filename: '/instdir/presets/gallery/sg30.thm',
        start: 325350,
        end: 325915,
      },
      { filename: '/instdir/program/bootstraprc', start: 325915, end: 326012 },
      {
        filename: '/instdir/program/fundamentalrc',
        start: 326012,
        end: 328301,
      },
      {
        filename: '/instdir/program/intro-highres.png',
        start: 328301,
        end: 453279,
      },
      { filename: '/instdir/program/intro.png', start: 453279, end: 539040 },
      { filename: '/instdir/program/lounorc', start: 539040, end: 540099 },
      {
        filename: '/instdir/program/resource/common/fonts/opens___.ttf',
        start: 540099,
        end: 748091,
      },
      { filename: '/instdir/program/services.rdb', start: 748091, end: 756815 },
      {
        filename: '/instdir/program/services/services.rdb',
        start: 756815,
        end: 919595,
      },
      { filename: '/instdir/program/setuprc', start: 919595, end: 919656 },
      {
        filename: '/instdir/program/shell/about.svg',
        start: 919656,
        end: 996319,
      },
      {
        filename: '/instdir/program/shell/logo-sc.svg',
        start: 996319,
        end: 1003216,
      },
      {
        filename: '/instdir/program/shell/logo-sc_inverted.svg',
        start: 1003216,
        end: 1007755,
      },
      {
        filename: '/instdir/program/shell/logo.svg',
        start: 1007755,
        end: 1014652,
      },
      {
        filename: '/instdir/program/shell/logo_inverted.svg',
        start: 1014652,
        end: 1019191,
      },
      { filename: '/instdir/program/sofficerc', start: 1019191, end: 1019711 },
      { filename: '/instdir/program/types.rdb', start: 1019711, end: 1077424 },
      {
        filename: '/instdir/program/types/offapi.rdb',
        start: 1077424,
        end: 1767029,
      },
      {
        filename: '/instdir/program/types/oovbaapi.rdb',
        start: 1767029,
        end: 2122468,
      },
      { filename: '/instdir/program/unorc', start: 2122468, end: 2122707 },
      { filename: '/instdir/program/versionrc', start: 2122707, end: 2123055 },
      {
        filename: '/instdir/share/config/images_colibre.zip',
        start: 2123055,
        end: 5043067,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/aboutconfigdialog.ui',
        start: 5043067,
        end: 5059914,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/aboutdialog.ui',
        start: 5059914,
        end: 5083955,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/accelconfigpage.ui',
        start: 5083955,
        end: 5115156,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/acorexceptpage.ui',
        start: 5115156,
        end: 5137849,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/acoroptionspage.ui',
        start: 5137849,
        end: 5141536,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/acorreplacepage.ui',
        start: 5141536,
        end: 5154277,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/additionsdialog.ui',
        start: 5154277,
        end: 5168049,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/additionsfragment.ui',
        start: 5168049,
        end: 5187088,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/agingdialog.ui',
        start: 5187088,
        end: 5197226,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/applyautofmtpage.ui',
        start: 5197226,
        end: 5207181,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/applylocalizedpage.ui',
        start: 5207181,
        end: 5242305,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/areadialog.ui',
        start: 5242305,
        end: 5252585,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/areatabpage.ui',
        start: 5252585,
        end: 5263883,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/asiantypography.ui',
        start: 5263883,
        end: 5267578,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/assigncomponentdialog.ui',
        start: 5267578,
        end: 5273639,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/autocorrectdialog.ui',
        start: 5273639,
        end: 5295380,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/baselinksdialog.ui',
        start: 5295380,
        end: 5318074,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/borderareatransparencydialog.ui',
        start: 5318074,
        end: 5326010,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/borderbackgrounddialog.ui',
        start: 5326010,
        end: 5332981,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/borderpage.ui',
        start: 5332981,
        end: 5366939,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/breaknumberoption.ui',
        start: 5366939,
        end: 5377840,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/bulletandposition.ui',
        start: 5377840,
        end: 5447119,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/calloutdialog.ui',
        start: 5447119,
        end: 5457036,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/calloutpage.ui',
        start: 5457036,
        end: 5474424,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/cellalignment.ui',
        start: 5474424,
        end: 5503766,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/certdialog.ui',
        start: 5503766,
        end: 5517620,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/chapterfragment.ui',
        start: 5517620,
        end: 5518664,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/charnamepage.ui',
        start: 5518664,
        end: 5561926,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/colorconfigwin.ui',
        start: 5561926,
        end: 5667588,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/colorfragment.ui',
        start: 5667588,
        end: 5669392,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/colorpage.ui',
        start: 5669392,
        end: 5718534,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/colorpickerdialog.ui',
        start: 5718534,
        end: 5768261,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/comment.ui',
        start: 5768261,
        end: 5783740,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/connectortabpage.ui',
        start: 5783740,
        end: 5807549,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/connpooloptions.ui',
        start: 5807549,
        end: 5827486,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/croppage.ui',
        start: 5827486,
        end: 5852629,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/cuiimapdlg.ui',
        start: 5852629,
        end: 5871603,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/customizedialog.ui',
        start: 5871603,
        end: 5886414,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/databaselinkdialog.ui',
        start: 5886414,
        end: 5897630,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/dbregisterpage.ui',
        start: 5897630,
        end: 5907408,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/diagramdialog.ui',
        start: 5907408,
        end: 5914159,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/dimensionlinestabpage.ui',
        start: 5914159,
        end: 5945532,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/editdictionarydialog.ui',
        start: 5945532,
        end: 5967435,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/editmodulesdialog.ui',
        start: 5967435,
        end: 5986035,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/effectspage.ui',
        start: 5986035,
        end: 6023029,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/embossdialog.ui',
        start: 6023029,
        end: 6033603,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/entrycontextmenu.ui',
        start: 6033603,
        end: 6036034,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/eventassigndialog.ui',
        start: 6036034,
        end: 6039788,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/eventassignpage.ui',
        start: 6039788,
        end: 6056042,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/eventsconfigpage.ui',
        start: 6056042,
        end: 6069316,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/fmsearchdialog.ui',
        start: 6069316,
        end: 6124733,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/fontfeaturesdialog.ui',
        start: 6124733,
        end: 6140423,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/fontfragment.ui',
        start: 6140423,
        end: 6142364,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/formatcellsdialog.ui',
        start: 6142364,
        end: 6157880,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/formatnumberdialog.ui',
        start: 6157880,
        end: 6162253,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/galleryapplyprogress.ui',
        start: 6162253,
        end: 6166468,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/galleryfilespage.ui',
        start: 6166468,
        end: 6179774,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/gallerygeneralpage.ui',
        start: 6179774,
        end: 6187705,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/gallerysearchprogress.ui',
        start: 6187705,
        end: 6193715,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/gallerythemedialog.ui',
        start: 6193715,
        end: 6202015,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/gallerythemeiddialog.ui',
        start: 6202015,
        end: 6206878,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/gallerytitledialog.ui',
        start: 6206878,
        end: 6212921,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/galleryupdateprogress.ui',
        start: 6212921,
        end: 6217515,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/gradientpage.ui',
        start: 6217515,
        end: 6256615,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/graphictestdlg.ui',
        start: 6256615,
        end: 6264229,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/graphictestentry.ui',
        start: 6264229,
        end: 6265892,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/hangulhanjaadddialog.ui',
        start: 6265892,
        end: 6273212,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/hangulhanjaconversiondialog.ui',
        start: 6273212,
        end: 6319677,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/hangulhanjaeditdictdialog.ui',
        start: 6319677,
        end: 6341525,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/hangulhanjaoptdialog.ui',
        start: 6341525,
        end: 6361842,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/hatchpage.ui',
        start: 6361842,
        end: 6384143,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/hyperlinkdialog.ui',
        start: 6384143,
        end: 6401211,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/hyperlinkdocpage.ui',
        start: 6401211,
        end: 6423191,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/hyperlinkinternetpage.ui',
        start: 6423191,
        end: 6437911,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/hyperlinkmailpage.ui',
        start: 6437911,
        end: 6455899,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/hyperlinkmarkdialog.ui',
        start: 6455899,
        end: 6463791,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/hyperlinknewdocpage.ui',
        start: 6463791,
        end: 6486375,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/hyphenate.ui',
        start: 6486375,
        end: 6500900,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/iconchangedialog.ui',
        start: 6500900,
        end: 6504420,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/iconselectordialog.ui',
        start: 6504420,
        end: 6517293,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/imagetabpage.ui',
        start: 6517293,
        end: 6547162,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/imageviewer.ui',
        start: 6547162,
        end: 6548821,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/insertfloatingframe.ui',
        start: 6548821,
        end: 6579960,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/insertoleobject.ui',
        start: 6579960,
        end: 6596050,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/insertrowcolumn.ui',
        start: 6596050,
        end: 6608645,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/javaclasspathdialog.ui',
        start: 6608645,
        end: 6622208,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/javastartparametersdialog.ui',
        start: 6622208,
        end: 6638018,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/langtoolconfigpage.ui',
        start: 6638018,
        end: 6657721,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/linedialog.ui',
        start: 6657721,
        end: 6669364,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/lineendstabpage.ui',
        start: 6669364,
        end: 6684772,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/linestyletabpage.ui',
        start: 6684772,
        end: 6709071,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/linetabpage.ui',
        start: 6709071,
        end: 6756777,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/listdialog.ui',
        start: 6756777,
        end: 6767904,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/macroassigndialog.ui',
        start: 6767904,
        end: 6772206,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/macroassignpage.ui',
        start: 6772206,
        end: 6782897,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/macroselectordialog.ui',
        start: 6782897,
        end: 6798239,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/menuassignpage.ui',
        start: 6798239,
        end: 6845039,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/mosaicdialog.ui',
        start: 6845039,
        end: 6860106,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/movemenu.ui',
        start: 6860106,
        end: 6875463,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/multipathdialog.ui',
        start: 6875463,
        end: 6889162,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/namedialog.ui',
        start: 6889162,
        end: 6894901,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/newlibdialog.ui',
        start: 6894901,
        end: 6902362,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/newtabledialog.ui',
        start: 6902362,
        end: 6910347,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/newtoolbardialog.ui',
        start: 6910347,
        end: 6918803,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/numberdialog.ui',
        start: 6918803,
        end: 6924591,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/numberingformatpage.ui',
        start: 6924591,
        end: 6961585,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/numberingoptionspage.ui',
        start: 6961585,
        end: 7009644,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/numberingpositionpage.ui',
        start: 7009644,
        end: 7040531,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/objectnamedialog.ui',
        start: 7040531,
        end: 7046671,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/objecttitledescdialog.ui',
        start: 7046671,
        end: 7057305,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/optaccessibilitypage.ui',
        start: 7057305,
        end: 7075653,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optadvancedpage.ui',
        start: 7075653,
        end: 7101132,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/optappearancepage.ui',
        start: 7101132,
        end: 7116326,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optasianpage.ui',
        start: 7116326,
        end: 7135546,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optbasicidepage.ui',
        start: 7135546,
        end: 7146529,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/optchartcolorspage.ui',
        start: 7146529,
        end: 7158074,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optctlpage.ui',
        start: 7158074,
        end: 7171830,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optdeeplpage.ui',
        start: 7171830,
        end: 7177811,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optemailpage.ui',
        start: 7177811,
        end: 7186636,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/optfltrembedpage.ui',
        start: 7186636,
        end: 7207837,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optfltrpage.ui',
        start: 7207837,
        end: 7227532,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optfontspage.ui',
        start: 7227532,
        end: 7255614,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optgeneralpage.ui',
        start: 7255614,
        end: 7281040,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/opthtmlpage.ui',
        start: 7281040,
        end: 7319980,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optionsdialog.ui',
        start: 7319980,
        end: 7332484,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optjsearchpage.ui',
        start: 7332484,
        end: 7357203,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/optlanguagespage.ui',
        start: 7357203,
        end: 7389247,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optlingupage.ui',
        start: 7389247,
        end: 7415802,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/optnewdictionarydialog.ui',
        start: 7415802,
        end: 7426768,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/optonlineupdatepage.ui',
        start: 7426768,
        end: 7457214,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optpathspage.ui',
        start: 7457214,
        end: 7467356,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optproxypage.ui',
        start: 7467356,
        end: 7482721,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optsavepage.ui',
        start: 7482721,
        end: 7517494,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optsecuritypage.ui',
        start: 7517494,
        end: 7553641,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optuserpage.ui',
        start: 7553641,
        end: 7619683,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/optviewpage.ui',
        start: 7619683,
        end: 7665460,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/pageformatpage.ui',
        start: 7665460,
        end: 7707633,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/paragalignpage.ui',
        start: 7707633,
        end: 7728549,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/paraindentspacing.ui',
        start: 7728549,
        end: 7757190,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/paratabspage.ui',
        start: 7757190,
        end: 7785393,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/password.ui',
        start: 7785393,
        end: 7813070,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/pastespecial.ui',
        start: 7813070,
        end: 7823866,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/patterntabpage.ui',
        start: 7823866,
        end: 7843997,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/percentdialog.ui',
        start: 7843997,
        end: 7849551,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/personalization_tab.ui',
        start: 7849551,
        end: 7860829,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/pickbulletpage.ui',
        start: 7860829,
        end: 7864030,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/pickgraphicpage.ui',
        start: 7864030,
        end: 7867873,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/picknumberingpage.ui',
        start: 7867873,
        end: 7869983,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/pickoutlinepage.ui',
        start: 7869983,
        end: 7872153,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/positionpage.ui',
        start: 7872153,
        end: 7899397,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/positionsizedialog.ui',
        start: 7899397,
        end: 7911155,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/possizetabpage.ui',
        start: 7911155,
        end: 7945132,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/posterdialog.ui',
        start: 7945132,
        end: 7955131,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/qrcodegen.ui',
        start: 7955131,
        end: 7977352,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/querychangelineenddialog.ui',
        start: 7977352,
        end: 7979116,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/querydeletebitmapdialog.ui',
        start: 7979116,
        end: 7980695,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/querydeletechartcolordialog.ui',
        start: 7980695,
        end: 7982471,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/querydeletecolordialog.ui',
        start: 7982471,
        end: 7983996,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/querydeletedictionarydialog.ui',
        start: 7983996,
        end: 7985776,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/querydeletegradientdialog.ui',
        start: 7985776,
        end: 7987359,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/querydeletehatchdialog.ui',
        start: 7987359,
        end: 7988927,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/querydeletelineenddialog.ui',
        start: 7988927,
        end: 7990669,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/querydeletelinestyledialog.ui',
        start: 7990669,
        end: 7992261,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/queryduplicatedialog.ui',
        start: 7992261,
        end: 7993975,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/querynoloadedfiledialog.ui',
        start: 7993975,
        end: 7995533,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/querynosavefiledialog.ui',
        start: 7995533,
        end: 7997079,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/querysavelistdialog.ui',
        start: 7997079,
        end: 7998766,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/querysetinsmodedialog.ui',
        start: 7998766,
        end: 8006019,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/queryupdategalleryfilelistdialog.ui',
        start: 8006019,
        end: 8007635,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/recordnumberdialog.ui',
        start: 8007635,
        end: 8012850,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/rotationtabpage.ui',
        start: 8012850,
        end: 8030620,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/screenshotannotationdialog.ui',
        start: 8030620,
        end: 8036975,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/scriptorganizer.ui',
        start: 8036975,
        end: 8050928,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/searchattrdialog.ui',
        start: 8050928,
        end: 8058267,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/searchformatdialog.ui',
        start: 8058267,
        end: 8078124,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/securityoptionsdialog.ui',
        start: 8078124,
        end: 8115441,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/selectpathdialog.ui',
        start: 8115441,
        end: 8127539,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/shadowtabpage.ui',
        start: 8127539,
        end: 8144860,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/showcoldialog.ui',
        start: 8144860,
        end: 8151589,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/signatureline.ui',
        start: 8151589,
        end: 8171423,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/signsignatureline.ui',
        start: 8171423,
        end: 8192125,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/similaritysearchdialog.ui',
        start: 8192125,
        end: 8204187,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/slantcornertabpage.ui',
        start: 8204187,
        end: 8225760,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/smarttagoptionspage.ui',
        start: 8225760,
        end: 8234581,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/smoothdialog.ui',
        start: 8234581,
        end: 8244273,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/solarizedialog.ui',
        start: 8244273,
        end: 8255618,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/specialcharacters.ui',
        start: 8255618,
        end: 8305193,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/spellingdialog.ui',
        start: 8305193,
        end: 8340571,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/spelloptionsdialog.ui',
        start: 8340571,
        end: 8344893,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/spinbox.ui',
        start: 8344893,
        end: 8348098,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/splitcellsdialog.ui',
        start: 8348098,
        end: 8361672,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/storedwebconnectiondialog.ui',
        start: 8361672,
        end: 8371870,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/swpossizepage.ui',
        start: 8371870,
        end: 8409479,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/textanimtabpage.ui',
        start: 8409479,
        end: 8439490,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/textattrtabpage.ui',
        start: 8439490,
        end: 8467245,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/textcolumnstabpage.ui',
        start: 8467245,
        end: 8472553,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/textdialog.ui',
        start: 8472553,
        end: 8482574,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/textflowpage.ui',
        start: 8482574,
        end: 8530770,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/thesaurus.ui',
        start: 8530770,
        end: 8547240,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/toolbarmodedialog.ui',
        start: 8547240,
        end: 8568995,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/transparencytabpage.ui',
        start: 8568995,
        end: 8600093,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/tsaurldialog.ui',
        start: 8600093,
        end: 8611907,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/twolinespage.ui',
        start: 8611907,
        end: 8622417,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/widgettestdialog.ui',
        start: 8622417,
        end: 8656316,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/cui/ui/wordcompletionpage.ui',
        start: 8656316,
        end: 8679462,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/cui/ui/zoomdialog.ui',
        start: 8679462,
        end: 8705415,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/desktop/ui/dependenciesdialog.ui',
        start: 8705415,
        end: 8711963,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/desktop/ui/extensionmanager.ui',
        start: 8711963,
        end: 8734252,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/desktop/ui/extensionmenu.ui',
        start: 8734252,
        end: 8734548,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/desktop/ui/installforalldialog.ui',
        start: 8734548,
        end: 8738601,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/desktop/ui/licensedialog.ui',
        start: 8738601,
        end: 8749849,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/desktop/ui/showlicensedialog.ui',
        start: 8749849,
        end: 8753617,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/desktop/ui/updatedialog.ui',
        start: 8753617,
        end: 8774149,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/desktop/ui/updateinstalldialog.ui',
        start: 8774149,
        end: 8782731,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/desktop/ui/updaterequireddialog.ui',
        start: 8782731,
        end: 8791996,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/editeng/ui/spellmenu.ui',
        start: 8791996,
        end: 8795079,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/filter/ui/pdfgeneralpage.ui',
        start: 8795079,
        end: 8859197,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/filter/ui/pdflinkspage.ui',
        start: 8859197,
        end: 8870117,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/filter/ui/pdfoptionsdialog.ui',
        start: 8870117,
        end: 8884925,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/filter/ui/pdfsecuritypage.ui',
        start: 8884925,
        end: 8915665,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/filter/ui/pdfsignpage.ui',
        start: 8915665,
        end: 8931308,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/filter/ui/pdfuserinterfacepage.ui',
        start: 8931308,
        end: 8951949,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/filter/ui/pdfviewpage.ui',
        start: 8951949,
        end: 8978846,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/filter/ui/testxmlfilter.ui',
        start: 8978846,
        end: 9001676,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/filter/ui/warnpdfdialog.ui',
        start: 9001676,
        end: 9007453,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/filter/ui/xmlfiltersettings.ui',
        start: 9007453,
        end: 9023255,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/filter/ui/xmlfiltertabpagegeneral.ui',
        start: 9023255,
        end: 9033637,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/filter/ui/xmlfiltertabpagetransformation.ui',
        start: 9033637,
        end: 9045925,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/filter/ui/xsltfilterdialog.ui',
        start: 9045925,
        end: 9052875,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/formula/ui/formuladialog.ui',
        start: 9052875,
        end: 9078688,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/formula/ui/functionpage.ui',
        start: 9078688,
        end: 9085726,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/formula/ui/parameter.ui',
        start: 9085726,
        end: 9105166,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/formula/ui/structpage.ui',
        start: 9105166,
        end: 9108857,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/fps/ui/breadcrumb.ui',
        start: 9108857,
        end: 9109982,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/fps/ui/explorerfiledialog.ui',
        start: 9109982,
        end: 9161896,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/fps/ui/foldernamedialog.ui',
        start: 9161896,
        end: 9168125,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/fps/ui/remotefilesdialog.ui',
        start: 9168125,
        end: 9194790,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/StartModule/menubar/menubar.xml',
        start: 9194790,
        end: 9198461,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/menubar/menubar.xml',
        start: 9198461,
        end: 9233308,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/anchor.xml',
        start: 9233308,
        end: 9233906,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/audit.xml',
        start: 9233906,
        end: 9234784,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/cell.xml',
        start: 9234784,
        end: 9237931,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/celledit.xml',
        start: 9237931,
        end: 9239330,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/colheader.xml',
        start: 9239330,
        end: 9240530,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/column_operations.xml',
        start: 9240530,
        end: 9241816,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/conditional.xml',
        start: 9241816,
        end: 9242575,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/conditional_easy.xml',
        start: 9242575,
        end: 9243418,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/draw.xml',
        start: 9243418,
        end: 9246102,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/drawtext.xml',
        start: 9246102,
        end: 9247295,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/form.xml',
        start: 9247295,
        end: 9249359,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/formrichtext.xml',
        start: 9249359,
        end: 9251148,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/formulabar.xml',
        start: 9251148,
        end: 9251765,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/freezepanes.xml',
        start: 9251765,
        end: 9252297,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/graphic.xml',
        start: 9252297,
        end: 9255273,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/media.xml',
        start: 9255273,
        end: 9257257,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/notebookbar.xml',
        start: 9257257,
        end: 9258179,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/oleobject.xml',
        start: 9258179,
        end: 9260003,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/pagebreak.xml',
        start: 9260003,
        end: 9263420,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/pivot.xml',
        start: 9263420,
        end: 9264149,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/preview.xml',
        start: 9264149,
        end: 9264789,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/row_operations.xml',
        start: 9264789,
        end: 9266047,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/rowheader.xml',
        start: 9266047,
        end: 9267228,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/sheettab.xml',
        start: 9267228,
        end: 9268316,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/popupmenu/sparkline.xml',
        start: 9268316,
        end: 9271463,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/statusbar/statusbar.xml',
        start: 9271463,
        end: 9274060,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/alignmentbar.xml',
        start: 9274060,
        end: 9275496,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/arrowsbar.xml',
        start: 9275496,
        end: 9277185,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/arrowshapes.xml',
        start: 9277185,
        end: 9280201,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/basicshapes.xml',
        start: 9280201,
        end: 9282942,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/calloutshapes.xml',
        start: 9282942,
        end: 9284563,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/classificationbar.xml',
        start: 9284563,
        end: 9285155,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/colorbar.xml',
        start: 9285155,
        end: 9286681,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/datastreams.xml',
        start: 9286681,
        end: 9287355,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/drawbar.xml',
        start: 9287355,
        end: 9290890,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/drawobjectbar.xml',
        start: 9290890,
        end: 9294296,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/extrusionobjectbar.xml',
        start: 9294296,
        end: 9296084,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/findbar.xml',
        start: 9296084,
        end: 9297728,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/flowchartshapes.xml',
        start: 9297728,
        end: 9301142,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/fontworkobjectbar.xml',
        start: 9301142,
        end: 9302706,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/fontworkshapetype.xml',
        start: 9302706,
        end: 9306335,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/formatobjectbar.xml',
        start: 9306335,
        end: 9310837,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/formcontrols.xml',
        start: 9310837,
        end: 9313697,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/formdesign.xml',
        start: 9313697,
        end: 9317101,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/formsfilterbar.xml',
        start: 9317101,
        end: 9318394,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/formsnavigationbar.xml',
        start: 9318394,
        end: 9320876,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/formtextobjectbar.xml',
        start: 9320876,
        end: 9323093,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/fullscreenbar.xml',
        start: 9323093,
        end: 9324230,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/graffilterbar.xml',
        start: 9324230,
        end: 9326052,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/graphicobjectbar.xml',
        start: 9326052,
        end: 9329418,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/insertbar.xml',
        start: 9329418,
        end: 9330869,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/insertcellsbar.xml',
        start: 9330869,
        end: 9332311,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/linesbar.xml',
        start: 9332311,
        end: 9333879,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/mediaobjectbar.xml',
        start: 9333879,
        end: 9335106,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/notebookbarshortcuts.xml',
        start: 9335106,
        end: 9335842,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/previewbar.xml',
        start: 9335842,
        end: 9337768,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/singlemode.xml',
        start: 9337768,
        end: 9342870,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/standardbar.xml',
        start: 9342870,
        end: 9348487,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/starshapes.xml',
        start: 9348487,
        end: 9350341,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/symbolshapes.xml',
        start: 9350341,
        end: 9352641,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/textobjectbar.xml',
        start: 9352641,
        end: 9356317,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/toolbar.xml',
        start: 9356317,
        end: 9358499,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/toolbar/viewerbar.xml',
        start: 9358499,
        end: 9360291,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/advancedfilterdialog.ui',
        start: 9360291,
        end: 9388472,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/aggregatefunctionentry.ui',
        start: 9388472,
        end: 9392057,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/allheaderfooterdialog.ui',
        start: 9392057,
        end: 9403738,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/analysisofvariancedialog.ui',
        start: 9403738,
        end: 9426349,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/autoformattable.ui',
        start: 9426349,
        end: 9452340,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/autosum.ui',
        start: 9452340,
        end: 9456300,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/cellprotectionpage.ui',
        start: 9456300,
        end: 9467327,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/changesourcedialog.ui',
        start: 9467327,
        end: 9474214,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/chardialog.ui',
        start: 9474214,
        end: 9485636,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/checkwarningdialog.ui',
        start: 9485636,
        end: 9490379,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/chisquaretestdialog.ui',
        start: 9490379,
        end: 9504062,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/colormenu.ui',
        start: 9504062,
        end: 9504357,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/colorrowdialog.ui',
        start: 9504357,
        end: 9512634,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/colwidthdialog.ui',
        start: 9512634,
        end: 9520441,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/condformatmanager.ui',
        start: 9520441,
        end: 9534426,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/conditionaleasydialog.ui',
        start: 9534426,
        end: 9548224,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/conditionalentry.ui',
        start: 9548224,
        end: 9578776,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/conditionalformatdialog.ui',
        start: 9578776,
        end: 9598631,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/conditionaliconset.ui',
        start: 9598631,
        end: 9601747,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/conflictsdialog.ui',
        start: 9601747,
        end: 9614212,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/consolidatedialog.ui',
        start: 9614212,
        end: 9648498,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/correlationdialog.ui',
        start: 9648498,
        end: 9661830,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/covariancedialog.ui',
        start: 9661830,
        end: 9675154,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/createnamesdialog.ui',
        start: 9675154,
        end: 9685938,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/dapiservicedialog.ui',
        start: 9685938,
        end: 9698329,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/databaroptions.ui',
        start: 9698329,
        end: 9732588,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/datafielddialog.ui',
        start: 9732588,
        end: 9753267,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/datafieldoptionsdialog.ui',
        start: 9753267,
        end: 9788572,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/dataform.ui',
        start: 9788572,
        end: 9802479,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/dataformfragment.ui',
        start: 9802479,
        end: 9803357,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/dataproviderdlg.ui',
        start: 9803357,
        end: 9825405,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/datastreams.ui',
        start: 9825405,
        end: 9851549,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/datetimetransformationentry.ui',
        start: 9851549,
        end: 9856683,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/definedatabaserangedialog.ui',
        start: 9856683,
        end: 9886351,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/definename.ui',
        start: 9886351,
        end: 9905992,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/deletecells.ui',
        start: 9905992,
        end: 9916881,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/deletecolumnentry.ui',
        start: 9916881,
        end: 9919522,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/deletecontents.ui',
        start: 9919522,
        end: 9936085,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/deleterowentry.ui',
        start: 9936085,
        end: 9939261,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/descriptivestatisticsdialog.ui',
        start: 9939261,
        end: 9953086,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/doubledialog.ui',
        start: 9953086,
        end: 9957980,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/dropmenu.ui',
        start: 9957980,
        end: 9962954,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/erroralerttabpage.ui',
        start: 9962954,
        end: 9973228,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/exponentialsmoothingdialog.ui',
        start: 9973228,
        end: 9990585,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/externaldata.ui',
        start: 9990585,
        end: 10011399,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/filldlg.ui',
        start: 10011399,
        end: 10043669,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/filterdropdown.ui',
        start: 10043669,
        end: 10066341,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/filterlist.ui',
        start: 10066341,
        end: 10069191,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/filtersubdropdown.ui',
        start: 10069191,
        end: 10079564,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/findreplaceentry.ui',
        start: 10079564,
        end: 10083332,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/floatingborderstyle.ui',
        start: 10083332,
        end: 10094886,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/floatinglinestyle.ui',
        start: 10094886,
        end: 10098521,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/footerdialog.ui',
        start: 10098521,
        end: 10108336,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/formatcellsdialog.ui',
        start: 10108336,
        end: 10121172,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/formulacalculationoptions.ui',
        start: 10121172,
        end: 10132628,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/fourieranalysisdialog.ui',
        start: 10132628,
        end: 10153045,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/functionpanel.ui',
        start: 10153045,
        end: 10163374,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/goalseekdlg.ui',
        start: 10163374,
        end: 10177640,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/gotosheetdialog.ui',
        start: 10177640,
        end: 10186996,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/groupbydate.ui',
        start: 10186996,
        end: 10209259,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/groupbynumber.ui',
        start: 10209259,
        end: 10224512,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/groupdialog.ui',
        start: 10224512,
        end: 10231844,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/headerdialog.ui',
        start: 10231844,
        end: 10241659,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/headerfootercontent.ui',
        start: 10241659,
        end: 10272633,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/headerfooterdialog.ui',
        start: 10272633,
        end: 10280973,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/imoptdialog.ui',
        start: 10280973,
        end: 10300832,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/inputbar.ui',
        start: 10300832,
        end: 10306059,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/inputstringdialog.ui',
        start: 10306059,
        end: 10312569,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/insertcells.ui',
        start: 10312569,
        end: 10326449,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/insertname.ui',
        start: 10326449,
        end: 10336470,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/insertsheet.ui',
        start: 10336470,
        end: 10366532,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/integerdialog.ui',
        start: 10366532,
        end: 10371804,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/leftfooterdialog.ui',
        start: 10371804,
        end: 10378522,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/leftheaderdialog.ui',
        start: 10378522,
        end: 10385230,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/listmenu.ui',
        start: 10385230,
        end: 10385529,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/managenamesdialog.ui',
        start: 10385529,
        end: 10414909,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/mergecellsdialog.ui',
        start: 10414909,
        end: 10424814,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/mergecolumnentry.ui',
        start: 10424814,
        end: 10428051,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/movecopysheet.ui',
        start: 10428051,
        end: 10451186,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/movingaveragedialog.ui',
        start: 10451186,
        end: 10469217,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/multipleoperationsdialog.ui',
        start: 10469217,
        end: 10484937,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/namerangesdialog.ui',
        start: 10484937,
        end: 10507764,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/navigatorpanel.ui',
        start: 10507764,
        end: 10532495,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/nosolutiondialog.ui',
        start: 10532495,
        end: 10536562,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/notebookbar.ui',
        start: 10536562,
        end: 11512717,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/notebookbar_compact.ui',
        start: 11512717,
        end: 12390994,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/notebookbar_groupedbar_compact.ui',
        start: 12390994,
        end: 13046368,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/notebookbar_groupedbar_full.ui',
        start: 13046368,
        end: 13692033,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/notebookbar_groups.ui',
        start: 13692033,
        end: 13806777,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/notebookbar_online.ui',
        start: 13806777,
        end: 13811087,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/numberbox.ui',
        start: 13811087,
        end: 13811894,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/numbertransformationentry.ui',
        start: 13811894,
        end: 13816432,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/optcalculatepage.ui',
        start: 13816432,
        end: 13855705,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/optchangespage.ui',
        start: 13855705,
        end: 13867777,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/optcompatibilitypage.ui',
        start: 13867777,
        end: 13876190,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/optdefaultpage.ui',
        start: 13876190,
        end: 13883916,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/optdlg.ui',
        start: 13883916,
        end: 13892322,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/optformula.ui',
        start: 13892322,
        end: 13914380,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/optimalcolwidthdialog.ui',
        start: 13914380,
        end: 13922393,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/optimalrowheightdialog.ui',
        start: 13922393,
        end: 13930308,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/optsortlists.ui',
        start: 13930308,
        end: 13946525,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/pagelistmenu.ui',
        start: 13946525,
        end: 13946820,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/pagetemplatedialog.ui',
        start: 13946820,
        end: 13959305,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/paradialog.ui',
        start: 13959305,
        end: 13970878,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/paratemplatedialog.ui',
        start: 13970878,
        end: 13985382,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/passfragment.ui',
        start: 13985382,
        end: 13987110,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/pastespecial.ui',
        start: 13987110,
        end: 14039062,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/pivotfielddialog.ui',
        start: 14039062,
        end: 14055021,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/pivotfilterdialog.ui',
        start: 14055021,
        end: 14085498,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/pivottablelayoutdialog.ui',
        start: 14085498,
        end: 14150200,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/posbox.ui',
        start: 14150200,
        end: 14151301,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/printareasdialog.ui',
        start: 14151301,
        end: 14173621,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/printeroptions.ui',
        start: 14173621,
        end: 14176019,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/protectsheetdlg.ui',
        start: 14176019,
        end: 14196926,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/queryrunstreamscriptdialog.ui',
        start: 14196926,
        end: 14198426,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/randomnumbergenerator.ui',
        start: 14198426,
        end: 14226359,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/recalcquerydialog.ui',
        start: 14226359,
        end: 14228386,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/regressiondialog.ui',
        start: 14228386,
        end: 14259280,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/replacenulltransformationentry.ui',
        start: 14259280,
        end: 14262570,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/retypepassdialog.ui',
        start: 14262570,
        end: 14274023,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/retypepassworddialog.ui',
        start: 14274023,
        end: 14285059,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/rightfooterdialog.ui',
        start: 14285059,
        end: 14291785,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/rightheaderdialog.ui',
        start: 14291785,
        end: 14298511,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/rowheightdialog.ui',
        start: 14298511,
        end: 14306449,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/samplingdialog.ui',
        start: 14306449,
        end: 14325605,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/scenariodialog.ui',
        start: 14325605,
        end: 14347544,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/scenariomenu.ui',
        start: 14347544,
        end: 14349181,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/scgeneralpage.ui',
        start: 14349181,
        end: 14381968,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/searchresults.ui',
        start: 14381968,
        end: 14389765,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/selectdatasource.ui',
        start: 14389765,
        end: 14401122,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/selectrange.ui',
        start: 14401122,
        end: 14408941,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/selectsource.ui',
        start: 14408941,
        end: 14421084,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sharedfirstfooterdialog.ui',
        start: 14421084,
        end: 14429474,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sharedfirstheaderdialog.ui',
        start: 14429474,
        end: 14437864,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sharedfooterdialog.ui',
        start: 14437864,
        end: 14447864,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sharedheaderdialog.ui',
        start: 14447864,
        end: 14457864,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sharedleftfooterdialog.ui',
        start: 14457864,
        end: 14466092,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sharedleftheaderdialog.ui',
        start: 14466092,
        end: 14474320,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sharedocumentdlg.ui',
        start: 14474320,
        end: 14487204,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sharedwarningdialog.ui',
        start: 14487204,
        end: 14489824,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sheetprintpage.ui',
        start: 14489824,
        end: 14526845,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/showchangesdialog.ui',
        start: 14526845,
        end: 14540029,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/showdetaildialog.ui',
        start: 14540029,
        end: 14548233,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/showsheetdialog.ui',
        start: 14548233,
        end: 14555599,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sidebaralignment.ui',
        start: 14555599,
        end: 14574823,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sidebarcellappearance.ui',
        start: 14574823,
        end: 14582505,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sidebarnumberformat.ui',
        start: 14582505,
        end: 14597497,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/simplerefdialog.ui',
        start: 14597497,
        end: 14604246,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/solverdlg.ui',
        start: 14604246,
        end: 14659170,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/solveroptionsdialog.ui',
        start: 14659170,
        end: 14671763,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/solverprogressdialog.ui',
        start: 14671763,
        end: 14675677,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/solversuccessdialog.ui',
        start: 14675677,
        end: 14681237,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sortcriteriapage.ui',
        start: 14681237,
        end: 14688929,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sortdialog.ui',
        start: 14688929,
        end: 14695826,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sortkey.ui',
        start: 14695826,
        end: 14701220,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sortoptionspage.ui',
        start: 14701220,
        end: 14719078,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sorttransformationentry.ui',
        start: 14719078,
        end: 14722489,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sortwarning.ui',
        start: 14722489,
        end: 14728220,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sparklinedatarangedialog.ui',
        start: 14728220,
        end: 14735021,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/sparklinedialog.ui',
        start: 14735021,
        end: 14791804,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/splitcolumnentry.ui',
        start: 14791804,
        end: 14795031,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/standardfilterdialog.ui',
        start: 14795031,
        end: 14872671,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/statisticsinfopage.ui',
        start: 14872671,
        end: 14878466,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/subtotaldialog.ui',
        start: 14878466,
        end: 14890720,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/subtotalgrppage.ui',
        start: 14890720,
        end: 14902082,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/subtotaloptionspage.ui',
        start: 14902082,
        end: 14914622,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/swaprowsentry.ui',
        start: 14914622,
        end: 14917779,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/tabcolordialog.ui',
        start: 14917779,
        end: 14924e3,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/textimportcsv.ui',
        start: 14924e3,
        end: 14977937,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/textimportoptions.ui',
        start: 14977937,
        end: 14989954,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/texttransformationentry.ui',
        start: 14989954,
        end: 14993520,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/tpviewpage.ui',
        start: 14993520,
        end: 15053044,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/ttestdialog.ui',
        start: 15053044,
        end: 15068609,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/ungroupdialog.ui',
        start: 15068609,
        end: 15075962,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/validationcriteriapage.ui',
        start: 15075962,
        end: 15092531,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/validationdialog.ui',
        start: 15092531,
        end: 15104113,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/validationhelptabpage.ui',
        start: 15104113,
        end: 15111703,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/warnautocorrect.ui',
        start: 15111703,
        end: 15115184,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/xmlsourcedialog.ui',
        start: 15115184,
        end: 15129889,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/zoombox.ui',
        start: 15129889,
        end: 15131953,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/scalc/ui/ztestdialog.ui',
        start: 15131953,
        end: 15147511,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/menubar/menubar.xml',
        start: 15147511,
        end: 15155094,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/popupmenu/draw.xml',
        start: 15155094,
        end: 15156252,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/popupmenu/drawtext.xml',
        start: 15156252,
        end: 15157309,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/statusbar/statusbar.xml',
        start: 15157309,
        end: 15158671,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/toolbar/arrowshapes.xml',
        start: 15158671,
        end: 15161687,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/toolbar/basicshapes.xml',
        start: 15161687,
        end: 15164428,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/toolbar/calloutshapes.xml',
        start: 15164428,
        end: 15166049,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/toolbar/drawbar.xml',
        start: 15166049,
        end: 15167941,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/toolbar/flowchartshapes.xml',
        start: 15167941,
        end: 15171356,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/toolbar/standardbar.xml',
        start: 15171356,
        end: 15173362,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/toolbar/starshapes.xml',
        start: 15173362,
        end: 15175216,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/toolbar/symbolshapes.xml',
        start: 15175216,
        end: 15177516,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/toolbar/toolbar.xml',
        start: 15177516,
        end: 15179963,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/3dviewdialog.ui',
        start: 15179963,
        end: 15184410,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/attributedialog.ui',
        start: 15184410,
        end: 15189486,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/chardialog.ui',
        start: 15189486,
        end: 15199230,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/chartdatadialog.ui',
        start: 15199230,
        end: 15218392,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/charttypedialog.ui',
        start: 15218392,
        end: 15222754,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/columnfragment.ui',
        start: 15222754,
        end: 15223997,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/combobox.ui',
        start: 15223997,
        end: 15225411,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/datarangedialog.ui',
        start: 15225411,
        end: 15233015,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/dlg_DataLabel.ui',
        start: 15233015,
        end: 15274005,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/dlg_InsertErrorBars.ui',
        start: 15274005,
        end: 15315685,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/dlg_InsertLegend.ui',
        start: 15315685,
        end: 15327177,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/imagefragment.ui',
        start: 15327177,
        end: 15327951,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/insertaxisdlg.ui',
        start: 15327951,
        end: 15343754,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/insertgriddlg.ui',
        start: 15343754,
        end: 15360047,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/inserttitledlg.ui',
        start: 15360047,
        end: 15382028,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/paradialog.ui',
        start: 15382028,
        end: 15393556,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/sidebaraxis.ui',
        start: 15393556,
        end: 15399362,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/sidebarelements.ui',
        start: 15399362,
        end: 15421540,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/sidebarerrorbar.ui',
        start: 15421540,
        end: 15431474,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/sidebarseries.ui',
        start: 15431474,
        end: 15442694,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/sidebartype.ui',
        start: 15442694,
        end: 15457695,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/smoothlinesdlg.ui',
        start: 15457695,
        end: 15470321,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/steppedlinesdlg.ui',
        start: 15470321,
        end: 15483058,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/titlerotationtabpage.ui',
        start: 15483058,
        end: 15491678,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_3D_SceneAppearance.ui',
        start: 15491678,
        end: 15498555,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_3D_SceneGeometry.ui',
        start: 15498555,
        end: 15508379,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_3D_SceneIllumination.ui',
        start: 15508379,
        end: 15535512,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_AxisPositions.ui',
        start: 15535512,
        end: 15570579,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_ChartType.ui',
        start: 15570579,
        end: 15599741,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_DataLabel.ui',
        start: 15599741,
        end: 15631819,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_DataPointOption.ui',
        start: 15631819,
        end: 15635227,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_DataSource.ui',
        start: 15635227,
        end: 15662181,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_ErrorBars.ui',
        start: 15662181,
        end: 15695987,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_LegendPosition.ui',
        start: 15695987,
        end: 15707881,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_PolarOptions.ui',
        start: 15707881,
        end: 15716948,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_RangeChooser.ui',
        start: 15716948,
        end: 15732110,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_Scale.ui',
        start: 15732110,
        end: 15765483,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_SeriesToAxis.ui',
        start: 15765483,
        end: 15788840,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_Trendline.ui',
        start: 15788840,
        end: 15824079,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/tp_axisLabel.ui',
        start: 15824079,
        end: 15846060,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/schart/ui/wizelementspage.ui',
        start: 15846060,
        end: 15873050,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/menubar/menubar.xml',
        start: 15873050,
        end: 15902819,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/3dobject.xml',
        start: 15902819,
        end: 15904914,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/3dscene.xml',
        start: 15904914,
        end: 15906745,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/3dscene2.xml',
        start: 15906745,
        end: 15908621,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/bezier.xml',
        start: 15908621,
        end: 15909638,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/connector.xml',
        start: 15909638,
        end: 15911649,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/curve.xml',
        start: 15911649,
        end: 15914106,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/draw.xml',
        start: 15914106,
        end: 15916431,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/drawtext.xml',
        start: 15916431,
        end: 15917602,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/form.xml',
        start: 15917602,
        end: 15919231,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/formrichtext.xml',
        start: 15919231,
        end: 15921020,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/gluepoint.xml',
        start: 15921020,
        end: 15922149,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/graphic.xml',
        start: 15922149,
        end: 15924875,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/group.xml',
        start: 15924875,
        end: 15927032,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/layertab.xml',
        start: 15927032,
        end: 15927657,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/line.xml',
        start: 15927657,
        end: 15929765,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/measure.xml',
        start: 15929765,
        end: 15932194,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/media.xml',
        start: 15932194,
        end: 15933462,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/multiselect.xml',
        start: 15933462,
        end: 15936415,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/notebookbar.xml',
        start: 15936415,
        end: 15937337,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/objectalign.xml',
        start: 15937337,
        end: 15938025,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/oleobject.xml',
        start: 15938025,
        end: 15940229,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/page.xml',
        start: 15940229,
        end: 15942190,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/pagepane.xml',
        start: 15942190,
        end: 15942899,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/pagepanemaster.xml',
        start: 15942899,
        end: 15943650,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/pagepanenosel.xml',
        start: 15943650,
        end: 15944221,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/pagepanenoselmaster.xml',
        start: 15944221,
        end: 15944798,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/pagetab.xml',
        start: 15944798,
        end: 15945459,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/table.xml',
        start: 15945459,
        end: 15948186,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/popupmenu/textbox.xml',
        start: 15948186,
        end: 15950305,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/statusbar/statusbar.xml',
        start: 15950305,
        end: 15952711,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/3dobjectsbar.xml',
        start: 15952711,
        end: 15954215,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/alignmentbar.xml',
        start: 15954215,
        end: 15955651,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/arrowsbar.xml',
        start: 15955651,
        end: 15957340,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/arrowshapes.xml',
        start: 15957340,
        end: 15960356,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/basicshapes.xml',
        start: 15960356,
        end: 15963097,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/bezierobjectbar.xml',
        start: 15963097,
        end: 15964975,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/calloutshapes.xml',
        start: 15964975,
        end: 15966596,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/choosemodebar.xml',
        start: 15966596,
        end: 15968163,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/colorbar.xml',
        start: 15968163,
        end: 15969689,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/commentsbar.xml',
        start: 15969689,
        end: 15971135,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/connectorsbar.xml',
        start: 15971135,
        end: 15974512,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/distributebar.xml',
        start: 15974512,
        end: 15975570,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/drawingobjectbar.xml',
        start: 15975570,
        end: 15979153,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/ellipsesbar.xml',
        start: 15979153,
        end: 15981018,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/extrusionobjectbar.xml',
        start: 15981018,
        end: 15982806,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/findbar.xml',
        start: 15982806,
        end: 15984378,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/flowchartshapes.xml',
        start: 15984378,
        end: 15987792,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/fontworkobjectbar.xml',
        start: 15987792,
        end: 15989356,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/fontworkshapetype.xml',
        start: 15989356,
        end: 15992985,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/formcontrols.xml',
        start: 15992985,
        end: 15995845,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/formdesign.xml',
        start: 15995845,
        end: 15998290,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/formsfilterbar.xml',
        start: 15998290,
        end: 15999583,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/formsnavigationbar.xml',
        start: 15999583,
        end: 16002066,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/formtextobjectbar.xml',
        start: 16002066,
        end: 16004283,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/fullscreenbar.xml',
        start: 16004283,
        end: 16005421,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/gluepointsobjectbar.xml',
        start: 16005421,
        end: 16007365,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/graffilterbar.xml',
        start: 16007365,
        end: 16009187,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/graphicobjectbar.xml',
        start: 16009187,
        end: 16012705,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/insertbar.xml',
        start: 16012705,
        end: 16014396,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/linesbar.xml',
        start: 16014396,
        end: 16015964,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/masterviewtoolbar.xml',
        start: 16015964,
        end: 16017313,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/mediaobjectbar.xml',
        start: 16017313,
        end: 16018540,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/notebookbarshortcuts.xml',
        start: 16018540,
        end: 16019219,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/optimizetablebar.xml',
        start: 16019219,
        end: 16020673,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/optionsbar.xml',
        start: 16020673,
        end: 16022676,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/positionbar.xml',
        start: 16022676,
        end: 16024192,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/rectanglesbar.xml',
        start: 16024192,
        end: 16025753,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/redactedexportbar.xml',
        start: 16025753,
        end: 16026962,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/redactionbar.xml',
        start: 16026962,
        end: 16028655,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/standardbar.xml',
        start: 16028655,
        end: 16034041,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/starshapes.xml',
        start: 16034041,
        end: 16035895,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/symbolshapes.xml',
        start: 16035895,
        end: 16038195,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/tableobjectbar.xml',
        start: 16038195,
        end: 16040770,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/textbar.xml',
        start: 16040770,
        end: 16042221,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/textobjectbar.xml',
        start: 16042221,
        end: 16046304,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/toolbar.xml',
        start: 16046304,
        end: 16050035,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/viewerbar.xml',
        start: 16050035,
        end: 16051938,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/toolbar/zoombar.xml',
        start: 16051938,
        end: 16053714,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/breakdialog.ui',
        start: 16053714,
        end: 16059821,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/bulletsandnumbering.ui',
        start: 16059821,
        end: 16068222,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/copydlg.ui',
        start: 16068222,
        end: 16099456,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/crossfadedialog.ui',
        start: 16099456,
        end: 16109961,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/dlgsnap.ui',
        start: 16109961,
        end: 16128093,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/drawchardialog.ui',
        start: 16128093,
        end: 16139643,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/drawpagedialog.ui',
        start: 16139643,
        end: 16147511,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/drawparadialog.ui',
        start: 16147511,
        end: 16160769,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/drawprinteroptions.ui',
        start: 16160769,
        end: 16176594,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/drawprtldialog.ui',
        start: 16176594,
        end: 16208138,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/insertlayer.ui',
        start: 16208138,
        end: 16225125,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/insertslidesdialog.ui',
        start: 16225125,
        end: 16234432,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/namedesign.ui',
        start: 16234432,
        end: 16239392,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/navigatorcontextmenu.ui',
        start: 16239392,
        end: 16240047,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/notebookbar.ui',
        start: 16240047,
        end: 17307542,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/notebookbar_compact.ui',
        start: 17307542,
        end: 18416093,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/notebookbar_groupedbar_compact.ui',
        start: 18416093,
        end: 19211245,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/notebookbar_online.ui',
        start: 19211245,
        end: 19214500,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/notebookbar_single.ui',
        start: 19214500,
        end: 19868162,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/paranumberingtab.ui',
        start: 19868162,
        end: 19871950,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/queryunlinkimagedialog.ui',
        start: 19871950,
        end: 19873714,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/selectlayerdialog.ui',
        start: 19873714,
        end: 19880628,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sdraw/ui/vectorize.ui',
        start: 19880628,
        end: 19898884,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/menubar/menubar.xml',
        start: 19898884,
        end: 19937541,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/anchor.xml',
        start: 19937541,
        end: 19938272,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/annotation.xml',
        start: 19938272,
        end: 19939509,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/draw.xml',
        start: 19939509,
        end: 19943044,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/drawtext.xml',
        start: 19943044,
        end: 19944335,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/form.xml',
        start: 19944335,
        end: 19946709,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/formrichtext.xml',
        start: 19946709,
        end: 19948498,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/frame.xml',
        start: 19948498,
        end: 19950593,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/graphic.xml',
        start: 19950593,
        end: 19953436,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/insertfield.xml',
        start: 19953436,
        end: 19954362,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/media.xml',
        start: 19954362,
        end: 19956685,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/oleobject.xml',
        start: 19956685,
        end: 19958804,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/preview.xml',
        start: 19958804,
        end: 19959458,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/showtrackedchanges.xml',
        start: 19959458,
        end: 19960083,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/table.xml',
        start: 19960083,
        end: 19966966,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/popupmenu/text.xml',
        start: 19966966,
        end: 19971325,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/statusbar/statusbar.xml',
        start: 19971325,
        end: 19974329,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/alignmentbar.xml',
        start: 19974329,
        end: 19975765,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/arrowshapes.xml',
        start: 19975765,
        end: 19978781,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/basicshapes.xml',
        start: 19978781,
        end: 19981522,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/bezierobjectbar.xml',
        start: 19981522,
        end: 19983429,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/calloutshapes.xml',
        start: 19983429,
        end: 19985050,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/colorbar.xml',
        start: 19985050,
        end: 19986576,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/drawbar.xml',
        start: 19986576,
        end: 19990147,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/drawingobjectbar.xml',
        start: 19990147,
        end: 19994059,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/drawtextobjectbar.xml',
        start: 19994059,
        end: 19997781,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/extrusionobjectbar.xml',
        start: 19997781,
        end: 19999569,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/findbar.xml',
        start: 19999569,
        end: 20001341,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/flowchartshapes.xml',
        start: 20001341,
        end: 20004755,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/fontworkobjectbar.xml',
        start: 20004755,
        end: 20006319,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/fontworkshapetype.xml',
        start: 20006319,
        end: 20009948,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/formcontrols.xml',
        start: 20009948,
        end: 20012808,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/formdesign.xml',
        start: 20012808,
        end: 20016212,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/formsfilterbar.xml',
        start: 20016212,
        end: 20017504,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/formsnavigationbar.xml',
        start: 20017504,
        end: 20019987,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/formtextobjectbar.xml',
        start: 20019987,
        end: 20022204,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/frameobjectbar.xml',
        start: 20022204,
        end: 20025432,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/fullscreenbar.xml',
        start: 20025432,
        end: 20026570,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/graffilterbar.xml',
        start: 20026570,
        end: 20028392,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/graphicobjectbar.xml',
        start: 20028392,
        end: 20030531,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/insertbar.xml',
        start: 20030531,
        end: 20032972,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/insertobjectbar.xml',
        start: 20032972,
        end: 20034112,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/mediaobjectbar.xml',
        start: 20034112,
        end: 20035339,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/numobjectbar.xml',
        start: 20035339,
        end: 20037665,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/oleobjectbar.xml',
        start: 20037665,
        end: 20040675,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/optimizetablebar.xml',
        start: 20040675,
        end: 20042129,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/previewobjectbar.xml',
        start: 20042129,
        end: 20044255,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/standardbar.xml',
        start: 20044255,
        end: 20049028,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/starshapes.xml',
        start: 20049028,
        end: 20050882,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/symbolshapes.xml',
        start: 20050882,
        end: 20053182,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/tableobjectbar.xml',
        start: 20053182,
        end: 20056756,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/textobjectbar.xml',
        start: 20056756,
        end: 20061298,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/textstylebar.xml',
        start: 20061298,
        end: 20066885,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/toolbar.xml',
        start: 20066885,
        end: 20068383,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sglobal/toolbar/viewerbar.xml',
        start: 20068383,
        end: 20070286,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/menubar/menubar.xml',
        start: 20070286,
        end: 20101977,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/3dobject.xml',
        start: 20101977,
        end: 20104230,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/3dscene.xml',
        start: 20104230,
        end: 20106243,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/3dscene2.xml',
        start: 20106243,
        end: 20108301,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/bezier.xml',
        start: 20108301,
        end: 20109318,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/connector.xml',
        start: 20109318,
        end: 20111487,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/curve.xml',
        start: 20111487,
        end: 20114102,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/draw.xml',
        start: 20114102,
        end: 20116585,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/drawtext.xml',
        start: 20116585,
        end: 20117831,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/form.xml',
        start: 20117831,
        end: 20119460,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/formrichtext.xml',
        start: 20119460,
        end: 20121249,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/gluepoint.xml',
        start: 20121249,
        end: 20122378,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/graphic.xml',
        start: 20122378,
        end: 20125262,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/group.xml',
        start: 20125262,
        end: 20127577,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/line.xml',
        start: 20127577,
        end: 20129843,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/measure.xml',
        start: 20129843,
        end: 20132430,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/media.xml',
        start: 20132430,
        end: 20133880,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/multiselect.xml',
        start: 20133880,
        end: 20136945,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/notebookbar.xml',
        start: 20136945,
        end: 20137867,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/objectalign.xml',
        start: 20137867,
        end: 20138555,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/oleobject.xml',
        start: 20138555,
        end: 20140917,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/outline.xml',
        start: 20140917,
        end: 20142303,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/page.xml',
        start: 20142303,
        end: 20145848,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/pagepane.xml',
        start: 20145848,
        end: 20148623,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/pagepanemaster.xml',
        start: 20148623,
        end: 20149302,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/pagepanenosel.xml',
        start: 20149302,
        end: 20149874,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/pagepanenoselmaster.xml',
        start: 20149874,
        end: 20150451,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/pagetab.xml',
        start: 20150451,
        end: 20151160,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/table.xml',
        start: 20151160,
        end: 20153887,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/popupmenu/textbox.xml',
        start: 20153887,
        end: 20156188,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/statusbar/statusbar.xml',
        start: 20156188,
        end: 20158579,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/3dobjectsbar.xml',
        start: 20158579,
        end: 20160083,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/alignmentbar.xml',
        start: 20160083,
        end: 20161519,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/arrowsbar.xml',
        start: 20161519,
        end: 20163208,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/arrowshapes.xml',
        start: 20163208,
        end: 20166224,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/basicshapes.xml',
        start: 20166224,
        end: 20168965,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/bezierobjectbar.xml',
        start: 20168965,
        end: 20170843,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/calloutshapes.xml',
        start: 20170843,
        end: 20172464,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/choosemodebar.xml',
        start: 20172464,
        end: 20174031,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/classificationbar.xml',
        start: 20174031,
        end: 20174687,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/colorbar.xml',
        start: 20174687,
        end: 20176213,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/commentsbar.xml',
        start: 20176213,
        end: 20177659,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/commontaskbar.xml',
        start: 20177659,
        end: 20179919,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/connectorsbar.xml',
        start: 20179919,
        end: 20183296,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/distributebar.xml',
        start: 20183296,
        end: 20184354,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/drawingobjectbar.xml',
        start: 20184354,
        end: 20188078,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/ellipsesbar.xml',
        start: 20188078,
        end: 20189943,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/extrusionobjectbar.xml',
        start: 20189943,
        end: 20191731,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/findbar.xml',
        start: 20191731,
        end: 20193303,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/flowchartshapes.xml',
        start: 20193303,
        end: 20196717,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/fontworkobjectbar.xml',
        start: 20196717,
        end: 20198281,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/fontworkshapetype.xml',
        start: 20198281,
        end: 20201910,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/formcontrols.xml',
        start: 20201910,
        end: 20204770,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/formdesign.xml',
        start: 20204770,
        end: 20207215,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/formsfilterbar.xml',
        start: 20207215,
        end: 20208507,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/formsnavigationbar.xml',
        start: 20208507,
        end: 20210990,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/formtextobjectbar.xml',
        start: 20210990,
        end: 20213207,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/fullscreenbar.xml',
        start: 20213207,
        end: 20214345,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/gluepointsobjectbar.xml',
        start: 20214345,
        end: 20216289,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/graffilterbar.xml',
        start: 20216289,
        end: 20218111,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/graphicobjectbar.xml',
        start: 20218111,
        end: 20221770,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/insertbar.xml',
        start: 20221770,
        end: 20223406,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/linesbar.xml',
        start: 20223406,
        end: 20224973,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/masterviewtoolbar.xml',
        start: 20224973,
        end: 20226346,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/mediaobjectbar.xml',
        start: 20226346,
        end: 20227573,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/notebookbarshortcuts.xml',
        start: 20227573,
        end: 20228308,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/optimizetablebar.xml',
        start: 20228308,
        end: 20229762,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/optionsbar.xml',
        start: 20229762,
        end: 20231765,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/outlinetoolbar.xml',
        start: 20231765,
        end: 20233513,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/positionbar.xml',
        start: 20233513,
        end: 20235029,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/rectanglesbar.xml',
        start: 20235029,
        end: 20236590,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/singlemode.xml',
        start: 20236590,
        end: 20241438,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/slideviewobjectbar.xml',
        start: 20241438,
        end: 20242796,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/slideviewtoolbar.xml',
        start: 20242796,
        end: 20244019,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/standardbar.xml',
        start: 20244019,
        end: 20248351,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/starshapes.xml',
        start: 20248351,
        end: 20250205,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/symbolshapes.xml',
        start: 20250205,
        end: 20252505,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/tableobjectbar.xml',
        start: 20252505,
        end: 20255080,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/textbar.xml',
        start: 20255080,
        end: 20256531,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/textobjectbar.xml',
        start: 20256531,
        end: 20260614,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/toolbar.xml',
        start: 20260614,
        end: 20264513,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/viewerbar.xml',
        start: 20264513,
        end: 20266500,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/toolbar/zoombar.xml',
        start: 20266500,
        end: 20268276,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/annotation.ui',
        start: 20268276,
        end: 20276130,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/annotationtagmenu.ui',
        start: 20276130,
        end: 20278136,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/clientboxfragment.ui',
        start: 20278136,
        end: 20281109,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/currentmastermenu.ui',
        start: 20281109,
        end: 20283970,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/customanimationeffecttab.ui',
        start: 20283970,
        end: 20305914,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/customanimationfragment.ui',
        start: 20305914,
        end: 20323460,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/customanimationproperties.ui',
        start: 20323460,
        end: 20332705,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/customanimationspanel.ui',
        start: 20332705,
        end: 20370534,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/customanimationtexttab.ui',
        start: 20370534,
        end: 20378323,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/customanimationtimingtab.ui',
        start: 20378323,
        end: 20391813,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/customslideshows.ui',
        start: 20391813,
        end: 20406066,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/definecustomslideshow.ui',
        start: 20406066,
        end: 20424510,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/displaywindow.ui',
        start: 20424510,
        end: 20430340,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/dlgfield.ui',
        start: 20430340,
        end: 20443854,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/dockinganimation.ui',
        start: 20443854,
        end: 20479145,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/effectmenu.ui',
        start: 20479145,
        end: 20482078,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/fieldmenu.ui',
        start: 20482078,
        end: 20482373,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/fontsizemenu.ui',
        start: 20482373,
        end: 20484012,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/fontstylemenu.ui',
        start: 20484012,
        end: 20485355,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/gluebox.ui',
        start: 20485355,
        end: 20486158,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/headerfooterdialog.ui',
        start: 20486158,
        end: 20495709,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/headerfootertab.ui',
        start: 20495709,
        end: 20524809,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/impressprinteroptions.ui',
        start: 20524809,
        end: 20547855,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/insertslides.ui',
        start: 20547855,
        end: 20555173,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/interactiondialog.ui',
        start: 20555173,
        end: 20559063,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/interactionpage.ui',
        start: 20559063,
        end: 20583866,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/layoutmenu.ui',
        start: 20583866,
        end: 20585066,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/layoutpanel.ui',
        start: 20585066,
        end: 20586076,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/layoutwindow.ui',
        start: 20586076,
        end: 20592647,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/masterlayoutdlg.ui',
        start: 20592647,
        end: 20604123,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/mastermenu.ui',
        start: 20604123,
        end: 20606048,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/masterpagemenu.ui',
        start: 20606048,
        end: 20606343,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/masterpagepanel.ui',
        start: 20606343,
        end: 20607354,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/masterpagepanelall.ui',
        start: 20607354,
        end: 20608364,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/masterpagepanelrecent.ui',
        start: 20608364,
        end: 20609377,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/navigatorpanel.ui',
        start: 20609377,
        end: 20624998,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/notebookbar.ui',
        start: 20624998,
        end: 21748829,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/notebookbar_compact.ui',
        start: 21748829,
        end: 22834038,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/notebookbar_groupedbar_compact.ui',
        start: 22834038,
        end: 23627454,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/notebookbar_groupedbar_full.ui',
        start: 23627454,
        end: 24370875,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/notebookbar_groups.ui',
        start: 24370875,
        end: 24469419,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/notebookbar_online.ui',
        start: 24469419,
        end: 24472674,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/notebookbar_single.ui',
        start: 24472674,
        end: 25110781,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/noteschildwindow.ui',
        start: 25110781,
        end: 25112542,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/notespanelcontextmenu.ui',
        start: 25112542,
        end: 25112837,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/optimpressgeneralpage.ui',
        start: 25112837,
        end: 25154460,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/pagesfieldbox.ui',
        start: 25154460,
        end: 25155635,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/photoalbum.ui',
        start: 25155635,
        end: 25177399,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/pmimagespage.ui',
        start: 25177399,
        end: 25187528,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/pminfodialog.ui',
        start: 25187528,
        end: 25189424,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/pmintropage.ui',
        start: 25189424,
        end: 25195734,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/pmobjectspage.ui',
        start: 25195734,
        end: 25201520,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/pmslidespage.ui',
        start: 25201520,
        end: 25207650,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/pmsummarypage.ui',
        start: 25207650,
        end: 25220096,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/presentationdialog.ui',
        start: 25220096,
        end: 25275323,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/prntopts.ui',
        start: 25275323,
        end: 25311011,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/remotedialog.ui',
        start: 25311011,
        end: 25318956,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/rotatemenu.ui',
        start: 25318956,
        end: 25321513,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/scalemenu.ui',
        start: 25321513,
        end: 25324350,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/sdviewpage.ui',
        start: 25324350,
        end: 25332366,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/sidebarslidebackground.ui',
        start: 25332366,
        end: 25347386,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/slidecontextmenu.ui',
        start: 25347386,
        end: 25354708,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/slidedesigndialog.ui',
        start: 25354708,
        end: 25366006,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/slidetransitionspanel.ui',
        start: 25366006,
        end: 25391145,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/snapmenu.ui',
        start: 25391145,
        end: 25391440,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/tabledesignpanel.ui',
        start: 25391440,
        end: 25403706,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/tabviewbar.ui',
        start: 25403706,
        end: 25405407,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/simpress/ui/templatedialog.ui',
        start: 25405407,
        end: 25426736,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/menubar/menubar.xml',
        start: 25426736,
        end: 25433935,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/popupmenu/edit.xml',
        start: 25433935,
        end: 25458023,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/popupmenu/view.xml',
        start: 25458023,
        end: 25458746,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/statusbar/statusbar.xml',
        start: 25458746,
        end: 25460467,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/toolbar/fullscreenbar.xml',
        start: 25460467,
        end: 25460785,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/toolbar/standardbar.xml',
        start: 25460785,
        end: 25463032,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/toolbar/toolbar.xml',
        start: 25463032,
        end: 25464662,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/alignmentdialog.ui',
        start: 25464662,
        end: 25475452,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/catalogdialog.ui',
        start: 25475452,
        end: 25487905,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/editwindow.ui',
        start: 25487905,
        end: 25489649,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/embedwindow.ui',
        start: 25489649,
        end: 25491231,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/fontdialog.ui',
        start: 25491231,
        end: 25506836,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/fontsizedialog.ui',
        start: 25506836,
        end: 25529486,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/fonttypedialog.ui',
        start: 25529486,
        end: 25558786,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/mathwindow.ui',
        start: 25558786,
        end: 25560427,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/printeroptions.ui',
        start: 25560427,
        end: 25572605,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/savedefaultsdialog.ui',
        start: 25572605,
        end: 25574331,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/sidebarelements_math.ui',
        start: 25574331,
        end: 25576622,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/sidebarproperties_math.ui',
        start: 25576622,
        end: 25580144,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/smathsettings.ui',
        start: 25580144,
        end: 25611086,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/spacingdialog.ui',
        start: 25611086,
        end: 25707648,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/smath/ui/symdefinedialog.ui',
        start: 25707648,
        end: 25744124,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/menubar/menubar.xml',
        start: 25744124,
        end: 25775877,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/popupmenu/anchor.xml',
        start: 25775877,
        end: 25776608,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/popupmenu/annotation.xml',
        start: 25776608,
        end: 25777687,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/popupmenu/form.xml',
        start: 25777687,
        end: 25780061,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/popupmenu/formrichtext.xml',
        start: 25780061,
        end: 25781850,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/popupmenu/frame.xml',
        start: 25781850,
        end: 25783945,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/popupmenu/graphic.xml',
        start: 25783945,
        end: 25786788,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/popupmenu/insertfield.xml',
        start: 25786788,
        end: 25787608,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/popupmenu/oleobject.xml',
        start: 25787608,
        end: 25789727,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/popupmenu/preview.xml',
        start: 25789727,
        end: 25790381,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/popupmenu/showtrackedchanges.xml',
        start: 25790381,
        end: 25791006,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/popupmenu/source.xml',
        start: 25791006,
        end: 25791577,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/popupmenu/table.xml',
        start: 25791577,
        end: 25798460,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/popupmenu/text.xml',
        start: 25798460,
        end: 25802819,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/statusbar/statusbar.xml',
        start: 25802819,
        end: 25805682,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/arrowshapes.xml',
        start: 25805682,
        end: 25808698,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/basicshapes.xml',
        start: 25808698,
        end: 25811439,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/bezierobjectbar.xml',
        start: 25811439,
        end: 25813346,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/calloutshapes.xml',
        start: 25813346,
        end: 25814967,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/colorbar.xml',
        start: 25814967,
        end: 25816493,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/drawingobjectbar.xml',
        start: 25816493,
        end: 25819603,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/drawtextobjectbar.xml',
        start: 25819603,
        end: 25823325,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/extrusionobjectbar.xml',
        start: 25823325,
        end: 25825113,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/findbar.xml',
        start: 25825113,
        end: 25826685,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/flowchartshapes.xml',
        start: 25826685,
        end: 25830099,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/fontworkobjectbar.xml',
        start: 25830099,
        end: 25831663,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/fontworkshapetype.xml',
        start: 25831663,
        end: 25835292,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/formcontrols.xml',
        start: 25835292,
        end: 25838152,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/formdesign.xml',
        start: 25838152,
        end: 25841556,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/formsfilterbar.xml',
        start: 25841556,
        end: 25842848,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/formsnavigationbar.xml',
        start: 25842848,
        end: 25845331,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/formtextobjectbar.xml',
        start: 25845331,
        end: 25847548,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/frameobjectbar.xml',
        start: 25847548,
        end: 25849974,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/fullscreenbar.xml',
        start: 25849974,
        end: 25851112,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/graffilterbar.xml',
        start: 25851112,
        end: 25852934,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/graphicobjectbar.xml',
        start: 25852934,
        end: 25855130,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/insertbar.xml',
        start: 25855130,
        end: 25857571,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/mediaobjectbar.xml',
        start: 25857571,
        end: 25858798,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/numobjectbar.xml',
        start: 25858798,
        end: 25861124,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/oleobjectbar.xml',
        start: 25861124,
        end: 25864134,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/optimizetablebar.xml',
        start: 25864134,
        end: 25865588,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/previewobjectbar.xml',
        start: 25865588,
        end: 25867714,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/standardbar.xml',
        start: 25867714,
        end: 25872115,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/starshapes.xml',
        start: 25872115,
        end: 25873969,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/symbolshapes.xml',
        start: 25873969,
        end: 25876269,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/tableobjectbar.xml',
        start: 25876269,
        end: 25879843,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/textobjectbar.xml',
        start: 25879843,
        end: 25884385,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/toolbar.xml',
        start: 25884385,
        end: 25885883,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/sweb/toolbar/viewerbar.xml',
        start: 25885883,
        end: 25887708,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/menubar/menubar.xml',
        start: 25887708,
        end: 25923550,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/popupmenu/anchor.xml',
        start: 25923550,
        end: 25924212,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/popupmenu/annotation.xml',
        start: 25924212,
        end: 25925291,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/popupmenu/draw.xml',
        start: 25925291,
        end: 25928826,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/popupmenu/drawtext.xml',
        start: 25928826,
        end: 25930117,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/popupmenu/form.xml',
        start: 25930117,
        end: 25932491,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/popupmenu/formrichtext.xml',
        start: 25932491,
        end: 25934280,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/popupmenu/frame.xml',
        start: 25934280,
        end: 25936375,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/popupmenu/graphic.xml',
        start: 25936375,
        end: 25939218,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/popupmenu/insertfield.xml',
        start: 25939218,
        end: 25940144,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/popupmenu/media.xml',
        start: 25940144,
        end: 25942467,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/popupmenu/oleobject.xml',
        start: 25942467,
        end: 25944586,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/popupmenu/preview.xml',
        start: 25944586,
        end: 25945240,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/popupmenu/table.xml',
        start: 25945240,
        end: 25952123,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/popupmenu/text.xml',
        start: 25952123,
        end: 25956482,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/statusbar/statusbar.xml',
        start: 25956482,
        end: 25958856,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/alignmentbar.xml',
        start: 25958856,
        end: 25960292,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/arrowshapes.xml',
        start: 25960292,
        end: 25963308,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/basicshapes.xml',
        start: 25963308,
        end: 25966049,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/bezierobjectbar.xml',
        start: 25966049,
        end: 25967956,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/calloutshapes.xml',
        start: 25967956,
        end: 25969577,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/colorbar.xml',
        start: 25969577,
        end: 25971103,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/drawbar.xml',
        start: 25971103,
        end: 25974674,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/drawingobjectbar.xml',
        start: 25974674,
        end: 25978586,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/drawtextobjectbar.xml',
        start: 25978586,
        end: 25982308,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/extrusionobjectbar.xml',
        start: 25982308,
        end: 25984096,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/flowchartshapes.xml',
        start: 25984096,
        end: 25987510,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/fontworkobjectbar.xml',
        start: 25987510,
        end: 25989074,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/fontworkshapetype.xml',
        start: 25989074,
        end: 25992703,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/formcontrols.xml',
        start: 25992703,
        end: 25995563,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/formdesign.xml',
        start: 25995563,
        end: 25998967,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/formsfilterbar.xml',
        start: 25998967,
        end: 26000259,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/formsnavigationbar.xml',
        start: 26000259,
        end: 26002741,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/formtextobjectbar.xml',
        start: 26002741,
        end: 26004958,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/frameobjectbar.xml',
        start: 26004958,
        end: 26008186,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/fullscreenbar.xml',
        start: 26008186,
        end: 26009324,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/graffilterbar.xml',
        start: 26009324,
        end: 26011146,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/graphicobjectbar.xml',
        start: 26011146,
        end: 26013285,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/insertbar.xml',
        start: 26013285,
        end: 26015726,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/insertobjectbar.xml',
        start: 26015726,
        end: 26016866,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/mailmerge.xml',
        start: 26016866,
        end: 26018318,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/mediaobjectbar.xml',
        start: 26018318,
        end: 26019545,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/numobjectbar.xml',
        start: 26019545,
        end: 26021871,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/oleobjectbar.xml',
        start: 26021871,
        end: 26024881,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/optimizetablebar.xml',
        start: 26024881,
        end: 26026335,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/previewobjectbar.xml',
        start: 26026335,
        end: 26028461,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/standardbar.xml',
        start: 26028461,
        end: 26033044,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/starshapes.xml',
        start: 26033044,
        end: 26034898,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/symbolshapes.xml',
        start: 26034898,
        end: 26037198,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/tableobjectbar.xml',
        start: 26037198,
        end: 26040772,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/textobjectbar.xml',
        start: 26040772,
        end: 26045314,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/toolbar.xml',
        start: 26045314,
        end: 26046811,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swform/toolbar/viewerbar.xml',
        start: 26046811,
        end: 26048714,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/menubar/menubar.xml',
        start: 26048714,
        end: 26081934,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/anchor.xml',
        start: 26081934,
        end: 26082596,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/annotation.xml',
        start: 26082596,
        end: 26083675,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/draw.xml',
        start: 26083675,
        end: 26087210,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/drawtext.xml',
        start: 26087210,
        end: 26088501,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/form.xml',
        start: 26088501,
        end: 26090875,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/formrichtext.xml',
        start: 26090875,
        end: 26092664,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/frame.xml',
        start: 26092664,
        end: 26094759,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/graphic.xml',
        start: 26094759,
        end: 26097602,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/insertfield.xml',
        start: 26097602,
        end: 26098528,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/media.xml',
        start: 26098528,
        end: 26100851,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/oleobject.xml',
        start: 26100851,
        end: 26102970,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/preview.xml',
        start: 26102970,
        end: 26103624,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/showtrackedchanges.xml',
        start: 26103624,
        end: 26104249,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/table.xml',
        start: 26104249,
        end: 26108222,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/popupmenu/text.xml',
        start: 26108222,
        end: 26110683,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/statusbar/statusbar.xml',
        start: 26110683,
        end: 26113057,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/alignmentbar.xml',
        start: 26113057,
        end: 26114493,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/arrowshapes.xml',
        start: 26114493,
        end: 26117508,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/basicshapes.xml',
        start: 26117508,
        end: 26120150,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/bezierobjectbar.xml',
        start: 26120150,
        end: 26122003,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/calloutshapes.xml',
        start: 26122003,
        end: 26123598,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/colorbar.xml',
        start: 26123598,
        end: 26125124,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/drawbar.xml',
        start: 26125124,
        end: 26127894,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/drawingobjectbar.xml',
        start: 26127894,
        end: 26130919,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/drawtextobjectbar.xml',
        start: 26130919,
        end: 26134641,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/extrusionobjectbar.xml',
        start: 26134641,
        end: 26136404,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/flowchartshapes.xml',
        start: 26136404,
        end: 26139818,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/fontworkobjectbar.xml',
        start: 26139818,
        end: 26141294,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/fontworkshapetype.xml',
        start: 26141294,
        end: 26144923,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/formcontrols.xml',
        start: 26144923,
        end: 26147783,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/formdesign.xml',
        start: 26147783,
        end: 26151187,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/formsfilterbar.xml',
        start: 26151187,
        end: 26152479,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/formsnavigationbar.xml',
        start: 26152479,
        end: 26154900,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/formtextobjectbar.xml',
        start: 26154900,
        end: 26157117,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/frameobjectbar.xml',
        start: 26157117,
        end: 26160345,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/fullscreenbar.xml',
        start: 26160345,
        end: 26160663,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/graffilterbar.xml',
        start: 26160663,
        end: 26162485,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/graphicobjectbar.xml',
        start: 26162485,
        end: 26164370,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/insertbar.xml',
        start: 26164370,
        end: 26166781,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/insertobjectbar.xml',
        start: 26166781,
        end: 26167921,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/mailmerge.xml',
        start: 26167921,
        end: 26169373,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/mediaobjectbar.xml',
        start: 26169373,
        end: 26170600,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/numobjectbar.xml',
        start: 26170600,
        end: 26172402,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/oleobjectbar.xml',
        start: 26172402,
        end: 26175412,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/optimizetablebar.xml',
        start: 26175412,
        end: 26176866,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/previewobjectbar.xml',
        start: 26176866,
        end: 26178992,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/standardbar.xml',
        start: 26178992,
        end: 26182150,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/starshapes.xml',
        start: 26182150,
        end: 26184003,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/symbolshapes.xml',
        start: 26184003,
        end: 26186302,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/tableobjectbar.xml',
        start: 26186302,
        end: 26188838,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/textobjectbar.xml',
        start: 26188838,
        end: 26193380,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/toolbar.xml',
        start: 26193380,
        end: 26194877,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swreport/toolbar/viewerbar.xml',
        start: 26194877,
        end: 26196702,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/menubar/menubar.xml',
        start: 26196702,
        end: 26236981,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/menubar/mscompatibleformsmenu.xml',
        start: 26236981,
        end: 26239021,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/anchor.xml',
        start: 26239021,
        end: 26239683,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/annotation.xml',
        start: 26239683,
        end: 26240920,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/draw.xml',
        start: 26240920,
        end: 26244455,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/drawtext.xml',
        start: 26244455,
        end: 26245746,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/form.xml',
        start: 26245746,
        end: 26248120,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/formrichtext.xml',
        start: 26248120,
        end: 26249909,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/frame.xml',
        start: 26249909,
        end: 26252051,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/graphic.xml',
        start: 26252051,
        end: 26254894,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/insertfield.xml',
        start: 26254894,
        end: 26255820,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/media.xml',
        start: 26255820,
        end: 26258143,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/notebookbar.xml',
        start: 26258143,
        end: 26259065,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/oleobject.xml',
        start: 26259065,
        end: 26261184,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/preview.xml',
        start: 26261184,
        end: 26261838,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/showtrackedchanges.xml',
        start: 26261838,
        end: 26262463,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/table.xml',
        start: 26262463,
        end: 26269632,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/popupmenu/text.xml',
        start: 26269632,
        end: 26274158,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/statusbar/statusbar.xml',
        start: 26274158,
        end: 26277183,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/alignmentbar.xml',
        start: 26277183,
        end: 26278619,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/arrowsbar.xml',
        start: 26278619,
        end: 26280308,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/arrowshapes.xml',
        start: 26280308,
        end: 26283324,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/basicshapes.xml',
        start: 26283324,
        end: 26286065,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/bezierobjectbar.xml',
        start: 26286065,
        end: 26287943,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/calloutshapes.xml',
        start: 26287943,
        end: 26289564,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/changes.xml',
        start: 26289564,
        end: 26291735,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/classificationbar.xml',
        start: 26291735,
        end: 26292464,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/colorbar.xml',
        start: 26292464,
        end: 26293990,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/drawbar.xml',
        start: 26293990,
        end: 26297713,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/drawingobjectbar.xml',
        start: 26297713,
        end: 26301625,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/drawtextobjectbar.xml',
        start: 26301625,
        end: 26305347,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/extrusionobjectbar.xml',
        start: 26305347,
        end: 26307135,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/findbar.xml',
        start: 26307135,
        end: 26308979,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/flowchartshapes.xml',
        start: 26308979,
        end: 26312393,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/fontworkobjectbar.xml',
        start: 26312393,
        end: 26313957,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/fontworkshapetype.xml',
        start: 26313957,
        end: 26317586,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/formcontrols.xml',
        start: 26317586,
        end: 26320446,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/formdesign.xml',
        start: 26320446,
        end: 26323850,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/formsfilterbar.xml',
        start: 26323850,
        end: 26325142,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/formsnavigationbar.xml',
        start: 26325142,
        end: 26327624,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/formtextobjectbar.xml',
        start: 26327624,
        end: 26329841,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/frameobjectbar.xml',
        start: 26329841,
        end: 26333069,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/fullscreenbar.xml',
        start: 26333069,
        end: 26334207,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/graffilterbar.xml',
        start: 26334207,
        end: 26336029,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/graphicobjectbar.xml',
        start: 26336029,
        end: 26338168,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/insertbar.xml',
        start: 26338168,
        end: 26340609,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/linesbar.xml',
        start: 26340609,
        end: 26342177,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/mailmerge.xml',
        start: 26342177,
        end: 26343629,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/mediaobjectbar.xml',
        start: 26343629,
        end: 26344856,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/navigationobjectbar.xml',
        start: 26344856,
        end: 26345503,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/notebookbarshortcuts.xml',
        start: 26345503,
        end: 26346241,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/numobjectbar.xml',
        start: 26346241,
        end: 26348567,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/oleobjectbar.xml',
        start: 26348567,
        end: 26351577,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/optimizetablebar.xml',
        start: 26351577,
        end: 26353031,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/previewobjectbar.xml',
        start: 26353031,
        end: 26355157,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/singlemode-annotation.xml',
        start: 26355157,
        end: 26357331,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/singlemode-draw.xml',
        start: 26357331,
        end: 26360673,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/singlemode-drawtext.xml',
        start: 26360673,
        end: 26363318,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/singlemode-form.xml',
        start: 26363318,
        end: 26365903,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/singlemode-frame.xml',
        start: 26365903,
        end: 26368385,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/singlemode-graphic.xml',
        start: 26368385,
        end: 26371062,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/singlemode-media.xml',
        start: 26371062,
        end: 26373011,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/singlemode-ole.xml',
        start: 26373011,
        end: 26375358,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/singlemode-printpreview.xml',
        start: 26375358,
        end: 26377586,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/singlemode-table.xml',
        start: 26377586,
        end: 26382550,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/singlemode-text.xml',
        start: 26382550,
        end: 26388189,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/singlemode.xml',
        start: 26388189,
        end: 26389511,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/standardbar.xml',
        start: 26389511,
        end: 26394372,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/starshapes.xml',
        start: 26394372,
        end: 26396226,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/symbolshapes.xml',
        start: 26396226,
        end: 26398526,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/tableobjectbar.xml',
        start: 26398526,
        end: 26402100,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/textobjectbar.xml',
        start: 26402100,
        end: 26406642,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/textstylebar.xml',
        start: 26406642,
        end: 26412468,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/toolbar.xml',
        start: 26412468,
        end: 26413965,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/toolbar/viewerbar.xml',
        start: 26413965,
        end: 26415868,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/abstractdialog.ui',
        start: 26415868,
        end: 26427456,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/addentrydialog.ui',
        start: 26427456,
        end: 26432862,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/addressblockdialog.ui',
        start: 26432862,
        end: 26458978,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/addressfragment.ui',
        start: 26458978,
        end: 26459856,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/alreadyexistsdialog.ui',
        start: 26459856,
        end: 26464823,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/annotation.ui',
        start: 26464823,
        end: 26475371,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/asciifilterdialog.ui',
        start: 26475371,
        end: 26493194,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/asksearchdialog.ui',
        start: 26493194,
        end: 26496992,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/assignfieldsdialog.ui',
        start: 26496992,
        end: 26512402,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/assignfragment.ui',
        start: 26512402,
        end: 26513234,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/assignstylesdialog.ui',
        start: 26513234,
        end: 26537977,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/attachnamedialog.ui',
        start: 26537977,
        end: 26542932,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/authenticationsettingsdialog.ui',
        start: 26542932,
        end: 26572144,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/autoformattable.ui',
        start: 26572144,
        end: 26596194,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/autotext.ui',
        start: 26596194,
        end: 26626873,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/bibliofragment.ui',
        start: 26626873,
        end: 26633809,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/bibliographyentry.ui',
        start: 26633809,
        end: 26652089,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/bookmarkmenu.ui',
        start: 26652089,
        end: 26652384,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/bulletsandnumbering.ui',
        start: 26652384,
        end: 26669427,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/businessdatapage.ui',
        start: 26669427,
        end: 26697287,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/calendar.ui',
        start: 26697287,
        end: 26698272,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/cannotsavelabeldialog.ui',
        start: 26698272,
        end: 26700002,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/captiondialog.ui',
        start: 26700002,
        end: 26703924,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/captionoptions.ui',
        start: 26703924,
        end: 26723617,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/cardmediumpage.ui',
        start: 26723617,
        end: 26751313,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/ccdialog.ui',
        start: 26751313,
        end: 26761302,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/characterproperties.ui',
        start: 26761302,
        end: 26773466,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/charurlpage.ui',
        start: 26773466,
        end: 26790144,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/checkbox.ui',
        start: 26790144,
        end: 26791168,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/columndialog.ui',
        start: 26791168,
        end: 26795574,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/columnpage.ui',
        start: 26795574,
        end: 26842216,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/columnwidth.ui',
        start: 26842216,
        end: 26851787,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/combobox.ui',
        start: 26851787,
        end: 26853603,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/comboboxfragment.ui',
        start: 26853603,
        end: 26854261,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/conditionpage.ui',
        start: 26854261,
        end: 26870035,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/contentcontrolaliasbutton.ui',
        start: 26870035,
        end: 26871117,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/contentcontrolcalendar.ui',
        start: 26871117,
        end: 26872102,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/contentcontroldlg.ui',
        start: 26872102,
        end: 26900214,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/contentcontroldropdown.ui',
        start: 26900214,
        end: 26902998,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/contentcontrollistitemdlg.ui',
        start: 26902998,
        end: 26910280,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/converttexttable.ui',
        start: 26910280,
        end: 27001656,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/createaddresslist.ui',
        start: 27001656,
        end: 27026854,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/createauthorentry.ui',
        start: 27026854,
        end: 27035588,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/createautomarkdialog.ui',
        start: 27035588,
        end: 27041362,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/customizeaddrlistdialog.ui',
        start: 27041362,
        end: 27056157,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/datasourcesunavailabledialog.ui',
        start: 27056157,
        end: 27058074,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/dateformfielddialog.ui',
        start: 27058074,
        end: 27065242,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/dropcapspage.ui',
        start: 27065242,
        end: 27084356,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/dropdownfielddialog.ui',
        start: 27084356,
        end: 27095747,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/dropdownformfielddialog.ui',
        start: 27095747,
        end: 27109229,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/editbox.ui',
        start: 27109229,
        end: 27110180,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/editcategories.ui',
        start: 27110180,
        end: 27125842,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/editfielddialog.ui',
        start: 27125842,
        end: 27134646,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/editsectiondialog.ui',
        start: 27134646,
        end: 27179012,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/endnotepage.ui',
        start: 27179012,
        end: 27194309,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/envaddresspage.ui',
        start: 27194309,
        end: 27212263,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/envdialog.ui',
        start: 27212263,
        end: 27223627,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/envformatpage.ui',
        start: 27223627,
        end: 27258617,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/envprinterpage.ui',
        start: 27258617,
        end: 27284994,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/exchangedatabases.ui',
        start: 27284994,
        end: 27304806,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/fielddialog.ui',
        start: 27304806,
        end: 27320585,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/findentrydialog.ui',
        start: 27320585,
        end: 27330782,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/flddbpage.ui',
        start: 27330782,
        end: 27356868,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/flddocinfopage.ui',
        start: 27356868,
        end: 27372853,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/flddocumentpage.ui',
        start: 27372853,
        end: 27395827,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/fldfuncpage.ui',
        start: 27395827,
        end: 27431070,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/fldrefpage.ui',
        start: 27431070,
        end: 27458991,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/fldvarpage.ui',
        start: 27458991,
        end: 27488495,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/floatingsync.ui',
        start: 27488495,
        end: 27490790,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/footendnotedialog.ui',
        start: 27490790,
        end: 27499043,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/footnoteareapage.ui',
        start: 27499043,
        end: 27521108,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/footnotepage.ui',
        start: 27521108,
        end: 27546911,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/footnotesendnotestabpage.ui',
        start: 27546911,
        end: 27576731,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/formatsectiondialog.ui',
        start: 27576731,
        end: 27588352,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/formattablepage.ui',
        start: 27588352,
        end: 27620669,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/formdropdown.ui',
        start: 27620669,
        end: 27623443,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/framedialog.ui',
        start: 27623443,
        end: 27637108,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/frmaddpage.ui',
        start: 27637108,
        end: 27668924,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/frmtypepage.ui',
        start: 27668924,
        end: 27716524,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/frmurlpage.ui',
        start: 27716524,
        end: 27729728,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/hfmenubutton.ui',
        start: 27729728,
        end: 27733603,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/indentpage.ui',
        start: 27733603,
        end: 27742209,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/indexentry.ui',
        start: 27742209,
        end: 27781050,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/infonotfounddialog.ui',
        start: 27781050,
        end: 27782528,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/inforeadonlydialog.ui',
        start: 27782528,
        end: 27784189,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/inputeditbox.ui',
        start: 27784189,
        end: 27785145,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/inputfielddialog.ui',
        start: 27785145,
        end: 27795530,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/inputwinmenu.ui',
        start: 27795530,
        end: 27819400,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/insertautotextdialog.ui',
        start: 27819400,
        end: 27826707,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/insertbookmark.ui',
        start: 27826707,
        end: 27846740,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/insertbreak.ui',
        start: 27846740,
        end: 27863520,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/insertcaption.ui',
        start: 27863520,
        end: 27887030,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/insertdbcolumnsdialog.ui',
        start: 27887030,
        end: 27938238,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/insertfootnote.ui',
        start: 27938238,
        end: 27958707,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/insertscript.ui',
        start: 27958707,
        end: 27974471,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/insertsectiondialog.ui',
        start: 27974471,
        end: 27984316,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/inserttable.ui',
        start: 27984316,
        end: 28013769,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/jumpposbox.ui',
        start: 28013769,
        end: 28014676,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/labeldialog.ui',
        start: 28014676,
        end: 28028714,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/labelformatpage.ui',
        start: 28028714,
        end: 28049328,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/labeloptionspage.ui',
        start: 28049328,
        end: 28064588,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/linenumbering.ui',
        start: 28064588,
        end: 28100739,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mailconfigpage.ui',
        start: 28100739,
        end: 28124040,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mailmerge.ui',
        start: 28124040,
        end: 28178841,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mailmergedialog.ui',
        start: 28178841,
        end: 28185889,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/managechangessidebar.ui',
        start: 28185889,
        end: 28191577,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mastercontextmenu.ui',
        start: 28191577,
        end: 28197692,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mergeconnectdialog.ui',
        start: 28197692,
        end: 28205783,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mergetabledialog.ui',
        start: 28205783,
        end: 28213209,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mmaddressblockpage.ui',
        start: 28213209,
        end: 28245465,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mmcreatingdialog.ui',
        start: 28245465,
        end: 28250789,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mmlayoutpage.ui',
        start: 28250789,
        end: 28276510,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mmmailbody.ui',
        start: 28276510,
        end: 28304500,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mmoutputtypepage.ui',
        start: 28304500,
        end: 28312631,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mmresultemaildialog.ui',
        start: 28312631,
        end: 28341332,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mmresultprintdialog.ui',
        start: 28341332,
        end: 28358838,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mmresultsavedialog.ui',
        start: 28358838,
        end: 28374408,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mmsalutationpage.ui',
        start: 28374408,
        end: 28407372,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mmselectpage.ui',
        start: 28407372,
        end: 28420594,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/mmsendmails.ui',
        start: 28420594,
        end: 28437162,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/navigatorcontextmenu.ui',
        start: 28437162,
        end: 28461670,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/navigatorpanel.ui',
        start: 28461670,
        end: 28517441,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/newuserindexdialog.ui',
        start: 28517441,
        end: 28524416,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/notebookbar.ui',
        start: 28524416,
        end: 29552069,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/notebookbar_compact.ui',
        start: 29552069,
        end: 30541587,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/notebookbar_groupedbar_compact.ui',
        start: 30541587,
        end: 31250773,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/notebookbar_groupedbar_full.ui',
        start: 31250773,
        end: 32281325,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/notebookbar_groups.ui',
        start: 32281325,
        end: 32402774,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/notebookbar_online.ui',
        start: 32402774,
        end: 32407123,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/notebookbar_single.ui',
        start: 32407123,
        end: 32937520,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/numberingnamedialog.ui',
        start: 32937520,
        end: 32947240,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/numberinput.ui',
        start: 32947240,
        end: 32952934,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/numparapage.ui',
        start: 32952934,
        end: 32982060,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/objectdialog.ui',
        start: 32982060,
        end: 32994725,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/optcaptionpage.ui',
        start: 32994725,
        end: 33038678,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/optcomparison.ui',
        start: 33038678,
        end: 33047823,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/optcompatpage.ui',
        start: 33047823,
        end: 33054868,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/optfonttabpage.ui',
        start: 33054868,
        end: 33081552,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/optformataidspage.ui',
        start: 33081552,
        end: 33128980,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/optgeneralpage.ui',
        start: 33128980,
        end: 33162130,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/optredlinepage.ui',
        start: 33162130,
        end: 33196247,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/opttablepage.ui',
        start: 33196247,
        end: 33240308,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/opttestpage.ui',
        start: 33240308,
        end: 33250069,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/outlinebutton.ui',
        start: 33250069,
        end: 33252252,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/outlinenumbering.ui',
        start: 33252252,
        end: 33270452,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/outlinenumberingpage.ui',
        start: 33270452,
        end: 33293690,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/outlinepositionpage.ui',
        start: 33293690,
        end: 33321611,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/pagecolumncontrol.ui',
        start: 33321611,
        end: 33334194,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/pagefooterpanel.ui',
        start: 33334194,
        end: 33339587,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/pageformatpanel.ui',
        start: 33339587,
        end: 33347155,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/pageheaderpanel.ui',
        start: 33347155,
        end: 33352548,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/pagemargincontrol.ui',
        start: 33352548,
        end: 33376421,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/pageorientationcontrol.ui',
        start: 33376421,
        end: 33379464,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/pagesizecontrol.ui',
        start: 33379464,
        end: 33384428,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/pagestylemenu.ui',
        start: 33384428,
        end: 33384723,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/pagestylespanel.ui',
        start: 33384723,
        end: 33396176,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/paradialog.ui',
        start: 33396176,
        end: 33412554,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/pbmenubutton.ui',
        start: 33412554,
        end: 33414891,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/picturedialog.ui',
        start: 33414891,
        end: 33436050,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/picturepage.ui',
        start: 33436050,
        end: 33459181,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/poseditbox.ui',
        start: 33459181,
        end: 33460233,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/previewmenu.ui',
        start: 33460233,
        end: 33461781,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/previewzoomdialog.ui',
        start: 33461781,
        end: 33470843,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/printeroptions.ui',
        start: 33470843,
        end: 33484955,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/printmergedialog.ui',
        start: 33484955,
        end: 33489273,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/printmonitordialog.ui',
        start: 33489273,
        end: 33494084,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/printoptionspage.ui',
        start: 33494084,
        end: 33533969,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/privateuserpage.ui',
        start: 33533969,
        end: 33565096,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/querycontinuebegindialog.ui',
        start: 33565096,
        end: 33566891,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/querycontinueenddialog.ui',
        start: 33566891,
        end: 33568666,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/querydefaultcompatdialog.ui',
        start: 33568666,
        end: 33570486,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/querysavelabeldialog.ui',
        start: 33570486,
        end: 33572298,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/readonlymenu.ui',
        start: 33572298,
        end: 33582592,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/renameautotextdialog.ui',
        start: 33582592,
        end: 33594938,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/renameentrydialog.ui',
        start: 33594938,
        end: 33600359,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/renameobjectdialog.ui',
        start: 33600359,
        end: 33607336,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/rowheight.ui',
        start: 33607336,
        end: 33615659,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/saveashtmldialog.ui',
        start: 33615659,
        end: 33617406,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/savelabeldialog.ui',
        start: 33617406,
        end: 33626870,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/savemonitordialog.ui',
        start: 33626870,
        end: 33631702,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/sectionpage.ui',
        start: 33631702,
        end: 33663589,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/selectaddressdialog.ui',
        start: 33663589,
        end: 33682236,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/selectautotextdialog.ui',
        start: 33682236,
        end: 33689223,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/selectblockdialog.ui',
        start: 33689223,
        end: 33708042,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/selectindexdialog.ui',
        start: 33708042,
        end: 33716084,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/selecttabledialog.ui',
        start: 33716084,
        end: 33727291,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/sidebarstylepresets.ui',
        start: 33727291,
        end: 33729635,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/sidebartableedit.ui',
        start: 33729635,
        end: 33757870,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/sidebartheme.ui',
        start: 33757870,
        end: 33760722,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/sidebarwrap.ui',
        start: 33760722,
        end: 33768531,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/sortdialog.ui',
        start: 33768531,
        end: 33823352,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/spellmenu.ui',
        start: 33823352,
        end: 33829610,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/splittable.ui',
        start: 33829610,
        end: 33840326,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/statisticsinfopage.ui',
        start: 33840326,
        end: 33851680,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/stringinput.ui',
        start: 33851680,
        end: 33857158,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/subjectdialog.ui',
        start: 33857158,
        end: 33862188,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/tablecolumnpage.ui',
        start: 33862188,
        end: 33885163,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/tablepreviewdialog.ui',
        start: 33885163,
        end: 33890250,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/tableproperties.ui',
        start: 33890250,
        end: 33903385,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/tabletextflowpage.ui',
        start: 33903385,
        end: 33933012,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/templatedialog1.ui',
        start: 33933012,
        end: 33946611,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/templatedialog16.ui',
        start: 33946611,
        end: 33960838,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/templatedialog2.ui',
        start: 33960838,
        end: 33983973,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/templatedialog4.ui',
        start: 33983973,
        end: 33999039,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/templatedialog8.ui',
        start: 33999039,
        end: 34015132,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/testmailsettings.ui',
        start: 34015132,
        end: 34030677,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/textgridpage.ui',
        start: 34030677,
        end: 34061932,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/titlepage.ui',
        start: 34061932,
        end: 34095031,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/tocdialog.ui',
        start: 34095031,
        end: 34111511,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/tocentriespage.ui',
        start: 34111511,
        end: 34187218,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/tocindexpage.ui',
        start: 34187218,
        end: 34263300,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/tocstylespage.ui',
        start: 34263300,
        end: 34276020,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/tokenwidget.ui',
        start: 34276020,
        end: 34280584,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/toxbuttonwidget.ui',
        start: 34280584,
        end: 34280942,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/toxentrywidget.ui',
        start: 34280942,
        end: 34281394,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/translationdialog.ui',
        start: 34281394,
        end: 34286749,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/unfloatbutton.ui',
        start: 34286749,
        end: 34287819,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/viewoptionspage.ui',
        start: 34287819,
        end: 34338511,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/warndatasourcedialog.ui',
        start: 34338511,
        end: 34341988,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/warnemaildialog.ui',
        start: 34341988,
        end: 34345336,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/watermarkdialog.ui',
        start: 34345336,
        end: 34360050,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/wordcount-mobile.ui',
        start: 34360050,
        end: 34390720,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/wordcount.ui',
        start: 34390720,
        end: 34407611,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/wrapdialog.ui',
        start: 34407611,
        end: 34411855,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/wrappage.ui',
        start: 34411855,
        end: 34450703,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swriter/ui/zoombox.ui',
        start: 34450703,
        end: 34451784,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/menubar/menubar.xml',
        start: 34451784,
        end: 34489798,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/anchor.xml',
        start: 34489798,
        end: 34490460,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/annotation.xml',
        start: 34490460,
        end: 34491539,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/draw.xml',
        start: 34491539,
        end: 34495074,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/drawtext.xml',
        start: 34495074,
        end: 34496365,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/form.xml',
        start: 34496365,
        end: 34498739,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/formrichtext.xml',
        start: 34498739,
        end: 34500528,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/frame.xml',
        start: 34500528,
        end: 34502623,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/graphic.xml',
        start: 34502623,
        end: 34505466,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/insertfield.xml',
        start: 34505466,
        end: 34506392,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/media.xml',
        start: 34506392,
        end: 34508715,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/oleobject.xml',
        start: 34508715,
        end: 34510834,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/preview.xml',
        start: 34510834,
        end: 34511488,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/showtrackedchanges.xml',
        start: 34511488,
        end: 34512113,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/table.xml',
        start: 34512113,
        end: 34518996,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/popupmenu/text.xml',
        start: 34518996,
        end: 34523304,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/statusbar/statusbar.xml',
        start: 34523304,
        end: 34526167,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/alignmentbar.xml',
        start: 34526167,
        end: 34527603,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/arrowshapes.xml',
        start: 34527603,
        end: 34530619,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/basicshapes.xml',
        start: 34530619,
        end: 34533360,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/bezierobjectbar.xml',
        start: 34533360,
        end: 34535267,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/calloutshapes.xml',
        start: 34535267,
        end: 34536888,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/colorbar.xml',
        start: 34536888,
        end: 34538414,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/drawbar.xml',
        start: 34538414,
        end: 34541985,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/drawingobjectbar.xml',
        start: 34541985,
        end: 34545897,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/drawtextobjectbar.xml',
        start: 34545897,
        end: 34549619,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/extrusionobjectbar.xml',
        start: 34549619,
        end: 34551407,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/findbar.xml',
        start: 34551407,
        end: 34552979,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/flowchartshapes.xml',
        start: 34552979,
        end: 34556393,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/fontworkobjectbar.xml',
        start: 34556393,
        end: 34557957,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/fontworkshapetype.xml',
        start: 34557957,
        end: 34561586,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/formcontrols.xml',
        start: 34561586,
        end: 34564446,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/formdesign.xml',
        start: 34564446,
        end: 34567933,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/formsfilterbar.xml',
        start: 34567933,
        end: 34569225,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/formsnavigationbar.xml',
        start: 34569225,
        end: 34571707,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/formtextobjectbar.xml',
        start: 34571707,
        end: 34573924,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/frameobjectbar.xml',
        start: 34573924,
        end: 34577152,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/fullscreenbar.xml',
        start: 34577152,
        end: 34578290,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/graffilterbar.xml',
        start: 34578290,
        end: 34580112,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/graphicobjectbar.xml',
        start: 34580112,
        end: 34582251,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/insertbar.xml',
        start: 34582251,
        end: 34584692,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/insertobjectbar.xml',
        start: 34584692,
        end: 34585832,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/mailmerge.xml',
        start: 34585832,
        end: 34587284,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/mediaobjectbar.xml',
        start: 34587284,
        end: 34588511,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/numobjectbar.xml',
        start: 34588511,
        end: 34590837,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/oleobjectbar.xml',
        start: 34590837,
        end: 34593847,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/optimizetablebar.xml',
        start: 34593847,
        end: 34595301,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/previewobjectbar.xml',
        start: 34595301,
        end: 34597427,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/standardbar.xml',
        start: 34597427,
        end: 34602278,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/starshapes.xml',
        start: 34602278,
        end: 34604132,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/symbolshapes.xml',
        start: 34604132,
        end: 34606432,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/tableobjectbar.xml',
        start: 34606432,
        end: 34610006,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/textobjectbar.xml',
        start: 34610006,
        end: 34614548,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/toolbar.xml',
        start: 34614548,
        end: 34616045,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/modules/swxform/toolbar/viewerbar.xml',
        start: 34616045,
        end: 34617870,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/addtargetdialog.ui',
        start: 34617870,
        end: 34631084,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/alienwarndialog.ui',
        start: 34631084,
        end: 34635416,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/autoredactdialog.ui',
        start: 34635416,
        end: 34651016,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/bookmarkdialog.ui',
        start: 34651016,
        end: 34657318,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/bookmarkmenu.ui',
        start: 34657318,
        end: 34658847,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/charmapcontrol.ui',
        start: 34658847,
        end: 34684797,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/charviewmenu.ui',
        start: 34684797,
        end: 34685806,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/checkin.ui',
        start: 34685806,
        end: 34692832,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/classificationbox.ui',
        start: 34692832,
        end: 34694681,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/cmisinfopage.ui',
        start: 34694681,
        end: 34696513,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/cmisline.ui',
        start: 34696513,
        end: 34701842,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/commandpopup.ui',
        start: 34701842,
        end: 34705753,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/custominfopage.ui',
        start: 34705753,
        end: 34712143,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/deck.ui',
        start: 34712143,
        end: 34718482,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/descriptioninfopage.ui',
        start: 34718482,
        end: 34727349,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/developmenttool.ui',
        start: 34727349,
        end: 34761878,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/devtoolsmenu.ui',
        start: 34761878,
        end: 34762527,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/documentfontspage.ui',
        start: 34762527,
        end: 34770400,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/documentinfopage.ui',
        start: 34770400,
        end: 34791381,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/documentpropertiesdialog.ui',
        start: 34791381,
        end: 34804508,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/editdocumentdialog.ui',
        start: 34804508,
        end: 34808097,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/editdurationdialog.ui',
        start: 34808097,
        end: 34825874,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/errorfindemaildialog.ui',
        start: 34825874,
        end: 34827678,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/extrabutton.ui',
        start: 34827678,
        end: 34828563,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/floatingrecord.ui',
        start: 34828563,
        end: 34831100,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/helpbookmarkpage.ui',
        start: 34831100,
        end: 34835381,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/helpcontentpage.ui',
        start: 34835381,
        end: 34838135,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/helpcontrol.ui',
        start: 34838135,
        end: 34846905,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/helpindexpage.ui',
        start: 34846905,
        end: 34852980,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/helpmanual.ui',
        start: 34852980,
        end: 34858507,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/helpsearchpage.ui',
        start: 34858507,
        end: 34866082,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/helpwindow.ui',
        start: 34866082,
        end: 34875076,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/infobar.ui',
        start: 34875076,
        end: 34884111,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/inputdialog.ui',
        start: 34884111,
        end: 34889751,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/licensedialog.ui',
        start: 34889751,
        end: 34894523,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/linefragment.ui',
        start: 34894523,
        end: 34904701,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/linkeditdialog.ui',
        start: 34904701,
        end: 34915771,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/loadtemplatedialog.ui',
        start: 34915771,
        end: 34940470,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/managestylepage.ui',
        start: 34940470,
        end: 34951517,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/navigator.ui',
        start: 34951517,
        end: 34951953,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/newstyle.ui',
        start: 34951953,
        end: 34962118,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/notebookbar.ui',
        start: 34962118,
        end: 34966392,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/notebookbarpopup.ui',
        start: 34966392,
        end: 34967421,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/optprintpage.ui',
        start: 34967421,
        end: 35009485,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/panel.ui',
        start: 35009485,
        end: 35014422,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/password.ui',
        start: 35014422,
        end: 35036602,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/printeroptionsdialog.ui',
        start: 35036602,
        end: 35040615,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/querysavedialog.ui',
        start: 35040615,
        end: 35044780,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/safemodequerydialog.ui',
        start: 35044780,
        end: 35047894,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/saveastemplatedlg.ui',
        start: 35047894,
        end: 35061245,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/searchdialog.ui',
        start: 35061245,
        end: 35070849,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/securityinfopage.ui',
        start: 35070849,
        end: 35077451,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/singletabdialog.ui',
        start: 35077451,
        end: 35081176,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/startcenter.ui',
        start: 35081176,
        end: 35118301,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/stylecontextmenu.ui',
        start: 35118301,
        end: 35120315,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/tabbar.ui',
        start: 35120315,
        end: 35120711,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/tabbarcontents.ui',
        start: 35120711,
        end: 35127919,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/tabbutton.ui',
        start: 35127919,
        end: 35128800,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/templatecategorydlg.ui',
        start: 35128800,
        end: 35139509,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/templatedlg.ui',
        start: 35139509,
        end: 35167174,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/templatepanel.ui',
        start: 35167174,
        end: 35183708,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/urlbox.ui',
        start: 35183708,
        end: 35184791,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/versioncommentdialog.ui',
        start: 35184791,
        end: 35192637,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/sfx/ui/versionscmis.ui',
        start: 35192637,
        end: 35205150,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/sfx/ui/versionsofdialog.ui',
        start: 35205150,
        end: 35225007,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/simpress/layoutlist.xml',
        start: 35225007,
        end: 35232065,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/simpress/objectlist.xml',
        start: 35232065,
        end: 35234965,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/simpress/styles.xml',
        start: 35234965,
        end: 35246984,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svt/ui/addresstemplatedialog.ui',
        start: 35246984,
        end: 35282314,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/calendar.ui',
        start: 35282314,
        end: 35285302,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/checkboxcontrol.ui',
        start: 35285302,
        end: 35286486,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/combocontrol.ui',
        start: 35286486,
        end: 35287670,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/datewindow.ui',
        start: 35287670,
        end: 35291913,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/editcontrol.ui',
        start: 35291913,
        end: 35292928,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/emptypage.ui',
        start: 35292928,
        end: 35293453,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/fileviewmenu.ui',
        start: 35293453,
        end: 35294435,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svt/ui/fixedimagecontrol.ui',
        start: 35294435,
        end: 35295311,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svt/ui/fixedtextcontrol.ui',
        start: 35295311,
        end: 35296079,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/graphicexport.ui',
        start: 35296079,
        end: 35355515,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/inputbox.ui',
        start: 35355515,
        end: 35360276,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/interimparent.ui',
        start: 35360276,
        end: 35360717,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svt/ui/javadisableddialog.ui',
        start: 35360717,
        end: 35364685,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/linewindow.ui',
        start: 35364685,
        end: 35367206,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/listcontrol.ui',
        start: 35367206,
        end: 35368050,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/managedtoolbar.ui',
        start: 35368050,
        end: 35368779,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/placeedit.ui',
        start: 35368779,
        end: 35390206,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svt/ui/printersetupdialog.ui',
        start: 35390206,
        end: 35404078,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svt/ui/querydeletedialog.ui',
        start: 35404078,
        end: 35408966,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/restartdialog.ui',
        start: 35408966,
        end: 35423934,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/scrollbars.ui',
        start: 35423934,
        end: 35425693,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svt/ui/spinfieldcontrol.ui',
        start: 35425693,
        end: 35426849,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/subtoolbar.ui',
        start: 35426849,
        end: 35427461,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/tabbaredit.ui',
        start: 35427461,
        end: 35428665,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/tabbuttons.ui',
        start: 35428665,
        end: 35433953,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svt/ui/tabbuttonsmirrored.ui',
        start: 35433953,
        end: 35439239,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/textviewcontrol.ui',
        start: 35439239,
        end: 35440801,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svt/ui/thineditcontrol.ui',
        start: 35440801,
        end: 35444514,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/absrecbox.ui',
        start: 35444514,
        end: 35446165,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/acceptrejectchangesdialog.ui',
        start: 35446165,
        end: 35457365,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/accessibilitycheckentry.ui',
        start: 35457365,
        end: 35462530,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/addconditiondialog.ui',
        start: 35462530,
        end: 35473357,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/adddataitemdialog.ui',
        start: 35473357,
        end: 35498542,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/addinstancedialog.ui',
        start: 35498542,
        end: 35507780,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/addmodeldialog.ui',
        start: 35507780,
        end: 35515738,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/addnamespacedialog.ui',
        start: 35515738,
        end: 35523439,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/addsubmissiondialog.ui',
        start: 35523439,
        end: 35536378,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/applystylebox.ui',
        start: 35536378,
        end: 35537532,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/asianphoneticguidedialog.ui',
        start: 35537532,
        end: 35567397,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/cellmenu.ui',
        start: 35567397,
        end: 35568026,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/charsetmenu.ui',
        start: 35568026,
        end: 35569786,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/checkbuttonbox.ui',
        start: 35569786,
        end: 35570817,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/chineseconversiondialog.ui',
        start: 35570817,
        end: 35585033,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/chinesedictionary.ui',
        start: 35585033,
        end: 35616680,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/classificationdialog.ui',
        start: 35616680,
        end: 35651140,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/clipboardmenu.ui',
        start: 35651140,
        end: 35651436,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/colorwindow.ui',
        start: 35651436,
        end: 35660519,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/colsmenu.ui',
        start: 35660519,
        end: 35664603,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/columnswindow.ui',
        start: 35664603,
        end: 35667034,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/compressgraphicdialog.ui',
        start: 35667034,
        end: 35705936,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/crashreportdlg.ui',
        start: 35705936,
        end: 35715873,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/currencywindow.ui',
        start: 35715873,
        end: 35719841,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/datanavigator.ui',
        start: 35719841,
        end: 35733991,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/defaultshapespanel.ui',
        start: 35733991,
        end: 35752024,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/deletefooterdialog.ui',
        start: 35752024,
        end: 35755431,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/deleteheaderdialog.ui',
        start: 35755431,
        end: 35758838,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/depthwindow.ui',
        start: 35758838,
        end: 35766286,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/directionwindow.ui',
        start: 35766286,
        end: 35770678,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/docking3deffects.ui',
        start: 35770678,
        end: 35909318,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/dockingcolorreplace.ui',
        start: 35909318,
        end: 35941260,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/dockingcolorwindow.ui',
        start: 35941260,
        end: 35943022,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/dockingfontwork.ui',
        start: 35943022,
        end: 35982953,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/docrecoverybrokendialog.ui',
        start: 35982953,
        end: 35993563,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/docrecoveryprogressdialog.ui',
        start: 35993563,
        end: 35996817,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/docrecoveryrecoverdialog.ui',
        start: 35996817,
        end: 36007098,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/docrecoverysavedialog.ui',
        start: 36007098,
        end: 36016176,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/extrustiondepthdialog.ui',
        start: 36016176,
        end: 36023646,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/fileexporteddialog.ui',
        start: 36023646,
        end: 36027626,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/fillctrlbox.ui',
        start: 36027626,
        end: 36031923,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/filtermenu.ui',
        start: 36031923,
        end: 36033589,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/filternavigator.ui',
        start: 36033589,
        end: 36036654,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/findbox.ui',
        start: 36036654,
        end: 36037736,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/findreplacedialog-mobile.ui',
        start: 36037736,
        end: 36103159,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/findreplacedialog.ui',
        start: 36103159,
        end: 36182243,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/floatingareastyle.ui',
        start: 36182243,
        end: 36199119,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/floatingcontour.ui',
        start: 36199119,
        end: 36230055,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/floatingframeborder.ui',
        start: 36230055,
        end: 36232247,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/floatinglineend.ui',
        start: 36232247,
        end: 36234371,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/floatinglineproperty.ui',
        start: 36234371,
        end: 36238553,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/floatinglinestyle.ui',
        start: 36238553,
        end: 36240743,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/floatingundoredo.ui',
        start: 36240743,
        end: 36243589,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/fontnamebox.ui',
        start: 36243589,
        end: 36244747,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/fontsizebox.ui',
        start: 36244747,
        end: 36245845,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/fontworkalignmentcontrol.ui',
        start: 36245845,
        end: 36250916,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/fontworkcharacterspacingcontrol.ui',
        start: 36250916,
        end: 36256916,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/fontworkgallerydialog.ui',
        start: 36256916,
        end: 36263947,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/fontworkspacingdialog.ui',
        start: 36263947,
        end: 36269339,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/formdatamenu.ui',
        start: 36269339,
        end: 36271576,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/formfielddialog.ui',
        start: 36271576,
        end: 36275764,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/formlinkwarndialog.ui',
        start: 36275764,
        end: 36279011,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/formnavigator.ui',
        start: 36279011,
        end: 36282078,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/formnavimenu.ui',
        start: 36282078,
        end: 36286647,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/formpropertydialog.ui',
        start: 36286647,
        end: 36289143,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/functionmenu.ui',
        start: 36289143,
        end: 36292197,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/gallerymenu1.ui',
        start: 36292197,
        end: 36294828,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/gallerymenu2.ui',
        start: 36294828,
        end: 36298573,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/genericcheckdialog.ui',
        start: 36298573,
        end: 36304438,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/genericcheckentry.ui',
        start: 36304438,
        end: 36306626,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/gotopagedialog.ui',
        start: 36306626,
        end: 36312695,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/grafctrlbox.ui',
        start: 36312695,
        end: 36314343,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/grafmodebox.ui',
        start: 36314343,
        end: 36315151,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/headfootformatpage.ui',
        start: 36315151,
        end: 36336476,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/imapdialog.ui',
        start: 36336476,
        end: 36372430,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/imapmenu.ui',
        start: 36372430,
        end: 36377031,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/inspectortextpanel.ui',
        start: 36377031,
        end: 36381484,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/labelbox.ui',
        start: 36381484,
        end: 36383264,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/lightingwindow.ui',
        start: 36383264,
        end: 36388705,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/linkwarndialog.ui',
        start: 36388705,
        end: 36393024,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/measurewidthbar.ui',
        start: 36393024,
        end: 36397124,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/medialine.ui',
        start: 36397124,
        end: 36410014,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/mediaplayback.ui',
        start: 36410014,
        end: 36421819,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/mediawindow.ui',
        start: 36421819,
        end: 36434446,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/metricfieldbox.ui',
        start: 36434446,
        end: 36435624,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/namespacedialog.ui',
        start: 36435624,
        end: 36448996,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/navigationbar.ui',
        start: 36448996,
        end: 36457824,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/numberingwindow.ui',
        start: 36457824,
        end: 36464050,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/optgridpage.ui',
        start: 36464050,
        end: 36515762,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/paralinespacingcontrol.ui',
        start: 36515762,
        end: 36528116,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/paralrspacing.ui',
        start: 36528116,
        end: 36535600,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/paraulspacing.ui',
        start: 36535600,
        end: 36541035,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/passwd.ui',
        start: 36541035,
        end: 36555634,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/presetmenu.ui',
        start: 36555634,
        end: 36556610,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/querydeletecontourdialog.ui',
        start: 36556610,
        end: 36558393,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/querydeleteobjectdialog.ui',
        start: 36558393,
        end: 36560038,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/querydeletethemedialog.ui',
        start: 36560038,
        end: 36561676,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/querymodifyimagemapchangesdialog.ui',
        start: 36561676,
        end: 36564382,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/querynewcontourdialog.ui',
        start: 36564382,
        end: 36565966,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/querysavecontchangesdialog.ui',
        start: 36565966,
        end: 36568562,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/querysaveimagemapchangesdialog.ui',
        start: 36568562,
        end: 36571254,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/queryunlinkgraphicsdialog.ui',
        start: 36571254,
        end: 36573051,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/redlinecontrol.ui',
        start: 36573051,
        end: 36574961,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/redlinefilterpage.ui',
        start: 36574961,
        end: 36597998,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/redlineviewpage.ui',
        start: 36597998,
        end: 36615018,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/rowsmenu.ui',
        start: 36615018,
        end: 36616340,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/rulermenu.ui',
        start: 36616340,
        end: 36620941,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/safemodedialog.ui',
        start: 36620941,
        end: 36645659,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/savemodifieddialog.ui',
        start: 36645659,
        end: 36649547,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/selectionmenu.ui',
        start: 36649547,
        end: 36651507,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/sidebararea.ui',
        start: 36651507,
        end: 36669691,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/sidebareffect.ui',
        start: 36669691,
        end: 36677398,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/sidebarempty.ui',
        start: 36677398,
        end: 36679513,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/sidebarfontwork.ui',
        start: 36679513,
        end: 36683055,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/sidebargallery.ui',
        start: 36683055,
        end: 36705614,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/sidebargraphic.ui',
        start: 36705614,
        end: 36714918,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/sidebarline.ui',
        start: 36714918,
        end: 36725729,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/sidebarlists.ui',
        start: 36725729,
        end: 36731151,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/sidebarparagraph.ui',
        start: 36731151,
        end: 36765261,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/sidebarpossize.ui',
        start: 36765261,
        end: 36797307,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/sidebarshadow.ui',
        start: 36797307,
        end: 36806082,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/sidebarstylespanel.ui',
        start: 36806082,
        end: 36810755,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/sidebartextcolumnspanel.ui',
        start: 36810755,
        end: 36815656,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/sidebartextpanel.ui',
        start: 36815656,
        end: 36833230,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/stylemenu.ui',
        start: 36833230,
        end: 36834226,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/stylespreview.ui',
        start: 36834226,
        end: 36836698,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/surfacewindow.ui',
        start: 36836698,
        end: 36842864,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/tablewindow.ui',
        start: 36842864,
        end: 36845565,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/textcharacterspacingcontrol.ui',
        start: 36845565,
        end: 36855100,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/textcontrolchardialog.ui',
        start: 36855100,
        end: 36865029,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/textcontrolparadialog.ui',
        start: 36865029,
        end: 36876743,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/textunderlinecontrol.ui',
        start: 36876743,
        end: 36889078,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/svx/ui/themecoloreditdialog.ui',
        start: 36889078,
        end: 36919213,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/themedialog.ui',
        start: 36919213,
        end: 36927118,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/toolbarpopover.ui',
        start: 36927118,
        end: 36927776,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/xformspage.ui',
        start: 36927776,
        end: 36934897,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/xmlsecstatmenu.ui',
        start: 36934897,
        end: 36935560,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/svx/ui/zoommenu.ui',
        start: 36935560,
        end: 36939896,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/uui/ui/authfallback.ui',
        start: 36939896,
        end: 36949099,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/uui/ui/filterselect.ui',
        start: 36949099,
        end: 36956681,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/uui/ui/logindialog.ui',
        start: 36956681,
        end: 36970694,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/uui/ui/macrowarnmedium.ui',
        start: 36970694,
        end: 36980753,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/uui/ui/masterpassworddlg.ui',
        start: 36980753,
        end: 36987502,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/uui/ui/password.ui',
        start: 36987502,
        end: 36995225,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/uui/ui/setmasterpassworddlg.ui',
        start: 36995225,
        end: 37007654,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/uui/ui/simplenameclash.ui',
        start: 37007654,
        end: 37013796,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/uui/ui/sslwarndialog.ui',
        start: 37013796,
        end: 37017536,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/uui/ui/unknownauthdialog.ui',
        start: 37017536,
        end: 37024154,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/vcl/ui/aboutbox.ui',
        start: 37024154,
        end: 37029746,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/vcl/ui/combobox.ui',
        start: 37029746,
        end: 37034785,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/vcl/ui/cupspassworddialog.ui',
        start: 37034785,
        end: 37043332,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/vcl/ui/dockingwindow.ui',
        start: 37043332,
        end: 37044120,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/vcl/ui/editmenu.ui',
        start: 37044120,
        end: 37047087,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/vcl/ui/errornocontentdialog.ui',
        start: 37047087,
        end: 37048825,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/vcl/ui/errornoprinterdialog.ui',
        start: 37048825,
        end: 37050580,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/vcl/ui/interimdockparent.ui',
        start: 37050580,
        end: 37051577,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/vcl/ui/interimtearableparent.ui',
        start: 37051577,
        end: 37052493,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/vcl/ui/menutogglebutton3.ui',
        start: 37052493,
        end: 37053916,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/vcl/ui/menutogglebutton4.ui',
        start: 37053916,
        end: 37055234,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/vcl/ui/openlockedquerybox.ui',
        start: 37055234,
        end: 37068925,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/vcl/ui/printdialog.ui',
        start: 37068925,
        end: 37175313,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/vcl/ui/printerdevicepage.ui',
        start: 37175313,
        end: 37184992,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/vcl/ui/printerpaperpage.ui',
        start: 37184992,
        end: 37190183,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/vcl/ui/printerpropertiesdialog.ui',
        start: 37190183,
        end: 37197043,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/vcl/ui/printprogressdialog.ui',
        start: 37197043,
        end: 37200908,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/vcl/ui/querydialog.ui',
        start: 37200908,
        end: 37205823,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/vcl/ui/screenshotparent.ui',
        start: 37205823,
        end: 37207911,
      },
      {
        filename: '/instdir/share/config/soffice.cfg/vcl/ui/wizard.ui',
        start: 37207911,
        end: 37208499,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/writerperfect/ui/exportepub.ui',
        start: 37208499,
        end: 37236248,
      },
      {
        filename:
          '/instdir/share/config/soffice.cfg/writerperfect/ui/wpftencodingdialog.ui',
        start: 37236248,
        end: 37240295,
      },
      {
        filename: '/instdir/share/config/wizard/form/styles/beige.css',
        start: 37240295,
        end: 37242666,
      },
      {
        filename: '/instdir/share/config/wizard/form/styles/bgr.css',
        start: 37242666,
        end: 37244998,
      },
      {
        filename: '/instdir/share/config/wizard/form/styles/dark.css',
        start: 37244998,
        end: 37247369,
      },
      {
        filename: '/instdir/share/config/wizard/form/styles/grey.css',
        start: 37247369,
        end: 37249701,
      },
      {
        filename: '/instdir/share/config/wizard/form/styles/ibg.css',
        start: 37249701,
        end: 37252072,
      },
      {
        filename: '/instdir/share/config/wizard/form/styles/ice.css',
        start: 37252072,
        end: 37254443,
      },
      {
        filename: '/instdir/share/config/wizard/form/styles/orange.css',
        start: 37254443,
        end: 37256814,
      },
      {
        filename: '/instdir/share/config/wizard/form/styles/red.css',
        start: 37256814,
        end: 37259146,
      },
      {
        filename: '/instdir/share/config/wizard/form/styles/violet.css',
        start: 37259146,
        end: 37261478,
      },
      {
        filename: '/instdir/share/config/wizard/form/styles/water.css',
        start: 37261478,
        end: 37263813,
      },
      {
        filename: '/instdir/share/filter/oox-drawingml-adj-names',
        start: 37263813,
        end: 37270101,
      },
      {
        filename: '/instdir/share/filter/oox-drawingml-cs-presets',
        start: 37270101,
        end: 38791262,
      },
      {
        filename: '/instdir/share/filter/vml-shape-types',
        start: 38791262,
        end: 38917584,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/05-reset-dirs-sample.conf',
        start: 38917584,
        end: 38917797,
      },
      {
        filename:
          '/instdir/share/fontconfig/conf.d/09-autohint-if-no-hinting.conf',
        start: 38917797,
        end: 38918514,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/10-autohint.conf',
        start: 38918514,
        end: 38919144,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/10-hinting-full.conf',
        start: 38919144,
        end: 38919760,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/10-hinting-medium.conf',
        start: 38919760,
        end: 38920380,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/10-hinting-none.conf',
        start: 38920380,
        end: 38920996,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/10-hinting-slight.conf',
        start: 38920996,
        end: 38921616,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/10-no-antialias.conf',
        start: 38921616,
        end: 38921876,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/10-scale-bitmap-fonts.conf',
        start: 38921876,
        end: 38923944,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/10-sub-pixel-bgr.conf',
        start: 38923944,
        end: 38924616,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/10-sub-pixel-none.conf',
        start: 38924616,
        end: 38925263,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/10-sub-pixel-rgb.conf',
        start: 38925263,
        end: 38925935,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/10-sub-pixel-vbgr.conf',
        start: 38925935,
        end: 38926617,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/10-sub-pixel-vrgb.conf',
        start: 38926617,
        end: 38927299,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/10-unhinted.conf',
        start: 38927299,
        end: 38927924,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/10-yes-antialias.conf',
        start: 38927924,
        end: 38928182,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/11-lcdfilter-default.conf',
        start: 38928182,
        end: 38928877,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/11-lcdfilter-legacy.conf',
        start: 38928877,
        end: 38929569,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/11-lcdfilter-light.conf',
        start: 38929569,
        end: 38930258,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/11-lcdfilter-none.conf',
        start: 38930258,
        end: 38930944,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/20-unhint-small-vera.conf',
        start: 38930944,
        end: 38932321,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/25-unhint-nonlatin.conf',
        start: 38932321,
        end: 38935650,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/30-metric-aliases.conf',
        start: 38935650,
        end: 38949260,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/35-lang-normalize.conf',
        start: 38949260,
        end: 38997633,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/40-nonlatin.conf',
        start: 38997633,
        end: 39005408,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/45-generic.conf',
        start: 39005408,
        end: 39008898,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/45-latin.conf',
        start: 39008898,
        end: 39016057,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/48-spacing.conf',
        start: 39016057,
        end: 39016498,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/49-sansserif.conf',
        start: 39016498,
        end: 39017137,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/50-user.conf',
        start: 39017137,
        end: 39017888,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/51-local.conf',
        start: 39017888,
        end: 39018151,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/60-generic.conf',
        start: 39018151,
        end: 39020062,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/60-latin.conf',
        start: 39020062,
        end: 39022198,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/65-fonts-persian.conf',
        start: 39022198,
        end: 39032330,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/65-khmer.conf',
        start: 39032330,
        end: 39032634,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/65-nonlatin.conf',
        start: 39032634,
        end: 39042674,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/69-unifont.conf',
        start: 39042674,
        end: 39043361,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/70-no-bitmaps.conf',
        start: 39043361,
        end: 39043687,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/70-yes-bitmaps.conf',
        start: 39043687,
        end: 39044013,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/80-delicious.conf',
        start: 39044013,
        end: 39044450,
      },
      {
        filename: '/instdir/share/fontconfig/conf.d/90-synthetic.conf',
        start: 39044450,
        end: 39046207,
      },
      {
        filename: '/instdir/share/fontconfig/fonts.conf',
        start: 39046207,
        end: 39048912,
      },
      {
        filename: '/instdir/share/fonts/truetype/Alef-Bold.ttf',
        start: 39048912,
        end: 39141572,
      },
      {
        filename: '/instdir/share/fonts/truetype/Alef-Regular.ttf',
        start: 39141572,
        end: 39232932,
      },
      {
        filename: '/instdir/share/fonts/truetype/Amiri-Bold.ttf',
        start: 39232932,
        end: 39646432,
      },
      {
        filename: '/instdir/share/fonts/truetype/Amiri-BoldItalic.ttf',
        start: 39646432,
        end: 40056116,
      },
      {
        filename: '/instdir/share/fonts/truetype/Amiri-Italic.ttf',
        start: 40056116,
        end: 40484636,
      },
      {
        filename: '/instdir/share/fonts/truetype/Amiri-Regular.ttf',
        start: 40484636,
        end: 40915764,
      },
      {
        filename: '/instdir/share/fonts/truetype/AmiriQuran.ttf',
        start: 40915764,
        end: 41049140,
      },
      {
        filename: '/instdir/share/fonts/truetype/Caladea-Bold.ttf',
        start: 41049140,
        end: 41108032,
      },
      {
        filename: '/instdir/share/fonts/truetype/Caladea-BoldItalic.ttf',
        start: 41108032,
        end: 41169860,
      },
      {
        filename: '/instdir/share/fonts/truetype/Caladea-Italic.ttf',
        start: 41169860,
        end: 41231720,
      },
      {
        filename: '/instdir/share/fonts/truetype/Caladea-Regular.ttf',
        start: 41231720,
        end: 41290684,
      },
      {
        filename: '/instdir/share/fonts/truetype/Carlito-Bold.ttf',
        start: 41290684,
        end: 41981200,
      },
      {
        filename: '/instdir/share/fonts/truetype/Carlito-BoldItalic.ttf',
        start: 41981200,
        end: 42797916,
      },
      {
        filename: '/instdir/share/fonts/truetype/Carlito-Italic.ttf',
        start: 42797916,
        end: 43421332,
      },
      {
        filename: '/instdir/share/fonts/truetype/Carlito-Regular.ttf',
        start: 43421332,
        end: 44057328,
      },
      {
        filename: '/instdir/share/fonts/truetype/DavidCLM-Bold.otf',
        start: 44057328,
        end: 44115552,
      },
      {
        filename: '/instdir/share/fonts/truetype/DavidCLM-BoldItalic.otf',
        start: 44115552,
        end: 44180972,
      },
      {
        filename: '/instdir/share/fonts/truetype/DavidCLM-Medium.otf',
        start: 44180972,
        end: 44236588,
      },
      {
        filename: '/instdir/share/fonts/truetype/DavidCLM-MediumItalic.otf',
        start: 44236588,
        end: 44312004,
      },
      {
        filename: '/instdir/share/fonts/truetype/DavidLibre-Bold.ttf',
        start: 44312004,
        end: 44433852,
      },
      {
        filename: '/instdir/share/fonts/truetype/DavidLibre-Regular.ttf',
        start: 44433852,
        end: 44550528,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuMathTeXGyre.ttf',
        start: 44550528,
        end: 45128236,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSans-Bold.ttf',
        start: 45128236,
        end: 45833920,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSans-BoldOblique.ttf',
        start: 45833920,
        end: 46477212,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSans-ExtraLight.ttf',
        start: 46477212,
        end: 46832592,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSans-Oblique.ttf',
        start: 46832592,
        end: 47468008,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSans.ttf',
        start: 47468008,
        end: 48225084,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSansCondensed-Bold.ttf',
        start: 48225084,
        end: 48890112,
      },
      {
        filename:
          '/instdir/share/fonts/truetype/DejaVuSansCondensed-BoldOblique.ttf',
        start: 48890112,
        end: 49501948,
      },
      {
        filename:
          '/instdir/share/fonts/truetype/DejaVuSansCondensed-Oblique.ttf',
        start: 49501948,
        end: 50101240,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSansCondensed.ttf',
        start: 50101240,
        end: 50781504,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSansMono-Bold.ttf',
        start: 50781504,
        end: 51113496,
      },
      {
        filename:
          '/instdir/share/fonts/truetype/DejaVuSansMono-BoldOblique.ttf',
        start: 51113496,
        end: 51367076,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSansMono-Oblique.ttf',
        start: 51367076,
        end: 51619008,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSansMono.ttf',
        start: 51619008,
        end: 51959720,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSerif-Bold.ttf',
        start: 51959720,
        end: 52315808,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSerif-BoldItalic.ttf',
        start: 52315808,
        end: 52663268,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSerif-Italic.ttf',
        start: 52663268,
        end: 53009264,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSerif.ttf',
        start: 53009264,
        end: 53389396,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSerifCondensed-Bold.ttf',
        start: 53389396,
        end: 53720640,
      },
      {
        filename:
          '/instdir/share/fonts/truetype/DejaVuSerifCondensed-BoldItalic.ttf',
        start: 53720640,
        end: 54067148,
      },
      {
        filename:
          '/instdir/share/fonts/truetype/DejaVuSerifCondensed-Italic.ttf',
        start: 54067148,
        end: 54412472,
      },
      {
        filename: '/instdir/share/fonts/truetype/DejaVuSerifCondensed.ttf',
        start: 54412472,
        end: 54759136,
      },
      {
        filename: '/instdir/share/fonts/truetype/FrankRuehlCLM-Bold.ttf',
        start: 54759136,
        end: 54804192,
      },
      {
        filename: '/instdir/share/fonts/truetype/FrankRuehlCLM-BoldOblique.ttf',
        start: 54804192,
        end: 54853012,
      },
      {
        filename: '/instdir/share/fonts/truetype/FrankRuehlCLM-Medium.ttf',
        start: 54853012,
        end: 54896916,
      },
      {
        filename:
          '/instdir/share/fonts/truetype/FrankRuehlCLM-MediumOblique.ttf',
        start: 54896916,
        end: 54943656,
      },
      {
        filename: '/instdir/share/fonts/truetype/FrankRuhlHofshi-Bold.otf',
        start: 54943656,
        end: 55005608,
      },
      {
        filename: '/instdir/share/fonts/truetype/FrankRuhlHofshi-Regular.otf',
        start: 55005608,
        end: 55067288,
      },
      {
        filename: '/instdir/share/fonts/truetype/GenBasB.ttf',
        start: 55067288,
        end: 55334128,
      },
      {
        filename: '/instdir/share/fonts/truetype/GenBasBI.ttf',
        start: 55334128,
        end: 55579980,
      },
      {
        filename: '/instdir/share/fonts/truetype/GenBasI.ttf',
        start: 55579980,
        end: 55838660,
      },
      {
        filename: '/instdir/share/fonts/truetype/GenBasR.ttf',
        start: 55838660,
        end: 56102876,
      },
      {
        filename: '/instdir/share/fonts/truetype/GenBkBasB.ttf',
        start: 56102876,
        end: 56369900,
      },
      {
        filename: '/instdir/share/fonts/truetype/GenBkBasBI.ttf',
        start: 56369900,
        end: 56614996,
      },
      {
        filename: '/instdir/share/fonts/truetype/GenBkBasI.ttf',
        start: 56614996,
        end: 56876324,
      },
      {
        filename: '/instdir/share/fonts/truetype/GenBkBasR.ttf',
        start: 56876324,
        end: 57143928,
      },
      {
        filename: '/instdir/share/fonts/truetype/LiberationMono-Bold.ttf',
        start: 57143928,
        end: 57451924,
      },
      {
        filename: '/instdir/share/fonts/truetype/LiberationMono-BoldItalic.ttf',
        start: 57451924,
        end: 57735992,
      },
      {
        filename: '/instdir/share/fonts/truetype/LiberationMono-Italic.ttf',
        start: 57735992,
        end: 58017528,
      },
      {
        filename: '/instdir/share/fonts/truetype/LiberationMono-Regular.ttf',
        start: 58017528,
        end: 58337036,
      },
      {
        filename: '/instdir/share/fonts/truetype/LiberationSans-Bold.ttf',
        start: 58337036,
        end: 58751492,
      },
      {
        filename: '/instdir/share/fonts/truetype/LiberationSans-BoldItalic.ttf',
        start: 58751492,
        end: 59160488,
      },
      {
        filename: '/instdir/share/fonts/truetype/LiberationSans-Italic.ttf',
        start: 59160488,
        end: 59576304,
      },
      {
        filename: '/instdir/share/fonts/truetype/LiberationSans-Regular.ttf',
        start: 59576304,
        end: 59987016,
      },
      {
        filename: '/instdir/share/fonts/truetype/LiberationSansNarrow-Bold.ttf',
        start: 59987016,
        end: 60097276,
      },
      {
        filename:
          '/instdir/share/fonts/truetype/LiberationSansNarrow-BoldItalic.ttf',
        start: 60097276,
        end: 60225752,
      },
      {
        filename:
          '/instdir/share/fonts/truetype/LiberationSansNarrow-Italic.ttf',
        start: 60225752,
        end: 60358212,
      },
      {
        filename:
          '/instdir/share/fonts/truetype/LiberationSansNarrow-Regular.ttf',
        start: 60358212,
        end: 60471248,
      },
      {
        filename: '/instdir/share/fonts/truetype/LiberationSerif-Bold.ttf',
        start: 60471248,
        end: 60841344,
      },
      {
        filename:
          '/instdir/share/fonts/truetype/LiberationSerif-BoldItalic.ttf',
        start: 60841344,
        end: 61218116,
      },
      {
        filename: '/instdir/share/fonts/truetype/LiberationSerif-Italic.ttf',
        start: 61218116,
        end: 61593748,
      },
      {
        filename: '/instdir/share/fonts/truetype/LiberationSerif-Regular.ttf',
        start: 61593748,
        end: 61987324,
      },
      {
        filename: '/instdir/share/fonts/truetype/LinBiolinum_RB_G.ttf',
        start: 61987324,
        end: 63975416,
      },
      {
        filename: '/instdir/share/fonts/truetype/LinBiolinum_RI_G.ttf',
        start: 63975416,
        end: 65976632,
      },
      {
        filename: '/instdir/share/fonts/truetype/LinBiolinum_R_G.ttf',
        start: 65976632,
        end: 67914276,
      },
      {
        filename: '/instdir/share/fonts/truetype/LinLibertine_DR_G.ttf',
        start: 67914276,
        end: 69921640,
      },
      {
        filename: '/instdir/share/fonts/truetype/LinLibertine_RBI_G.ttf',
        start: 69921640,
        end: 71499936,
      },
      {
        filename: '/instdir/share/fonts/truetype/LinLibertine_RB_G.ttf',
        start: 71499936,
        end: 73605884,
      },
      {
        filename: '/instdir/share/fonts/truetype/LinLibertine_RI_G.ttf',
        start: 73605884,
        end: 75655924,
      },
      {
        filename: '/instdir/share/fonts/truetype/LinLibertine_RZI_G.ttf',
        start: 75655924,
        end: 77611388,
      },
      {
        filename: '/instdir/share/fonts/truetype/LinLibertine_RZ_G.ttf',
        start: 77611388,
        end: 79584144,
      },
      {
        filename: '/instdir/share/fonts/truetype/LinLibertine_R_G.ttf',
        start: 79584144,
        end: 82151636,
      },
      {
        filename: '/instdir/share/fonts/truetype/MiriamCLM-Bold.ttf',
        start: 82151636,
        end: 82172480,
      },
      {
        filename: '/instdir/share/fonts/truetype/MiriamCLM-Book.ttf',
        start: 82172480,
        end: 82193348,
      },
      {
        filename: '/instdir/share/fonts/truetype/MiriamLibre-Bold.otf',
        start: 82193348,
        end: 82259268,
      },
      {
        filename: '/instdir/share/fonts/truetype/MiriamLibre-Regular.otf',
        start: 82259268,
        end: 82323520,
      },
      {
        filename: '/instdir/share/fonts/truetype/MiriamMonoCLM-Bold.ttf',
        start: 82323520,
        end: 82357520,
      },
      {
        filename: '/instdir/share/fonts/truetype/MiriamMonoCLM-BoldOblique.ttf',
        start: 82357520,
        end: 82394252,
      },
      {
        filename: '/instdir/share/fonts/truetype/MiriamMonoCLM-Book.ttf',
        start: 82394252,
        end: 82425424,
      },
      {
        filename: '/instdir/share/fonts/truetype/MiriamMonoCLM-BookOblique.ttf',
        start: 82425424,
        end: 82459476,
      },
      {
        filename: '/instdir/share/fonts/truetype/NachlieliCLM-Bold.otf',
        start: 82459476,
        end: 82498148,
      },
      {
        filename: '/instdir/share/fonts/truetype/NachlieliCLM-BoldOblique.otf',
        start: 82498148,
        end: 82552252,
      },
      {
        filename: '/instdir/share/fonts/truetype/NachlieliCLM-Light.otf',
        start: 82552252,
        end: 82580728,
      },
      {
        filename: '/instdir/share/fonts/truetype/NachlieliCLM-LightOblique.otf',
        start: 82580728,
        end: 82629804,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoKufiArabic-Bold.ttf',
        start: 82629804,
        end: 82925752,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoKufiArabic-Regular.ttf',
        start: 82925752,
        end: 83199056,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoNaskhArabic-Bold.ttf',
        start: 83199056,
        end: 83525100,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoNaskhArabic-Regular.ttf',
        start: 83525100,
        end: 83818276,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSans-Bold.ttf',
        start: 83818276,
        end: 84656348,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSans-BoldItalic.ttf',
        start: 84656348,
        end: 85509692,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSans-Italic.ttf',
        start: 85509692,
        end: 86355004,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSans-Regular.ttf',
        start: 86355004,
        end: 87180632,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSansArabic-Bold.ttf',
        start: 87180632,
        end: 87441536,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSansArabic-Regular.ttf',
        start: 87441536,
        end: 87692416,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSansArmenian-Bold.ttf',
        start: 87692416,
        end: 87761388,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSansArmenian-Regular.ttf',
        start: 87761388,
        end: 87830560,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSansGeorgian-Bold.ttf',
        start: 87830560,
        end: 87921020,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSansGeorgian-Regular.ttf',
        start: 87921020,
        end: 88009680,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSansHebrew-Bold.ttf',
        start: 88009680,
        end: 88076288,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSansHebrew-Regular.ttf',
        start: 88076288,
        end: 88142444,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSansLao-Bold.ttf',
        start: 88142444,
        end: 88218540,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSansLao-Regular.ttf',
        start: 88218540,
        end: 88294020,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSansLisu-Bold.ttf',
        start: 88294020,
        end: 88348300,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSansLisu-Regular.ttf',
        start: 88348300,
        end: 88402808,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSerif-Bold.ttf',
        start: 88402808,
        end: 89149952,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSerif-BoldItalic.ttf',
        start: 89149952,
        end: 89929188,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSerif-Italic.ttf',
        start: 89929188,
        end: 90685984,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSerif-Regular.ttf',
        start: 90685984,
        end: 91398428,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSerifArmenian-Bold.ttf',
        start: 91398428,
        end: 91475776,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSerifArmenian-Regular.ttf',
        start: 91475776,
        end: 91552584,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSerifGeorgian-Bold.ttf',
        start: 91552584,
        end: 91661220,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSerifGeorgian-Regular.ttf',
        start: 91661220,
        end: 91765880,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSerifHebrew-Bold.ttf',
        start: 91765880,
        end: 91845184,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSerifHebrew-Regular.ttf',
        start: 91845184,
        end: 91922720,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSerifLao-Bold.ttf',
        start: 91922720,
        end: 92016076,
      },
      {
        filename: '/instdir/share/fonts/truetype/NotoSerifLao-Regular.ttf',
        start: 92016076,
        end: 92105884,
      },
      {
        filename: '/instdir/share/fonts/truetype/ReemKufi-Bold.ttf',
        start: 92105884,
        end: 92190932,
      },
      {
        filename: '/instdir/share/fonts/truetype/ReemKufi-Regular.ttf',
        start: 92190932,
        end: 92276656,
      },
      {
        filename: '/instdir/share/fonts/truetype/Rubik-Bold.ttf',
        start: 92276656,
        end: 92417052,
      },
      {
        filename: '/instdir/share/fonts/truetype/Rubik-BoldItalic.ttf',
        start: 92417052,
        end: 92563180,
      },
      {
        filename: '/instdir/share/fonts/truetype/Rubik-Italic.ttf',
        start: 92563180,
        end: 92706572,
      },
      {
        filename: '/instdir/share/fonts/truetype/Rubik-Regular.ttf',
        start: 92706572,
        end: 92843196,
      },
      {
        filename: '/instdir/share/fonts/truetype/Scheherazade-Bold.ttf',
        start: 92843196,
        end: 93390968,
      },
      {
        filename: '/instdir/share/fonts/truetype/Scheherazade-Regular.ttf',
        start: 93390968,
        end: 93891364,
      },
      {
        filename: '/instdir/share/fonts/truetype/fc_local.conf',
        start: 93891364,
        end: 93892232,
      },
      {
        filename: '/instdir/share/fonts/truetype/opens___.ttf',
        start: 93892232,
        end: 94100224,
      },
      {
        filename: '/instdir/share/gallery/fontwork.sdg',
        start: 94100224,
        end: 94527216,
      },
      {
        filename: '/instdir/share/gallery/fontwork.sdv',
        start: 94527216,
        end: 95078640,
      },
      {
        filename: '/instdir/share/gallery/fontwork.thm',
        start: 95078640,
        end: 95079743,
      },
      {
        filename: '/instdir/share/liblangtag/common/bcp47/calendar.xml',
        start: 95079743,
        end: 95083034,
      },
      {
        filename: '/instdir/share/liblangtag/common/bcp47/collation.xml',
        start: 95083034,
        end: 95090493,
      },
      {
        filename: '/instdir/share/liblangtag/common/bcp47/currency.xml',
        start: 95090493,
        end: 95112597,
      },
      {
        filename: '/instdir/share/liblangtag/common/bcp47/number.xml',
        start: 95112597,
        end: 95120125,
      },
      {
        filename: '/instdir/share/liblangtag/common/bcp47/timezone.xml',
        start: 95120125,
        end: 95165530,
      },
      {
        filename: '/instdir/share/liblangtag/common/bcp47/transform.xml',
        start: 95165530,
        end: 95169407,
      },
      {
        filename: '/instdir/share/liblangtag/common/bcp47/transform_ime.xml',
        start: 95169407,
        end: 95170844,
      },
      {
        filename:
          '/instdir/share/liblangtag/common/bcp47/transform_keyboard.xml',
        start: 95170844,
        end: 95175538,
      },
      {
        filename: '/instdir/share/liblangtag/common/bcp47/transform_mt.xml',
        start: 95175538,
        end: 95176481,
      },
      {
        filename:
          '/instdir/share/liblangtag/common/bcp47/transform_private_use.xml',
        start: 95176481,
        end: 95177241,
      },
      {
        filename: '/instdir/share/liblangtag/common/bcp47/variant.xml',
        start: 95177241,
        end: 95178750,
      },
      {
        filename:
          '/instdir/share/liblangtag/common/supplemental/likelySubtags.xml',
        start: 95178750,
        end: 95388229,
      },
      {
        filename:
          '/instdir/share/liblangtag/common/supplemental/supplementalMetadata.xml',
        start: 95388229,
        end: 95559258,
      },
      {
        filename: '/instdir/share/liblangtag/language-subtag-registry.xml',
        start: 95559258,
        end: 96900332,
      },
      {
        filename: '/instdir/share/registry/Langpack-en-US.xcd',
        start: 96900332,
        end: 96900813,
      },
      {
        filename: '/instdir/share/registry/base.xcd',
        start: 96900813,
        end: 96909496,
      },
      {
        filename: '/instdir/share/registry/calc.xcd',
        start: 96909496,
        end: 97074905,
      },
      {
        filename: '/instdir/share/registry/cjk.xcd',
        start: 97074905,
        end: 97076041,
      },
      {
        filename: '/instdir/share/registry/ctl.xcd',
        start: 97076041,
        end: 97076515,
      },
      {
        filename: '/instdir/share/registry/ctlseqcheck.xcd',
        start: 97076515,
        end: 97076695,
      },
      {
        filename: '/instdir/share/registry/draw.xcd',
        start: 97076695,
        end: 97126661,
      },
      {
        filename: '/instdir/share/registry/graphicfilter.xcd',
        start: 97126661,
        end: 97201038,
      },
      {
        filename: '/instdir/share/registry/impress.xcd',
        start: 97201038,
        end: 97417786,
      },
      {
        filename: '/instdir/share/registry/lingucomponent.xcd',
        start: 97417786,
        end: 97419898,
      },
      {
        filename: '/instdir/share/registry/main.xcd',
        start: 97419898,
        end: 99317869,
      },
      {
        filename: '/instdir/share/registry/math.xcd',
        start: 99317869,
        end: 99336998,
      },
      {
        filename: '/instdir/share/registry/pdfimport.xcd',
        start: 99336998,
        end: 99344343,
      },
      {
        filename: '/instdir/share/registry/res/fcfg_langpack_en-US.xcd',
        start: 99344343,
        end: 99375190,
      },
      {
        filename: '/instdir/share/registry/res/registry_en-US.xcd',
        start: 99375190,
        end: 99381480,
      },
      {
        filename: '/instdir/share/registry/writer.xcd',
        start: 99381480,
        end: 99721769,
      },
      {
        filename: '/instdir/share/registry/xsltfilter.xcd',
        start: 99721769,
        end: 99735918,
      },
    ],
    remote_package_size: 99735918,
  });
})();
var moduleOverrides = Object.assign({}, Module);
var arguments_ = [];
var thisProgram = './this.program';
var quit_ = (status, toThrow) => {
  throw toThrow;
};
var _scriptName =
  typeof document != 'undefined' ? document.currentScript?.src : undefined;
if (ENVIRONMENT_IS_NODE) {
  _scriptName = __filename;
} else if (ENVIRONMENT_IS_WORKER) {
  _scriptName = self.location.href;
}
var scriptDirectory = '';
function locateFile(path) {
  if (Module['locateFile']) {
    return Module['locateFile'](path, scriptDirectory);
  }
  return scriptDirectory + path;
}
var readAsync, readBinary;
if (ENVIRONMENT_IS_NODE) {
  if (
    typeof process == 'undefined' ||
    !process.release ||
    process.release.name !== 'node'
  )
    throw new Error(
      'not compiled for this environment (did you build to HTML and try to run it not on the web, or set ENVIRONMENT to something - like node - and run it someplace else - like on the web?)'
    );
  var nodeVersion = process.versions.node;
  var numericVersion = nodeVersion.split('.').slice(0, 3);
  numericVersion =
    numericVersion[0] * 1e4 +
    numericVersion[1] * 100 +
    numericVersion[2].split('-')[0] * 1;
  if (numericVersion < 16e4) {
    throw new Error(
      'This emscripten-generated code requires node v16.0.0 (detected v' +
        nodeVersion +
        ')'
    );
  }
  var fs = require('fs');
  var nodePath = require('path');
  scriptDirectory = __dirname + '/';
  readBinary = (filename) => {
    filename = isFileURI(filename) ? new URL(filename) : filename;
    var ret = fs.readFileSync(filename);
    assert(Buffer.isBuffer(ret));
    return ret;
  };
  readAsync = async (filename, binary = true) => {
    filename = isFileURI(filename) ? new URL(filename) : filename;
    var ret = fs.readFileSync(filename, binary ? undefined : 'utf8');
    assert(binary ? Buffer.isBuffer(ret) : typeof ret == 'string');
    return ret;
  };
  if (!Module['thisProgram'] && process.argv.length > 1) {
    thisProgram = process.argv[1].replace(/\\/g, '/');
  }
  arguments_ = process.argv.slice(2);
  if (typeof module != 'undefined') {
    module['exports'] = Module;
  }
  quit_ = (status, toThrow) => {
    process.exitCode = status;
    throw toThrow;
  };
} else if (ENVIRONMENT_IS_SHELL) {
  if (
    (typeof process == 'object' && typeof require === 'function') ||
    typeof window == 'object' ||
    typeof WorkerGlobalScope != 'undefined'
  )
    throw new Error(
      'not compiled for this environment (did you build to HTML and try to run it not on the web, or set ENVIRONMENT to something - like node - and run it someplace else - like on the web?)'
    );
} else if (ENVIRONMENT_IS_WEB || ENVIRONMENT_IS_WORKER) {
  if (ENVIRONMENT_IS_WORKER) {
    scriptDirectory = self.location.href;
  } else if (typeof document != 'undefined' && document.currentScript) {
    scriptDirectory = document.currentScript.src;
  }
  if (scriptDirectory.startsWith('blob:')) {
    scriptDirectory = '';
  } else {
    scriptDirectory = scriptDirectory.substr(
      0,
      scriptDirectory.replace(/[?#].*/, '').lastIndexOf('/') + 1
    );
  }
  if (!(typeof window == 'object' || typeof WorkerGlobalScope != 'undefined'))
    throw new Error(
      'not compiled for this environment (did you build to HTML and try to run it not on the web, or set ENVIRONMENT to something - like node - and run it someplace else - like on the web?)'
    );
  if (!ENVIRONMENT_IS_NODE) {
    if (ENVIRONMENT_IS_WORKER) {
      readBinary = (url) => {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', url, false);
        xhr.responseType = 'arraybuffer';
        xhr.send(null);
        return new Uint8Array(xhr.response);
      };
    }
    readAsync = async (url) => {
      if (isFileURI(url)) {
        return new Promise((resolve, reject) => {
          var xhr = new XMLHttpRequest();
          xhr.open('GET', url, true);
          xhr.responseType = 'arraybuffer';
          xhr.onload = () => {
            if (xhr.status == 200 || (xhr.status == 0 && xhr.response)) {
              resolve(xhr.response);
              return;
            }
            reject(xhr.status);
          };
          xhr.onerror = reject;
          xhr.send(null);
        });
      }
      var response = await fetch(url, { credentials: 'same-origin' });
      if (response.ok) {
        return response.arrayBuffer();
      }
      throw new Error(response.status + ' : ' + response.url);
    };
  }
} else {
  throw new Error('environment detection error');
}
var defaultPrint = console.log.bind(console);
var defaultPrintErr = console.error.bind(console);
if (ENVIRONMENT_IS_NODE) {
  defaultPrint = (...args) => fs.writeSync(1, args.join(' ') + '\n');
  defaultPrintErr = (...args) => fs.writeSync(2, args.join(' ') + '\n');
}
var out = Module['print'] || defaultPrint;
var err = Module['printErr'] || defaultPrintErr;
Object.assign(Module, moduleOverrides);
moduleOverrides = null;
checkIncomingModuleAPI();
if (Module['arguments']) arguments_ = Module['arguments'];
legacyModuleProp('arguments', 'arguments_');
if (Module['thisProgram']) thisProgram = Module['thisProgram'];
legacyModuleProp('thisProgram', 'thisProgram');
assert(
  typeof Module['memoryInitializerPrefixURL'] == 'undefined',
  'Module.memoryInitializerPrefixURL option was removed, use Module.locateFile instead'
);
assert(
  typeof Module['pthreadMainPrefixURL'] == 'undefined',
  'Module.pthreadMainPrefixURL option was removed, use Module.locateFile instead'
);
assert(
  typeof Module['cdInitializerPrefixURL'] == 'undefined',
  'Module.cdInitializerPrefixURL option was removed, use Module.locateFile instead'
);
assert(
  typeof Module['filePackagePrefixURL'] == 'undefined',
  'Module.filePackagePrefixURL option was removed, use Module.locateFile instead'
);
assert(typeof Module['read'] == 'undefined', 'Module.read option was removed');
assert(
  typeof Module['readAsync'] == 'undefined',
  'Module.readAsync option was removed (modify readAsync in JS)'
);
assert(
  typeof Module['readBinary'] == 'undefined',
  'Module.readBinary option was removed (modify readBinary in JS)'
);
assert(
  typeof Module['setWindowTitle'] == 'undefined',
  'Module.setWindowTitle option was removed (modify emscripten_set_window_title in JS)'
);
assert(
  typeof Module['TOTAL_MEMORY'] == 'undefined',
  'Module.TOTAL_MEMORY has been renamed Module.INITIAL_MEMORY'
);
legacyModuleProp('asm', 'wasmExports');
legacyModuleProp('readAsync', 'readAsync');
legacyModuleProp('readBinary', 'readBinary');
legacyModuleProp('setWindowTitle', 'setWindowTitle');
assert(
  ENVIRONMENT_IS_WEB || ENVIRONMENT_IS_WORKER || ENVIRONMENT_IS_NODE,
  'Pthreads do not work in this environment yet (need Web Workers, or an alternative to them)'
);
assert(
  !ENVIRONMENT_IS_SHELL,
  'shell environment detected but not enabled at build time.  Add `shell` to `-sENVIRONMENT` to enable.'
);
var wasmBinary = Module['wasmBinary'];
legacyModuleProp('wasmBinary', 'wasmBinary');
if (typeof WebAssembly != 'object') {
  err('no native wasm support detected');
}
function intArrayFromBase64(s) {
  if (typeof ENVIRONMENT_IS_NODE != 'undefined' && ENVIRONMENT_IS_NODE) {
    var buf = Buffer.from(s, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.length);
  }
  var decoded = atob(s);
  var bytes = new Uint8Array(decoded.length);
  for (var i = 0; i < decoded.length; ++i) {
    bytes[i] = decoded.charCodeAt(i);
  }
  return bytes;
}
var wasmMemory;
var wasmModule;
var ABORT = false;
var EXITSTATUS;
function assert(condition, text) {
  if (!condition) {
    abort('Assertion failed' + (text ? ': ' + text : ''));
  }
}
var HEAP8,
  HEAPU8,
  HEAP16,
  HEAPU16,
  HEAP32,
  HEAPU32,
  HEAPF32,
  HEAP64,
  HEAPU64,
  HEAPF64;
function updateMemoryViews() {
  var b = wasmMemory.buffer;
  Module['HEAP8'] = HEAP8 = new Int8Array(b);
  Module['HEAP16'] = HEAP16 = new Int16Array(b);
  Module['HEAPU8'] = HEAPU8 = new Uint8Array(b);
  Module['HEAPU16'] = HEAPU16 = new Uint16Array(b);
  Module['HEAP32'] = HEAP32 = new Int32Array(b);
  Module['HEAPU32'] = HEAPU32 = new Uint32Array(b);
  Module['HEAPF32'] = HEAPF32 = new Float32Array(b);
  Module['HEAPF64'] = HEAPF64 = new Float64Array(b);
  Module['HEAP64'] = HEAP64 = new BigInt64Array(b);
  Module['HEAPU64'] = HEAPU64 = new BigUint64Array(b);
}
var workerID = 0;
if (ENVIRONMENT_IS_PTHREAD) {
  var wasmModuleReceived;
  if (ENVIRONMENT_IS_NODE) {
    var parentPort = worker_threads['parentPort'];
    parentPort.on('message', (msg) => onmessage({ data: msg }));
    Object.assign(globalThis, {
      self: global,
      postMessage: (msg) => parentPort.postMessage(msg),
    });
  }
  var initializedJS = false;
  function threadPrintErr(...args) {
    var text = args.join(' ');
    if (ENVIRONMENT_IS_NODE) {
      fs.writeSync(2, text + '\n');
      return;
    }
    console.error(text);
  }
  if (!Module['printErr']) err = threadPrintErr;
  dbg = threadPrintErr;
  function threadAlert(...args) {
    var text = args.join(' ');
    postMessage({ cmd: 'alert', text, threadId: _pthread_self() });
  }
  self.alert = threadAlert;
  self.onunhandledrejection = (e) => {
    throw e.reason || e;
  };
  function handleMessage(e) {
    try {
      var msgData = e['data'];
      var cmd = msgData.cmd;
      if (cmd === 'load') {
        workerID = msgData.workerID;
        let messageQueue = [];
        self.onmessage = (e) => messageQueue.push(e);
        self.startWorker = (instance) => {
          postMessage({ cmd: 'loaded' });
          for (let msg of messageQueue) {
            handleMessage(msg);
          }
          self.onmessage = handleMessage;
        };
        for (const handler of msgData.handlers) {
          if (!Module[handler] || Module[handler].proxy) {
            Module[handler] = (...args) => {
              postMessage({ cmd: 'callHandler', handler, args });
            };
            if (handler == 'print') out = Module[handler];
            if (handler == 'printErr') err = Module[handler];
          }
        }
        wasmMemory = msgData.wasmMemory;
        updateMemoryViews();
        wasmModuleReceived(msgData.wasmModule);
      } else if (cmd === 'run') {
        assert(msgData.pthread_ptr);
        establishStackSpace(msgData.pthread_ptr);
        __emscripten_thread_init(msgData.pthread_ptr, 0, 0, 1, 0, 0);
        PThread.receiveObjectTransfer(msgData);
        PThread.threadInitTLS();
        __emscripten_thread_mailbox_await(msgData.pthread_ptr);
        if (!initializedJS) {
          __embind_initialize_bindings();
          initializedJS = true;
        }
        try {
          invokeEntryPoint(msgData.start_routine, msgData.arg);
        } catch (ex) {
          if (ex != 'unwind') {
            throw ex;
          }
        }
      } else if (msgData.target === 'setimmediate') {
      } else if (cmd === 'checkMailbox') {
        if (initializedJS) {
          checkMailbox();
        }
      } else if (cmd) {
        err(`worker: received unknown command ${cmd}`);
        err(msgData);
      }
    } catch (ex) {
      err(`worker: onmessage() captured an uncaught exception: ${ex}`);
      if (ex?.stack) err(ex.stack);
      __emscripten_thread_crashed();
      throw ex;
    }
  }
  self.onmessage = handleMessage;
}
assert(
  !Module['STACK_SIZE'],
  'STACK_SIZE can no longer be set at runtime.  Use -sSTACK_SIZE at link time'
);
assert(
  typeof Int32Array != 'undefined' &&
    typeof Float64Array !== 'undefined' &&
    Int32Array.prototype.subarray != undefined &&
    Int32Array.prototype.set != undefined,
  'JS engine does not provide full typed array support'
);
if (!ENVIRONMENT_IS_PTHREAD) {
  if (Module['wasmMemory']) {
    wasmMemory = Module['wasmMemory'];
  } else {
    var INITIAL_MEMORY = Module['INITIAL_MEMORY'] || 1073741824;
    legacyModuleProp('INITIAL_MEMORY', 'INITIAL_MEMORY');
    assert(
      INITIAL_MEMORY >= 5242880,
      'INITIAL_MEMORY should be larger than STACK_SIZE, was ' +
        INITIAL_MEMORY +
        '! (STACK_SIZE=' +
        5242880 +
        ')'
    );
    wasmMemory = new WebAssembly.Memory({
      initial: INITIAL_MEMORY / 65536,
      maximum: 65536,
      shared: true,
    });
  }
  updateMemoryViews();
}
function writeStackCookie() {
  var max = _emscripten_stack_get_end();
  assert((max & 3) == 0);
  if (max == 0) {
    max += 4;
  }
  GROWABLE_HEAP_U32()[(max >>> 2) >>> 0] = 34821223;
  GROWABLE_HEAP_U32()[((max + 4) >>> 2) >>> 0] = 2310721022;
  GROWABLE_HEAP_U32()[(0 >>> 2) >>> 0] = 1668509029;
}
function checkStackCookie() {
  if (ABORT) return;
  var max = _emscripten_stack_get_end();
  if (max == 0) {
    max += 4;
  }
  var cookie1 = GROWABLE_HEAP_U32()[(max >>> 2) >>> 0];
  var cookie2 = GROWABLE_HEAP_U32()[((max + 4) >>> 2) >>> 0];
  if (cookie1 != 34821223 || cookie2 != 2310721022) {
    abort(
      `Stack overflow! Stack cookie has been overwritten at ${ptrToString(max)}, expected hex dwords 0x89BACDFE and 0x2135467, but received ${ptrToString(cookie2)} ${ptrToString(cookie1)}`
    );
  }
  if (GROWABLE_HEAP_U32()[(0 >>> 2) >>> 0] != 1668509029) {
    abort(
      'Runtime error: The application has corrupted its heap memory area (address zero)!'
    );
  }
}
var __ATPRERUN__ = [];
var __ATINIT__ = [];
var __ATMAIN__ = [];
var __ATPOSTRUN__ = [];
var runtimeInitialized = false;
function preRun() {
  assert(!ENVIRONMENT_IS_PTHREAD);
  if (Module['preRun']) {
    if (typeof Module['preRun'] == 'function')
      Module['preRun'] = [Module['preRun']];
    while (Module['preRun'].length) {
      addOnPreRun(Module['preRun'].shift());
    }
  }
  callRuntimeCallbacks(__ATPRERUN__);
}
function initRuntime() {
  assert(!runtimeInitialized);
  runtimeInitialized = true;
  if (ENVIRONMENT_IS_PTHREAD) return startWorker(Module);
  checkStackCookie();
  SOCKFS.root = FS.mount(SOCKFS, {}, null);
  if (!Module['noFSInit'] && !FS.initialized) FS.init();
  FS.ignorePermissions = false;
  TTY.init();
  PIPEFS.root = FS.mount(PIPEFS, {}, null);
  callRuntimeCallbacks(__ATINIT__);
}
function preMain() {
  checkStackCookie();
  if (ENVIRONMENT_IS_PTHREAD) return;
  callRuntimeCallbacks(__ATMAIN__);
}
function postRun() {
  checkStackCookie();
  if (ENVIRONMENT_IS_PTHREAD) return;
  if (Module['postRun']) {
    if (typeof Module['postRun'] == 'function')
      Module['postRun'] = [Module['postRun']];
    while (Module['postRun'].length) {
      addOnPostRun(Module['postRun'].shift());
    }
  }
  callRuntimeCallbacks(__ATPOSTRUN__);
}
function addOnPreRun(cb) {
  __ATPRERUN__.unshift(cb);
}
function addOnInit(cb) {
  __ATINIT__.unshift(cb);
}
function addOnPreMain(cb) {
  __ATMAIN__.unshift(cb);
}
function addOnPostRun(cb) {
  __ATPOSTRUN__.unshift(cb);
}
assert(
  Math.imul,
  'This browser does not support Math.imul(), build with LEGACY_VM_SUPPORT or POLYFILL_OLD_MATH_FUNCTIONS to add in a polyfill'
);
assert(
  Math.fround,
  'This browser does not support Math.fround(), build with LEGACY_VM_SUPPORT or POLYFILL_OLD_MATH_FUNCTIONS to add in a polyfill'
);
assert(
  Math.clz32,
  'This browser does not support Math.clz32(), build with LEGACY_VM_SUPPORT or POLYFILL_OLD_MATH_FUNCTIONS to add in a polyfill'
);
assert(
  Math.trunc,
  'This browser does not support Math.trunc(), build with LEGACY_VM_SUPPORT or POLYFILL_OLD_MATH_FUNCTIONS to add in a polyfill'
);
var runDependencies = 0;
var dependenciesFulfilled = null;
var runDependencyTracking = {};
var runDependencyWatcher = null;
function getUniqueRunDependency(id) {
  var orig = id;
  while (1) {
    if (!runDependencyTracking[id]) return id;
    id = orig + Math.random();
  }
}
function addRunDependency(id) {
  runDependencies++;
  Module['monitorRunDependencies']?.(runDependencies);
  if (id) {
    assert(!runDependencyTracking[id]);
    runDependencyTracking[id] = 1;
    if (runDependencyWatcher === null && typeof setInterval != 'undefined') {
      runDependencyWatcher = setInterval(() => {
        if (ABORT) {
          clearInterval(runDependencyWatcher);
          runDependencyWatcher = null;
          return;
        }
        var shown = false;
        for (var dep in runDependencyTracking) {
          if (!shown) {
            shown = true;
            err('still waiting on run dependencies:');
          }
          err(`dependency: ${dep}`);
        }
        if (shown) {
          err('(end of list)');
        }
      }, 1e4);
    }
  } else {
    err('warning: run dependency added without ID');
  }
}
function removeRunDependency(id) {
  runDependencies--;
  Module['monitorRunDependencies']?.(runDependencies);
  if (id) {
    assert(runDependencyTracking[id]);
    delete runDependencyTracking[id];
  } else {
    err('warning: run dependency removed without ID');
  }
  if (runDependencies == 0) {
    if (runDependencyWatcher !== null) {
      clearInterval(runDependencyWatcher);
      runDependencyWatcher = null;
    }
    if (dependenciesFulfilled) {
      var callback = dependenciesFulfilled;
      dependenciesFulfilled = null;
      callback();
    }
  }
}
function abort(what) {
  Module['onAbort']?.(what);
  what = 'Aborted(' + what + ')';
  err(what);
  ABORT = true;
  if (runtimeInitialized) {
    ___trap();
  }
  var e = new WebAssembly.RuntimeError(what);
  throw e;
}
var dataURIPrefix = 'data:application/octet-stream;base64,';
var isDataURI = (filename) => filename.startsWith(dataURIPrefix);
var isFileURI = (filename) => filename.startsWith('file://');
function createExportWrapper(name, nargs) {
  return (...args) => {
    assert(
      runtimeInitialized,
      `native function \`${name}\` called before runtime initialization`
    );
    var f = wasmExports[name];
    assert(f, `exported native function \`${name}\` not found`);
    assert(
      args.length <= nargs,
      `native function \`${name}\` called with ${args.length} args but expects ${nargs}`
    );
    return f(...args);
  };
}
function findWasmBinary() {
  var f = 'soffice.wasm';
  if (!isDataURI(f)) {
    return locateFile(f);
  }
  return f;
}
var wasmBinaryFile;
function getBinarySync(file) {
  if (file == wasmBinaryFile && wasmBinary) {
    return new Uint8Array(wasmBinary);
  }
  if (readBinary) {
    return readBinary(file);
  }
  throw 'both async and sync fetching of the wasm failed';
}
async function getWasmBinary(binaryFile) {
  if (!wasmBinary) {
    try {
      var response = await readAsync(binaryFile);
      return new Uint8Array(response);
    } catch {}
  }
  return getBinarySync(binaryFile);
}
async function instantiateArrayBuffer(binaryFile, imports) {
  try {
    var binary = await getWasmBinary(binaryFile);
    var instance = await WebAssembly.instantiate(binary, imports);
    return instance;
  } catch (reason) {
    err(`failed to asynchronously prepare wasm: ${reason}`);
    if (isFileURI(wasmBinaryFile)) {
      err(
        `warning: Loading from a file URI (${wasmBinaryFile}) is not supported in most browsers. See https://emscripten.org/docs/getting_started/FAQ.html#how-do-i-run-a-local-webserver-for-testing-why-does-my-program-stall-in-downloading-or-preparing`
      );
    }
    abort(reason);
  }
}
async function instantiateAsync(binary, binaryFile, imports) {
  if (
    !binary &&
    typeof WebAssembly.instantiateStreaming == 'function' &&
    !isDataURI(binaryFile) &&
    !isFileURI(binaryFile) &&
    !ENVIRONMENT_IS_NODE &&
    typeof fetch == 'function'
  ) {
    try {
      var response = fetch(binaryFile, { credentials: 'same-origin' });
      var instantiationResult = await WebAssembly.instantiateStreaming(
        response,
        imports
      );
      return instantiationResult;
    } catch (reason) {
      err(`wasm streaming compile failed: ${reason}`);
      err('falling back to ArrayBuffer instantiation');
    }
  }
  return instantiateArrayBuffer(binaryFile, imports);
}
function getWasmImports() {
  assignWasmImports();
  return { env: wasmImports, wasi_snapshot_preview1: wasmImports };
}
async function createWasm() {
  function receiveInstance(instance, module) {
    wasmExports = instance.exports;
    wasmExports = applySignatureConversions(wasmExports);
    registerTLSInit(wasmExports['_emscripten_tls_init']);
    wasmTable = wasmExports['__indirect_function_table'];
    Module['wasmTable'] = wasmTable;
    assert(wasmTable, 'table not found in wasm exports');
    addOnInit(wasmExports['__wasm_call_ctors']);
    wasmModule = module;
    removeRunDependency('wasm-instantiate');
    return wasmExports;
  }
  addRunDependency('wasm-instantiate');
  var trueModule = Module;
  function receiveInstantiationResult(result) {
    assert(
      Module === trueModule,
      'the Module object should not be replaced during async compilation - perhaps the order of HTML elements is wrong?'
    );
    trueModule = null;
    receiveInstance(result['instance'], result['module']);
  }
  var info = getWasmImports();
  if (Module['instantiateWasm']) {
    try {
      return Module['instantiateWasm'](info, receiveInstance);
    } catch (e) {
      err(`Module.instantiateWasm callback failed with error: ${e}`);
      return false;
    }
  }
  if (ENVIRONMENT_IS_PTHREAD) {
    return new Promise((resolve) => {
      wasmModuleReceived = (module) => {
        var instance = new WebAssembly.Instance(module, getWasmImports());
        receiveInstance(instance, module);
        resolve();
      };
    });
  }
  wasmBinaryFile ??= findWasmBinary();
  var result = await instantiateAsync(wasmBinary, wasmBinaryFile, info);
  receiveInstantiationResult(result);
  return result;
}
(() => {
  var h16 = new Int16Array(1);
  var h8 = new Int8Array(h16.buffer);
  h16[0] = 25459;
  if (h8[0] !== 115 || h8[1] !== 99)
    throw 'Runtime error: expected the system to be little-endian! (Run with -sSUPPORT_BIG_ENDIAN to bypass)';
})();
if (Module['ENVIRONMENT']) {
  throw new Error(
    'Module.ENVIRONMENT has been deprecated. To force the environment, use the ENVIRONMENT compile-time option (for example, -sENVIRONMENT=web or -sENVIRONMENT=node)'
  );
}
function legacyModuleProp(prop, newName, incoming = true) {
  if (!Object.getOwnPropertyDescriptor(Module, prop)) {
    Object.defineProperty(Module, prop, {
      configurable: true,
      get() {
        let extra = incoming
          ? ' (the initial value can be provided on Module, but after startup the value is only looked for on a local variable of that name)'
          : '';
        abort(`\`Module.${prop}\` has been replaced by \`${newName}\`` + extra);
      },
    });
  }
}
function ignoredModuleProp(prop) {
  if (Object.getOwnPropertyDescriptor(Module, prop)) {
    abort(
      `\`Module.${prop}\` was supplied but \`${prop}\` not included in INCOMING_MODULE_JS_API`
    );
  }
}
function isExportedByForceFilesystem(name) {
  return (
    name === 'FS_createPath' ||
    name === 'FS_createDataFile' ||
    name === 'FS_createPreloadedFile' ||
    name === 'FS_unlink' ||
    name === 'addRunDependency' ||
    name === 'FS_createLazyFile' ||
    name === 'FS_createDevice' ||
    name === 'removeRunDependency'
  );
}
function hookGlobalSymbolAccess(sym, func) {
  if (
    typeof globalThis != 'undefined' &&
    !Object.getOwnPropertyDescriptor(globalThis, sym)
  ) {
    Object.defineProperty(globalThis, sym, {
      configurable: true,
      get() {
        func();
        return undefined;
      },
    });
  }
}
function missingGlobal(sym, msg) {
  hookGlobalSymbolAccess(sym, () => {
    warnOnce(`\`${sym}\` is not longer defined by emscripten. ${msg}`);
  });
}
missingGlobal('buffer', 'Please use HEAP8.buffer or wasmMemory.buffer');
missingGlobal('asm', 'Please use wasmExports instead');
function missingLibrarySymbol(sym) {
  hookGlobalSymbolAccess(sym, () => {
    var msg = `\`${sym}\` is a library symbol and not included by default; add it to your library.js __deps or to DEFAULT_LIBRARY_FUNCS_TO_INCLUDE on the command line`;
    var librarySymbol = sym;
    if (!librarySymbol.startsWith('_')) {
      librarySymbol = '$' + sym;
    }
    msg += ` (e.g. -sDEFAULT_LIBRARY_FUNCS_TO_INCLUDE='${librarySymbol}')`;
    if (isExportedByForceFilesystem(sym)) {
      msg +=
        '. Alternatively, forcing filesystem support (-sFORCE_FILESYSTEM) can export this for you';
    }
    warnOnce(msg);
  });
  unexportedRuntimeSymbol(sym);
}
function unexportedRuntimeSymbol(sym) {
  if (ENVIRONMENT_IS_PTHREAD) {
    return;
  }
  if (!Object.getOwnPropertyDescriptor(Module, sym)) {
    Object.defineProperty(Module, sym, {
      configurable: true,
      get() {
        var msg = `'${sym}' was not exported. add it to EXPORTED_RUNTIME_METHODS (see the Emscripten FAQ)`;
        if (isExportedByForceFilesystem(sym)) {
          msg +=
            '. Alternatively, forcing filesystem support (-sFORCE_FILESYSTEM) can export this for you';
        }
        abort(msg);
      },
    });
  }
}
function dbg(...args) {
  if (ENVIRONMENT_IS_NODE && fs) {
    fs.writeSync(2, args.join(' ') + '\n');
  } else console.warn(...args);
}
var ASM_CONSTS = {
  52007737: ($0) => {
    window.open(UTF8ToString($0));
  },
};
function jsRegisterChar(raw) {
  Module.registerType(raw, {
    name: 'sal_Unicode',
    fromWireType(ptr) {
      let str = String.fromCharCode(Module.HEAPU16[ptr >> 1]);
      return str;
    },
    toWireType(destructors, value) {
      if (typeof value != 'string' || value.length !== 1) {
        Module.throwBindingError(
          'Cannot pass anything but 1-element string to C++ char16_t'
        );
      }
      let data = Module._malloc(2);
      Module.HEAPU16[data >> 1] = value.charCodeAt(0);
      if (destructors !== null) {
        destructors.push(Module._free, data);
      }
      return data;
    },
    argPackAdvance: 8,
    readValueFromPointer(pointer) {
      return this.fromWireType(Module.HEAPU32[pointer >> 2]);
    },
    destructorFunction(ptr) {
      Module._free(ptr);
    },
  });
}
function jsRegisterString(raw) {
  Module.registerType(raw, {
    name: 'rtl::OUString',
    fromWireType(ptr) {
      let data = Module.HEAPU32[ptr >> 2];
      let length = Module.HEAPU32[(data >> 2) + 1];
      let buffer = data + 8;
      let str = '';
      for (let i = 0; i < length; ++i) {
        let c = Module.HEAPU16[(buffer >> 1) + i];
        str += String.fromCharCode(c);
      }
      Module.rtl_uString_release(data);
      Module._free(ptr);
      return str;
    },
    toWireType(destructors, value) {
      if (typeof value != 'string') {
        Module.throwBindingError('Cannot pass non-string to C++ OUString');
      }
      let data = Module._malloc(8 + (value.length + 1) * 2);
      Module.HEAPU32[data >> 2] = 1;
      Module.HEAPU32[(data >> 2) + 1] = value.length;
      let buffer = data + 8;
      for (let i = 0; i < value.length; ++i) {
        Module.HEAPU16[(buffer >> 1) + i] = value.charCodeAt(i);
      }
      Module.HEAPU16[(buffer >> 1) + value.length] = 0;
      let ptr = Module._malloc(4);
      Module.HEAPU32[ptr >> 2] = data;
      if (destructors !== null) {
        destructors.push(Module._free, ptr);
      }
      return ptr;
    },
    argPackAdvance: 8,
    readValueFromPointer(pointer) {
      return this.fromWireType(Module.HEAPU32[pointer >> 2]);
    },
    destructorFunction(ptr) {
      Module._free(ptr);
    },
  });
}
class ExitStatus {
  name = 'ExitStatus';
  constructor(status) {
    this.message = `Program terminated with exit(${status})`;
    this.status = status;
  }
}
var terminateWorker = (worker) => {
  worker.terminate();
  worker.onmessage = (e) => {
    var cmd = e['data'].cmd;
    err(`received "${cmd}" command from terminated worker: ${worker.workerID}`);
  };
};
var cleanupThread = (pthread_ptr) => {
  assert(
    !ENVIRONMENT_IS_PTHREAD,
    'Internal Error! cleanupThread() can only ever be called from main application thread!'
  );
  assert(pthread_ptr, 'Internal Error! Null pthread_ptr in cleanupThread!');
  var worker = PThread.pthreads[pthread_ptr];
  assert(worker);
  PThread.returnWorkerToPool(worker);
};
var spawnThread = (threadParams) => {
  assert(
    !ENVIRONMENT_IS_PTHREAD,
    'Internal Error! spawnThread() can only ever be called from main application thread!'
  );
  assert(threadParams.pthread_ptr, 'Internal error, no pthread ptr!');
  var worker = PThread.getNewWorker();
  if (!worker) {
    return 6;
  }
  assert(!worker.pthread_ptr, 'Internal error!');
  PThread.runningWorkers.push(worker);
  PThread.pthreads[threadParams.pthread_ptr] = worker;
  worker.pthread_ptr = threadParams.pthread_ptr;
  var msg = {
    cmd: 'run',
    start_routine: threadParams.startRoutine,
    arg: threadParams.arg,
    pthread_ptr: threadParams.pthread_ptr,
  };
  if (ENVIRONMENT_IS_NODE) {
    worker.unref();
  }
  worker.postMessage(msg, threadParams.transferList);
  return 0;
};
var runtimeKeepaliveCounter = 0;
var keepRuntimeAlive = () => noExitRuntime || runtimeKeepaliveCounter > 0;
var stackSave = () => _emscripten_stack_get_current();
var stackRestore = (val) => __emscripten_stack_restore(val);
var stackAlloc = (sz) => __emscripten_stack_alloc(sz);
var INT53_MAX = 9007199254740992;
var INT53_MIN = -9007199254740992;
var bigintToI53Checked = (num) =>
  num < INT53_MIN || num > INT53_MAX ? NaN : Number(num);
var proxyToMainThread = (funcIndex, emAsmAddr, sync, ...callArgs) => {
  var serializedNumCallArgs = callArgs.length * 2;
  var sp = stackSave();
  var args = stackAlloc(serializedNumCallArgs * 8);
  var b = args >>> 3;
  for (var i = 0; i < callArgs.length; i++) {
    var arg = callArgs[i];
    if (typeof arg == 'bigint') {
      HEAP64[b + 2 * i] = 1n;
      HEAP64[b + 2 * i + 1] = arg;
    } else {
      HEAP64[b + 2 * i] = 0n;
      GROWABLE_HEAP_F64()[(b + 2 * i + 1) >>> 0] = arg;
    }
  }
  var rtn = __emscripten_run_on_main_thread_js(
    funcIndex,
    emAsmAddr,
    serializedNumCallArgs,
    args,
    sync
  );
  stackRestore(sp);
  return rtn;
};
function _proc_exit(code) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(0, 0, 1, code);
  EXITSTATUS = code;
  if (!keepRuntimeAlive()) {
    PThread.terminateAllThreads();
    Module['onExit']?.(code);
    ABORT = true;
  }
  quit_(code, new ExitStatus(code));
}
var handleException = (e) => {
  if (e instanceof ExitStatus || e == 'unwind') {
    return EXITSTATUS;
  }
  checkStackCookie();
  if (e instanceof WebAssembly.RuntimeError) {
    if (_emscripten_stack_get_current() <= 0) {
      err(
        'Stack overflow detected.  You can try increasing -sSTACK_SIZE (currently set to 5242880)'
      );
    }
  }
  quit_(1, e);
};
var runtimeKeepalivePop = () => {
  assert(runtimeKeepaliveCounter > 0);
  runtimeKeepaliveCounter -= 1;
};
function exitOnMainThread(returnCode) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(1, 0, 0, returnCode);
  runtimeKeepalivePop();
  _exit(returnCode);
}
var exitJS = (status, implicit) => {
  EXITSTATUS = status;
  checkUnflushedContent();
  if (ENVIRONMENT_IS_PTHREAD) {
    assert(!implicit);
    exitOnMainThread(status);
    throw 'unwind';
  }
  if (keepRuntimeAlive() && !implicit) {
    var msg = `program exited (with status: ${status}), but keepRuntimeAlive() is set (counter=${runtimeKeepaliveCounter}) due to an async operation, so halting execution but not exiting the runtime or preventing further async execution (you can use emscripten_force_exit, if you want to force a true shutdown)`;
    err(msg);
  }
  _proc_exit(status);
};
var _exit = exitJS;
var ptrToString = (ptr) => {
  assert(typeof ptr === 'number');
  return '0x' + ptr.toString(16).padStart(8, '0');
};
var PThread = {
  unusedWorkers: [],
  runningWorkers: [],
  tlsInitFunctions: [],
  pthreads: {},
  nextWorkerID: 1,
  debugInit() {
    function pthreadLogPrefix() {
      var t = 0;
      if (runtimeInitialized && typeof _pthread_self != 'undefined') {
        t = _pthread_self();
      }
      return `w:${workerID},t:${ptrToString(t)}: `;
    }
    var origDbg = dbg;
    dbg = (...args) => origDbg(pthreadLogPrefix() + args.join(' '));
  },
  init() {
    PThread.debugInit();
    if (!ENVIRONMENT_IS_PTHREAD) {
      PThread.initMainThread();
    }
  },
  initMainThread() {
    var pthreadPoolSize = 8;
    while (pthreadPoolSize--) {
      PThread.allocateUnusedWorker();
    }
    addOnPreRun(() => {
      addRunDependency('loading-workers');
      PThread.loadWasmModuleToAllWorkers(() =>
        removeRunDependency('loading-workers')
      );
    });
  },
  terminateAllThreads: () => {
    assert(
      !ENVIRONMENT_IS_PTHREAD,
      'Internal Error! terminateAllThreads() can only ever be called from main application thread!'
    );
    for (var worker of PThread.runningWorkers) {
      terminateWorker(worker);
    }
    for (var worker of PThread.unusedWorkers) {
      terminateWorker(worker);
    }
    PThread.unusedWorkers = [];
    PThread.runningWorkers = [];
    PThread.pthreads = {};
  },
  returnWorkerToPool: (worker) => {
    var pthread_ptr = worker.pthread_ptr;
    delete PThread.pthreads[pthread_ptr];
    PThread.unusedWorkers.push(worker);
    PThread.runningWorkers.splice(PThread.runningWorkers.indexOf(worker), 1);
    worker.pthread_ptr = 0;
    if (ENVIRONMENT_IS_NODE) {
      worker.unref();
    }
    __emscripten_thread_free_data(pthread_ptr);
  },
  receiveObjectTransfer(data) {},
  threadInitTLS() {
    PThread.tlsInitFunctions.forEach((f) => f());
  },
  loadWasmModuleToWorker: (worker) =>
    new Promise((onFinishedLoading) => {
      worker.onmessage = (e) => {
        var d = e['data'];
        var cmd = d.cmd;
        if (d.targetThread && d.targetThread != _pthread_self()) {
          var targetWorker = PThread.pthreads[d.targetThread];
          if (targetWorker) {
            targetWorker.postMessage(d, d.transferList);
          } else {
            err(
              `Internal error! Worker sent a message "${cmd}" to target pthread ${d.targetThread}, but that thread no longer exists!`
            );
          }
          return;
        }
        if (cmd === 'checkMailbox') {
          checkMailbox();
        } else if (cmd === 'spawnThread') {
          spawnThread(d);
        } else if (cmd === 'cleanupThread') {
          cleanupThread(d.thread);
        } else if (cmd === 'loaded') {
          worker.loaded = true;
          if (ENVIRONMENT_IS_NODE && !worker.pthread_ptr) {
            worker.unref();
          }
          onFinishedLoading(worker);
        } else if (cmd === 'alert') {
          alert(`Thread ${d.threadId}: ${d.text}`);
        } else if (d.target === 'setimmediate') {
          worker.postMessage(d);
        } else if (cmd === 'callHandler') {
          Module[d.handler](...d.args);
        } else if (cmd) {
          err(`worker sent an unknown command ${cmd}`);
        }
      };
      worker.onerror = (e) => {
        var message = 'worker sent an error!';
        if (worker.pthread_ptr) {
          message = `Pthread ${ptrToString(worker.pthread_ptr)} sent an error!`;
        }
        err(`${message} ${e.filename}:${e.lineno}: ${e.message}`);
        throw e;
      };
      if (ENVIRONMENT_IS_NODE) {
        worker.on('message', (data) => worker.onmessage({ data }));
        worker.on('error', (e) => worker.onerror(e));
      }
      assert(
        wasmMemory instanceof WebAssembly.Memory,
        'WebAssembly memory should have been loaded by now!'
      );
      assert(
        wasmModule instanceof WebAssembly.Module,
        'WebAssembly Module should have been loaded by now!'
      );
      var handlers = [];
      var knownHandlers = ['onExit', 'onAbort', 'print', 'printErr'];
      for (var handler of knownHandlers) {
        if (Module.propertyIsEnumerable(handler)) {
          handlers.push(handler);
        }
      }
      worker.workerID = PThread.nextWorkerID++;
      worker.postMessage({
        cmd: 'load',
        handlers,
        wasmMemory,
        wasmModule,
        workerID: worker.workerID,
      });
    }),
  loadWasmModuleToAllWorkers(onMaybeReady) {
    if (ENVIRONMENT_IS_PTHREAD) {
      return onMaybeReady();
    }
    let pthreadPoolReady = Promise.all(
      PThread.unusedWorkers.map(PThread.loadWasmModuleToWorker)
    );
    pthreadPoolReady.then(onMaybeReady);
  },
  allocateUnusedWorker() {
    var worker;
    var workerOptions = {
      workerData: 'em-pthread',
      name: 'em-pthread-' + PThread.nextWorkerID,
    };
    var pthreadMainJs = _scriptName;
    if (Module['mainScriptUrlOrBlob']) {
      pthreadMainJs = Module['mainScriptUrlOrBlob'];
      if (typeof pthreadMainJs != 'string') {
        pthreadMainJs = URL.createObjectURL(pthreadMainJs);
      }
    }
    worker = new Worker(pthreadMainJs, workerOptions);
    PThread.unusedWorkers.push(worker);
  },
  getNewWorker() {
    if (PThread.unusedWorkers.length == 0) {
      PThread.allocateUnusedWorker();
      PThread.loadWasmModuleToWorker(PThread.unusedWorkers[0]);
    }
    return PThread.unusedWorkers.pop();
  },
};
var callRuntimeCallbacks = (callbacks) => {
  while (callbacks.length > 0) {
    callbacks.shift()(Module);
  }
};
var establishStackSpace = (pthread_ptr) => {
  updateMemoryViews();
  var stackHigh = GROWABLE_HEAP_U32()[((pthread_ptr + 52) >>> 2) >>> 0];
  var stackSize = GROWABLE_HEAP_U32()[((pthread_ptr + 56) >>> 2) >>> 0];
  var stackLow = stackHigh - stackSize;
  assert(stackHigh != 0);
  assert(stackLow != 0);
  assert(stackHigh > stackLow, 'stackHigh must be higher then stackLow');
  _emscripten_stack_set_limits(stackHigh, stackLow);
  stackRestore(stackHigh);
  writeStackCookie();
};
var wasmTableMirror = [];
var wasmTable;
var getWasmTableEntry = (funcPtr) => {
  var func = wasmTableMirror[funcPtr];
  if (!func) {
    if (funcPtr >= wasmTableMirror.length) wasmTableMirror.length = funcPtr + 1;
    wasmTableMirror[funcPtr] = func = wasmTable.get(funcPtr);
  }
  assert(
    wasmTable.get(funcPtr) == func,
    'JavaScript-side Wasm function table mirror is out of date!'
  );
  return func;
};
var invokeEntryPoint = (ptr, arg) => {
  runtimeKeepaliveCounter = 0;
  noExitRuntime = 0;
  var result = getWasmTableEntry(ptr)(arg);
  checkStackCookie();
  function finish(result) {
    if (keepRuntimeAlive()) {
      EXITSTATUS = result;
    } else {
      __emscripten_thread_exit(result);
    }
  }
  finish(result);
};
var noExitRuntime = Module['noExitRuntime'] || true;
var registerTLSInit = (tlsInitFunc) =>
  PThread.tlsInitFunctions.push(tlsInitFunc);
var runtimeKeepalivePush = () => {
  runtimeKeepaliveCounter += 1;
};
var warnOnce = (text) => {
  warnOnce.shown ||= {};
  if (!warnOnce.shown[text]) {
    warnOnce.shown[text] = 1;
    if (ENVIRONMENT_IS_NODE) text = 'warning: ' + text;
    err(text);
  }
};
var UTF8Decoder =
  typeof TextDecoder != 'undefined' ? new TextDecoder() : undefined;
var UTF8ArrayToString = (heapOrArray, idx = 0, maxBytesToRead = NaN) => {
  idx >>>= 0;
  var endIdx = idx + maxBytesToRead;
  var endPtr = idx;
  while (heapOrArray[endPtr] && !(endPtr >= endIdx)) ++endPtr;
  if (endPtr - idx > 16 && heapOrArray.buffer && UTF8Decoder) {
    return UTF8Decoder.decode(
      heapOrArray.buffer instanceof ArrayBuffer
        ? heapOrArray.subarray(idx, endPtr)
        : heapOrArray.slice(idx, endPtr)
    );
  }
  var str = '';
  while (idx < endPtr) {
    var u0 = heapOrArray[idx++];
    if (!(u0 & 128)) {
      str += String.fromCharCode(u0);
      continue;
    }
    var u1 = heapOrArray[idx++] & 63;
    if ((u0 & 224) == 192) {
      str += String.fromCharCode(((u0 & 31) << 6) | u1);
      continue;
    }
    var u2 = heapOrArray[idx++] & 63;
    if ((u0 & 240) == 224) {
      u0 = ((u0 & 15) << 12) | (u1 << 6) | u2;
    } else {
      if ((u0 & 248) != 240)
        warnOnce(
          'Invalid UTF-8 leading byte ' +
            ptrToString(u0) +
            ' encountered when deserializing a UTF-8 string in wasm memory to a JS string!'
        );
      u0 =
        ((u0 & 7) << 18) | (u1 << 12) | (u2 << 6) | (heapOrArray[idx++] & 63);
    }
    if (u0 < 65536) {
      str += String.fromCharCode(u0);
    } else {
      var ch = u0 - 65536;
      str += String.fromCharCode(55296 | (ch >> 10), 56320 | (ch & 1023));
    }
  }
  return str;
};
var UTF8ToString = (ptr, maxBytesToRead) => {
  assert(
    typeof ptr == 'number',
    `UTF8ToString expects a number (got ${typeof ptr})`
  );
  ptr >>>= 0;
  return ptr ? UTF8ArrayToString(GROWABLE_HEAP_U8(), ptr, maxBytesToRead) : '';
};
function ___assert_fail(condition, filename, line, func) {
  condition >>>= 0;
  filename >>>= 0;
  func >>>= 0;
  return abort(
    `Assertion failed: ${UTF8ToString(condition)}, at: ` +
      [
        filename ? UTF8ToString(filename) : 'unknown filename',
        line,
        func ? UTF8ToString(func) : 'unknown function',
      ]
  );
}
function ___call_sighandler(fp, sig) {
  fp >>>= 0;
  return getWasmTableEntry(fp)(sig);
}
function pthreadCreateProxied(pthread_ptr, attr, startRoutine, arg) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(2, 0, 1, pthread_ptr, attr, startRoutine, arg);
  return ___pthread_create_js(pthread_ptr, attr, startRoutine, arg);
}
var _emscripten_has_threading_support = () =>
  typeof SharedArrayBuffer != 'undefined';
function ___pthread_create_js(pthread_ptr, attr, startRoutine, arg) {
  pthread_ptr >>>= 0;
  attr >>>= 0;
  startRoutine >>>= 0;
  arg >>>= 0;
  if (!_emscripten_has_threading_support()) {
    dbg(
      'pthread_create: environment does not support SharedArrayBuffer, pthreads are not available'
    );
    return 6;
  }
  var transferList = [];
  var error = 0;
  if (ENVIRONMENT_IS_PTHREAD && (transferList.length === 0 || error)) {
    return pthreadCreateProxied(pthread_ptr, attr, startRoutine, arg);
  }
  if (error) return error;
  var threadParams = { startRoutine, pthread_ptr, arg, transferList };
  if (ENVIRONMENT_IS_PTHREAD) {
    threadParams.cmd = 'spawnThread';
    postMessage(threadParams, transferList);
    return 0;
  }
  return spawnThread(threadParams);
}
var initRandomFill = () => {
  if (
    typeof crypto == 'object' &&
    typeof crypto['getRandomValues'] == 'function'
  ) {
    return (view) => (
      view.set(crypto.getRandomValues(new Uint8Array(view.byteLength))),
      view
    );
  } else if (ENVIRONMENT_IS_NODE) {
    try {
      var crypto_module = require('crypto');
      var randomFillSync = crypto_module['randomFillSync'];
      if (randomFillSync) {
        return (view) => crypto_module['randomFillSync'](view);
      }
      var randomBytes = crypto_module['randomBytes'];
      return (view) => (view.set(randomBytes(view.byteLength)), view);
    } catch (e) {}
  }
  abort(
    'no cryptographic support found for randomDevice. consider polyfilling it if you want to use something insecure like Math.random(), e.g. put this in a --pre-js: var crypto = { getRandomValues: (array) => { for (var i = 0; i < array.length; i++) array[i] = (Math.random()*256)|0 } };'
  );
};
var randomFill = (view) => (randomFill = initRandomFill())(view);
var PATH = {
  isAbs: (path) => path.charAt(0) === '/',
  splitPath: (filename) => {
    var splitPathRe =
      /^(\/?|)([\s\S]*?)((?:\.{1,2}|[^\/]+?|)(\.[^.\/]*|))(?:[\/]*)$/;
    return splitPathRe.exec(filename).slice(1);
  },
  normalizeArray: (parts, allowAboveRoot) => {
    var up = 0;
    for (var i = parts.length - 1; i >= 0; i--) {
      var last = parts[i];
      if (last === '.') {
        parts.splice(i, 1);
      } else if (last === '..') {
        parts.splice(i, 1);
        up++;
      } else if (up) {
        parts.splice(i, 1);
        up--;
      }
    }
    if (allowAboveRoot) {
      for (; up; up--) {
        parts.unshift('..');
      }
    }
    return parts;
  },
  normalize: (path) => {
    var isAbsolute = PATH.isAbs(path),
      trailingSlash = path.substr(-1) === '/';
    path = PATH.normalizeArray(
      path.split('/').filter((p) => !!p),
      !isAbsolute
    ).join('/');
    if (!path && !isAbsolute) {
      path = '.';
    }
    if (path && trailingSlash) {
      path += '/';
    }
    return (isAbsolute ? '/' : '') + path;
  },
  dirname: (path) => {
    var result = PATH.splitPath(path),
      root = result[0],
      dir = result[1];
    if (!root && !dir) {
      return '.';
    }
    if (dir) {
      dir = dir.substr(0, dir.length - 1);
    }
    return root + dir;
  },
  basename: (path) => {
    if (path === '/') return '/';
    path = PATH.normalize(path);
    path = path.replace(/\/$/, '');
    var lastSlash = path.lastIndexOf('/');
    if (lastSlash === -1) return path;
    return path.substr(lastSlash + 1);
  },
  join: (...paths) => PATH.normalize(paths.join('/')),
  join2: (l, r) => PATH.normalize(l + '/' + r),
};
var PATH_FS = {
  resolve: (...args) => {
    var resolvedPath = '',
      resolvedAbsolute = false;
    for (var i = args.length - 1; i >= -1 && !resolvedAbsolute; i--) {
      var path = i >= 0 ? args[i] : FS.cwd();
      if (typeof path != 'string') {
        throw new TypeError('Arguments to path.resolve must be strings');
      } else if (!path) {
        return '';
      }
      resolvedPath = path + '/' + resolvedPath;
      resolvedAbsolute = PATH.isAbs(path);
    }
    resolvedPath = PATH.normalizeArray(
      resolvedPath.split('/').filter((p) => !!p),
      !resolvedAbsolute
    ).join('/');
    return (resolvedAbsolute ? '/' : '') + resolvedPath || '.';
  },
  relative: (from, to) => {
    from = PATH_FS.resolve(from).substr(1);
    to = PATH_FS.resolve(to).substr(1);
    function trim(arr) {
      var start = 0;
      for (; start < arr.length; start++) {
        if (arr[start] !== '') break;
      }
      var end = arr.length - 1;
      for (; end >= 0; end--) {
        if (arr[end] !== '') break;
      }
      if (start > end) return [];
      return arr.slice(start, end - start + 1);
    }
    var fromParts = trim(from.split('/'));
    var toParts = trim(to.split('/'));
    var length = Math.min(fromParts.length, toParts.length);
    var samePartsLength = length;
    for (var i = 0; i < length; i++) {
      if (fromParts[i] !== toParts[i]) {
        samePartsLength = i;
        break;
      }
    }
    var outputParts = [];
    for (var i = samePartsLength; i < fromParts.length; i++) {
      outputParts.push('..');
    }
    outputParts = outputParts.concat(toParts.slice(samePartsLength));
    return outputParts.join('/');
  },
};
var FS_stdin_getChar_buffer = [];
var lengthBytesUTF8 = (str) => {
  var len = 0;
  for (var i = 0; i < str.length; ++i) {
    var c = str.charCodeAt(i);
    if (c <= 127) {
      len++;
    } else if (c <= 2047) {
      len += 2;
    } else if (c >= 55296 && c <= 57343) {
      len += 4;
      ++i;
    } else {
      len += 3;
    }
  }
  return len;
};
var stringToUTF8Array = (str, heap, outIdx, maxBytesToWrite) => {
  outIdx >>>= 0;
  assert(
    typeof str === 'string',
    `stringToUTF8Array expects a string (got ${typeof str})`
  );
  if (!(maxBytesToWrite > 0)) return 0;
  var startIdx = outIdx;
  var endIdx = outIdx + maxBytesToWrite - 1;
  for (var i = 0; i < str.length; ++i) {
    var u = str.charCodeAt(i);
    if (u >= 55296 && u <= 57343) {
      var u1 = str.charCodeAt(++i);
      u = (65536 + ((u & 1023) << 10)) | (u1 & 1023);
    }
    if (u <= 127) {
      if (outIdx >= endIdx) break;
      heap[outIdx++ >>> 0] = u;
    } else if (u <= 2047) {
      if (outIdx + 1 >= endIdx) break;
      heap[outIdx++ >>> 0] = 192 | (u >> 6);
      heap[outIdx++ >>> 0] = 128 | (u & 63);
    } else if (u <= 65535) {
      if (outIdx + 2 >= endIdx) break;
      heap[outIdx++ >>> 0] = 224 | (u >> 12);
      heap[outIdx++ >>> 0] = 128 | ((u >> 6) & 63);
      heap[outIdx++ >>> 0] = 128 | (u & 63);
    } else {
      if (outIdx + 3 >= endIdx) break;
      if (u > 1114111)
        warnOnce(
          'Invalid Unicode code point ' +
            ptrToString(u) +
            ' encountered when serializing a JS string to a UTF-8 string in wasm memory! (Valid unicode code points should be in range 0-0x10FFFF).'
        );
      heap[outIdx++ >>> 0] = 240 | (u >> 18);
      heap[outIdx++ >>> 0] = 128 | ((u >> 12) & 63);
      heap[outIdx++ >>> 0] = 128 | ((u >> 6) & 63);
      heap[outIdx++ >>> 0] = 128 | (u & 63);
    }
  }
  heap[outIdx >>> 0] = 0;
  return outIdx - startIdx;
};
function intArrayFromString(stringy, dontAddNull, length) {
  var len = length > 0 ? length : lengthBytesUTF8(stringy) + 1;
  var u8array = new Array(len);
  var numBytesWritten = stringToUTF8Array(stringy, u8array, 0, u8array.length);
  if (dontAddNull) u8array.length = numBytesWritten;
  return u8array;
}
var FS_stdin_getChar = () => {
  if (!FS_stdin_getChar_buffer.length) {
    var result = null;
    if (ENVIRONMENT_IS_NODE) {
      var BUFSIZE = 256;
      var buf = Buffer.alloc(BUFSIZE);
      var bytesRead = 0;
      var fd = process.stdin.fd;
      try {
        bytesRead = fs.readSync(fd, buf, 0, BUFSIZE);
      } catch (e) {
        if (e.toString().includes('EOF')) bytesRead = 0;
        else throw e;
      }
      if (bytesRead > 0) {
        result = buf.slice(0, bytesRead).toString('utf-8');
      }
    } else if (
      typeof window != 'undefined' &&
      typeof window.prompt == 'function'
    ) {
      result = window.prompt('Input: ');
      if (result !== null) {
        result += '\n';
      }
    } else {
    }
    if (!result) {
      return null;
    }
    FS_stdin_getChar_buffer = intArrayFromString(result, true);
  }
  return FS_stdin_getChar_buffer.shift();
};
var TTY = {
  ttys: [],
  init() {},
  shutdown() {},
  register(dev, ops) {
    TTY.ttys[dev] = { input: [], output: [], ops };
    FS.registerDevice(dev, TTY.stream_ops);
  },
  stream_ops: {
    open(stream) {
      var tty = TTY.ttys[stream.node.rdev];
      if (!tty) {
        throw new FS.ErrnoError(43);
      }
      stream.tty = tty;
      stream.seekable = false;
    },
    close(stream) {
      stream.tty.ops.fsync(stream.tty);
    },
    fsync(stream) {
      stream.tty.ops.fsync(stream.tty);
    },
    read(stream, buffer, offset, length, pos) {
      if (!stream.tty || !stream.tty.ops.get_char) {
        throw new FS.ErrnoError(60);
      }
      var bytesRead = 0;
      for (var i = 0; i < length; i++) {
        var result;
        try {
          result = stream.tty.ops.get_char(stream.tty);
        } catch (e) {
          throw new FS.ErrnoError(29);
        }
        if (result === undefined && bytesRead === 0) {
          throw new FS.ErrnoError(6);
        }
        if (result === null || result === undefined) break;
        bytesRead++;
        buffer[offset + i] = result;
      }
      if (bytesRead) {
        stream.node.atime = Date.now();
      }
      return bytesRead;
    },
    write(stream, buffer, offset, length, pos) {
      if (!stream.tty || !stream.tty.ops.put_char) {
        throw new FS.ErrnoError(60);
      }
      try {
        for (var i = 0; i < length; i++) {
          stream.tty.ops.put_char(stream.tty, buffer[offset + i]);
        }
      } catch (e) {
        throw new FS.ErrnoError(29);
      }
      if (length) {
        stream.node.mtime = stream.node.ctime = Date.now();
      }
      return i;
    },
  },
  default_tty_ops: {
    get_char(tty) {
      return FS_stdin_getChar();
    },
    put_char(tty, val) {
      if (val === null || val === 10) {
        out(UTF8ArrayToString(tty.output));
        tty.output = [];
      } else {
        if (val != 0) tty.output.push(val);
      }
    },
    fsync(tty) {
      if (tty.output && tty.output.length > 0) {
        out(UTF8ArrayToString(tty.output));
        tty.output = [];
      }
    },
    ioctl_tcgets(tty) {
      return {
        c_iflag: 25856,
        c_oflag: 5,
        c_cflag: 191,
        c_lflag: 35387,
        c_cc: [
          3, 28, 127, 21, 4, 0, 1, 0, 17, 19, 26, 0, 18, 15, 23, 22, 0, 0, 0, 0,
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ],
      };
    },
    ioctl_tcsets(tty, optional_actions, data) {
      return 0;
    },
    ioctl_tiocgwinsz(tty) {
      return [24, 80];
    },
  },
  default_tty1_ops: {
    put_char(tty, val) {
      if (val === null || val === 10) {
        err(UTF8ArrayToString(tty.output));
        tty.output = [];
      } else {
        if (val != 0) tty.output.push(val);
      }
    },
    fsync(tty) {
      if (tty.output && tty.output.length > 0) {
        err(UTF8ArrayToString(tty.output));
        tty.output = [];
      }
    },
  },
};
var zeroMemory = (address, size) => {
  GROWABLE_HEAP_U8().fill(0, address, address + size);
};
var alignMemory = (size, alignment) => {
  assert(alignment, 'alignment argument is required');
  return Math.ceil(size / alignment) * alignment;
};
var mmapAlloc = (size) => {
  size = alignMemory(size, 65536);
  var ptr = _emscripten_builtin_memalign(65536, size);
  if (ptr) zeroMemory(ptr, size);
  return ptr;
};
var MEMFS = {
  ops_table: null,
  mount(mount) {
    return MEMFS.createNode(null, '/', 16895, 0);
  },
  createNode(parent, name, mode, dev) {
    if (FS.isBlkdev(mode) || FS.isFIFO(mode)) {
      throw new FS.ErrnoError(63);
    }
    MEMFS.ops_table ||= {
      dir: {
        node: {
          getattr: MEMFS.node_ops.getattr,
          setattr: MEMFS.node_ops.setattr,
          lookup: MEMFS.node_ops.lookup,
          mknod: MEMFS.node_ops.mknod,
          rename: MEMFS.node_ops.rename,
          unlink: MEMFS.node_ops.unlink,
          rmdir: MEMFS.node_ops.rmdir,
          readdir: MEMFS.node_ops.readdir,
          symlink: MEMFS.node_ops.symlink,
        },
        stream: { llseek: MEMFS.stream_ops.llseek },
      },
      file: {
        node: {
          getattr: MEMFS.node_ops.getattr,
          setattr: MEMFS.node_ops.setattr,
        },
        stream: {
          llseek: MEMFS.stream_ops.llseek,
          read: MEMFS.stream_ops.read,
          write: MEMFS.stream_ops.write,
          allocate: MEMFS.stream_ops.allocate,
          mmap: MEMFS.stream_ops.mmap,
          msync: MEMFS.stream_ops.msync,
        },
      },
      link: {
        node: {
          getattr: MEMFS.node_ops.getattr,
          setattr: MEMFS.node_ops.setattr,
          readlink: MEMFS.node_ops.readlink,
        },
        stream: {},
      },
      chrdev: {
        node: {
          getattr: MEMFS.node_ops.getattr,
          setattr: MEMFS.node_ops.setattr,
        },
        stream: FS.chrdev_stream_ops,
      },
    };
    var node = FS.createNode(parent, name, mode, dev);
    if (FS.isDir(node.mode)) {
      node.node_ops = MEMFS.ops_table.dir.node;
      node.stream_ops = MEMFS.ops_table.dir.stream;
      node.contents = {};
    } else if (FS.isFile(node.mode)) {
      node.node_ops = MEMFS.ops_table.file.node;
      node.stream_ops = MEMFS.ops_table.file.stream;
      node.usedBytes = 0;
      node.contents = null;
    } else if (FS.isLink(node.mode)) {
      node.node_ops = MEMFS.ops_table.link.node;
      node.stream_ops = MEMFS.ops_table.link.stream;
    } else if (FS.isChrdev(node.mode)) {
      node.node_ops = MEMFS.ops_table.chrdev.node;
      node.stream_ops = MEMFS.ops_table.chrdev.stream;
    }
    node.atime = node.mtime = node.ctime = Date.now();
    if (parent) {
      parent.contents[name] = node;
      parent.atime = parent.mtime = parent.ctime = node.atime;
    }
    return node;
  },
  getFileDataAsTypedArray(node) {
    if (!node.contents) return new Uint8Array(0);
    if (node.contents.subarray)
      return node.contents.subarray(0, node.usedBytes);
    return new Uint8Array(node.contents);
  },
  expandFileStorage(node, newCapacity) {
    var prevCapacity = node.contents ? node.contents.length : 0;
    if (prevCapacity >= newCapacity) return;
    var CAPACITY_DOUBLING_MAX = 1024 * 1024;
    newCapacity = Math.max(
      newCapacity,
      (prevCapacity * (prevCapacity < CAPACITY_DOUBLING_MAX ? 2 : 1.125)) >>> 0
    );
    if (prevCapacity != 0) newCapacity = Math.max(newCapacity, 256);
    var oldContents = node.contents;
    node.contents = new Uint8Array(newCapacity);
    if (node.usedBytes > 0)
      node.contents.set(oldContents.subarray(0, node.usedBytes), 0);
  },
  resizeFileStorage(node, newSize) {
    if (node.usedBytes == newSize) return;
    if (newSize == 0) {
      node.contents = null;
      node.usedBytes = 0;
    } else {
      var oldContents = node.contents;
      node.contents = new Uint8Array(newSize);
      if (oldContents) {
        node.contents.set(
          oldContents.subarray(0, Math.min(newSize, node.usedBytes))
        );
      }
      node.usedBytes = newSize;
    }
  },
  node_ops: {
    getattr(node) {
      var attr = {};
      attr.dev = FS.isChrdev(node.mode) ? node.id : 1;
      attr.ino = node.id;
      attr.mode = node.mode;
      attr.nlink = 1;
      attr.uid = 0;
      attr.gid = 0;
      attr.rdev = node.rdev;
      if (FS.isDir(node.mode)) {
        attr.size = 4096;
      } else if (FS.isFile(node.mode)) {
        attr.size = node.usedBytes;
      } else if (FS.isLink(node.mode)) {
        attr.size = node.link.length;
      } else {
        attr.size = 0;
      }
      attr.atime = new Date(node.atime);
      attr.mtime = new Date(node.mtime);
      attr.ctime = new Date(node.ctime);
      attr.blksize = 4096;
      attr.blocks = Math.ceil(attr.size / attr.blksize);
      return attr;
    },
    setattr(node, attr) {
      for (const key of ['mode', 'atime', 'mtime', 'ctime']) {
        if (attr[key]) {
          node[key] = attr[key];
        }
      }
      if (attr.size !== undefined) {
        MEMFS.resizeFileStorage(node, attr.size);
      }
    },
    lookup(parent, name) {
      throw new FS.ErrnoError(44);
    },
    mknod(parent, name, mode, dev) {
      return MEMFS.createNode(parent, name, mode, dev);
    },
    rename(old_node, new_dir, new_name) {
      var new_node;
      try {
        new_node = FS.lookupNode(new_dir, new_name);
      } catch (e) {}
      if (new_node) {
        if (FS.isDir(old_node.mode)) {
          for (var i in new_node.contents) {
            throw new FS.ErrnoError(55);
          }
        }
        FS.hashRemoveNode(new_node);
      }
      delete old_node.parent.contents[old_node.name];
      new_dir.contents[new_name] = old_node;
      old_node.name = new_name;
      new_dir.ctime =
        new_dir.mtime =
        old_node.parent.ctime =
        old_node.parent.mtime =
          Date.now();
    },
    unlink(parent, name) {
      delete parent.contents[name];
      parent.ctime = parent.mtime = Date.now();
    },
    rmdir(parent, name) {
      var node = FS.lookupNode(parent, name);
      for (var i in node.contents) {
        throw new FS.ErrnoError(55);
      }
      delete parent.contents[name];
      parent.ctime = parent.mtime = Date.now();
    },
    readdir(node) {
      return ['.', '..', ...Object.keys(node.contents)];
    },
    symlink(parent, newname, oldpath) {
      var node = MEMFS.createNode(parent, newname, 511 | 40960, 0);
      node.link = oldpath;
      return node;
    },
    readlink(node) {
      if (!FS.isLink(node.mode)) {
        throw new FS.ErrnoError(28);
      }
      return node.link;
    },
  },
  stream_ops: {
    read(stream, buffer, offset, length, position) {
      var contents = stream.node.contents;
      if (position >= stream.node.usedBytes) return 0;
      var size = Math.min(stream.node.usedBytes - position, length);
      assert(size >= 0);
      if (size > 8 && contents.subarray) {
        buffer.set(contents.subarray(position, position + size), offset);
      } else {
        for (var i = 0; i < size; i++)
          buffer[offset + i] = contents[position + i];
      }
      return size;
    },
    write(stream, buffer, offset, length, position, canOwn) {
      assert(!(buffer instanceof ArrayBuffer));
      if (buffer.buffer === GROWABLE_HEAP_I8().buffer) {
        canOwn = false;
      }
      if (!length) return 0;
      var node = stream.node;
      node.mtime = node.ctime = Date.now();
      if (buffer.subarray && (!node.contents || node.contents.subarray)) {
        if (canOwn) {
          assert(
            position === 0,
            'canOwn must imply no weird position inside the file'
          );
          node.contents = buffer.subarray(offset, offset + length);
          node.usedBytes = length;
          return length;
        } else if (node.usedBytes === 0 && position === 0) {
          node.contents = buffer.slice(offset, offset + length);
          node.usedBytes = length;
          return length;
        } else if (position + length <= node.usedBytes) {
          node.contents.set(buffer.subarray(offset, offset + length), position);
          return length;
        }
      }
      MEMFS.expandFileStorage(node, position + length);
      if (node.contents.subarray && buffer.subarray) {
        node.contents.set(buffer.subarray(offset, offset + length), position);
      } else {
        for (var i = 0; i < length; i++) {
          node.contents[position + i] = buffer[offset + i];
        }
      }
      node.usedBytes = Math.max(node.usedBytes, position + length);
      return length;
    },
    llseek(stream, offset, whence) {
      var position = offset;
      if (whence === 1) {
        position += stream.position;
      } else if (whence === 2) {
        if (FS.isFile(stream.node.mode)) {
          position += stream.node.usedBytes;
        }
      }
      if (position < 0) {
        throw new FS.ErrnoError(28);
      }
      return position;
    },
    allocate(stream, offset, length) {
      MEMFS.expandFileStorage(stream.node, offset + length);
      stream.node.usedBytes = Math.max(stream.node.usedBytes, offset + length);
    },
    mmap(stream, length, position, prot, flags) {
      if (!FS.isFile(stream.node.mode)) {
        throw new FS.ErrnoError(43);
      }
      var ptr;
      var allocated;
      var contents = stream.node.contents;
      if (
        !(flags & 2) &&
        contents &&
        contents.buffer === GROWABLE_HEAP_I8().buffer
      ) {
        allocated = false;
        ptr = contents.byteOffset;
      } else {
        allocated = true;
        ptr = mmapAlloc(length);
        if (!ptr) {
          throw new FS.ErrnoError(48);
        }
        if (contents) {
          if (position > 0 || position + length < contents.length) {
            if (contents.subarray) {
              contents = contents.subarray(position, position + length);
            } else {
              contents = Array.prototype.slice.call(
                contents,
                position,
                position + length
              );
            }
          }
          GROWABLE_HEAP_I8().set(contents, ptr >>> 0);
        }
      }
      return { ptr, allocated };
    },
    msync(stream, buffer, offset, length, mmapFlags) {
      MEMFS.stream_ops.write(stream, buffer, 0, length, offset, false);
      return 0;
    },
  },
};
var asyncLoad = async (url) => {
  var arrayBuffer = await readAsync(url);
  assert(arrayBuffer, `Loading data file "${url}" failed (no arrayBuffer).`);
  return new Uint8Array(arrayBuffer);
};
var FS_createDataFile = (parent, name, fileData, canRead, canWrite, canOwn) => {
  FS.createDataFile(parent, name, fileData, canRead, canWrite, canOwn);
};
var preloadPlugins = Module['preloadPlugins'] || [];
var FS_handledByPreloadPlugin = (byteArray, fullname, finish, onerror) => {
  if (typeof Browser != 'undefined') Browser.init();
  var handled = false;
  preloadPlugins.forEach((plugin) => {
    if (handled) return;
    if (plugin['canHandle'](fullname)) {
      plugin['handle'](byteArray, fullname, finish, onerror);
      handled = true;
    }
  });
  return handled;
};
var FS_createPreloadedFile = (
  parent,
  name,
  url,
  canRead,
  canWrite,
  onload,
  onerror,
  dontCreateFile,
  canOwn,
  preFinish
) => {
  var fullname = name ? PATH_FS.resolve(PATH.join2(parent, name)) : parent;
  var dep = getUniqueRunDependency(`cp ${fullname}`);
  function processData(byteArray) {
    function finish(byteArray) {
      preFinish?.();
      if (!dontCreateFile) {
        FS_createDataFile(parent, name, byteArray, canRead, canWrite, canOwn);
      }
      onload?.();
      removeRunDependency(dep);
    }
    if (
      FS_handledByPreloadPlugin(byteArray, fullname, finish, () => {
        onerror?.();
        removeRunDependency(dep);
      })
    ) {
      return;
    }
    finish(byteArray);
  }
  addRunDependency(dep);
  if (typeof url == 'string') {
    asyncLoad(url).then(processData, onerror);
  } else {
    processData(url);
  }
};
var FS_modeStringToFlags = (str) => {
  var flagModes = {
    r: 0,
    'r+': 2,
    w: 512 | 64 | 1,
    'w+': 512 | 64 | 2,
    a: 1024 | 64 | 1,
    'a+': 1024 | 64 | 2,
  };
  var flags = flagModes[str];
  if (typeof flags == 'undefined') {
    throw new Error(`Unknown file open mode: ${str}`);
  }
  return flags;
};
var FS_getMode = (canRead, canWrite) => {
  var mode = 0;
  if (canRead) mode |= 292 | 73;
  if (canWrite) mode |= 146;
  return mode;
};
var strError = (errno) => UTF8ToString(_strerror(errno));
var ERRNO_CODES = {
  EPERM: 63,
  ENOENT: 44,
  ESRCH: 71,
  EINTR: 27,
  EIO: 29,
  ENXIO: 60,
  E2BIG: 1,
  ENOEXEC: 45,
  EBADF: 8,
  ECHILD: 12,
  EAGAIN: 6,
  EWOULDBLOCK: 6,
  ENOMEM: 48,
  EACCES: 2,
  EFAULT: 21,
  ENOTBLK: 105,
  EBUSY: 10,
  EEXIST: 20,
  EXDEV: 75,
  ENODEV: 43,
  ENOTDIR: 54,
  EISDIR: 31,
  EINVAL: 28,
  ENFILE: 41,
  EMFILE: 33,
  ENOTTY: 59,
  ETXTBSY: 74,
  EFBIG: 22,
  ENOSPC: 51,
  ESPIPE: 70,
  EROFS: 69,
  EMLINK: 34,
  EPIPE: 64,
  EDOM: 18,
  ERANGE: 68,
  ENOMSG: 49,
  EIDRM: 24,
  ECHRNG: 106,
  EL2NSYNC: 156,
  EL3HLT: 107,
  EL3RST: 108,
  ELNRNG: 109,
  EUNATCH: 110,
  ENOCSI: 111,
  EL2HLT: 112,
  EDEADLK: 16,
  ENOLCK: 46,
  EBADE: 113,
  EBADR: 114,
  EXFULL: 115,
  ENOANO: 104,
  EBADRQC: 103,
  EBADSLT: 102,
  EDEADLOCK: 16,
  EBFONT: 101,
  ENOSTR: 100,
  ENODATA: 116,
  ETIME: 117,
  ENOSR: 118,
  ENONET: 119,
  ENOPKG: 120,
  EREMOTE: 121,
  ENOLINK: 47,
  EADV: 122,
  ESRMNT: 123,
  ECOMM: 124,
  EPROTO: 65,
  EMULTIHOP: 36,
  EDOTDOT: 125,
  EBADMSG: 9,
  ENOTUNIQ: 126,
  EBADFD: 127,
  EREMCHG: 128,
  ELIBACC: 129,
  ELIBBAD: 130,
  ELIBSCN: 131,
  ELIBMAX: 132,
  ELIBEXEC: 133,
  ENOSYS: 52,
  ENOTEMPTY: 55,
  ENAMETOOLONG: 37,
  ELOOP: 32,
  EOPNOTSUPP: 138,
  EPFNOSUPPORT: 139,
  ECONNRESET: 15,
  ENOBUFS: 42,
  EAFNOSUPPORT: 5,
  EPROTOTYPE: 67,
  ENOTSOCK: 57,
  ENOPROTOOPT: 50,
  ESHUTDOWN: 140,
  ECONNREFUSED: 14,
  EADDRINUSE: 3,
  ECONNABORTED: 13,
  ENETUNREACH: 40,
  ENETDOWN: 38,
  ETIMEDOUT: 73,
  EHOSTDOWN: 142,
  EHOSTUNREACH: 23,
  EINPROGRESS: 26,
  EALREADY: 7,
  EDESTADDRREQ: 17,
  EMSGSIZE: 35,
  EPROTONOSUPPORT: 66,
  ESOCKTNOSUPPORT: 137,
  EADDRNOTAVAIL: 4,
  ENETRESET: 39,
  EISCONN: 30,
  ENOTCONN: 53,
  ETOOMANYREFS: 141,
  EUSERS: 136,
  EDQUOT: 19,
  ESTALE: 72,
  ENOTSUP: 138,
  ENOMEDIUM: 148,
  EILSEQ: 25,
  EOVERFLOW: 61,
  ECANCELED: 11,
  ENOTRECOVERABLE: 56,
  EOWNERDEAD: 62,
  ESTRPIPE: 135,
};
var FS = {
  root: null,
  mounts: [],
  devices: {},
  streams: [],
  nextInode: 1,
  nameTable: null,
  currentPath: '/',
  initialized: false,
  ignorePermissions: true,
  ErrnoError: class extends Error {
    name = 'ErrnoError';
    constructor(errno) {
      super(runtimeInitialized ? strError(errno) : '');
      this.errno = errno;
      for (var key in ERRNO_CODES) {
        if (ERRNO_CODES[key] === errno) {
          this.code = key;
          break;
        }
      }
    }
  },
  filesystems: null,
  syncFSRequests: 0,
  readFiles: {},
  FSStream: class {
    shared = {};
    get object() {
      return this.node;
    }
    set object(val) {
      this.node = val;
    }
    get isRead() {
      return (this.flags & 2097155) !== 1;
    }
    get isWrite() {
      return (this.flags & 2097155) !== 0;
    }
    get isAppend() {
      return this.flags & 1024;
    }
    get flags() {
      return this.shared.flags;
    }
    set flags(val) {
      this.shared.flags = val;
    }
    get position() {
      return this.shared.position;
    }
    set position(val) {
      this.shared.position = val;
    }
  },
  FSNode: class {
    node_ops = {};
    stream_ops = {};
    readMode = 292 | 73;
    writeMode = 146;
    mounted = null;
    constructor(parent, name, mode, rdev) {
      if (!parent) {
        parent = this;
      }
      this.parent = parent;
      this.mount = parent.mount;
      this.id = FS.nextInode++;
      this.name = name;
      this.mode = mode;
      this.rdev = rdev;
      this.atime = this.mtime = this.ctime = Date.now();
    }
    get read() {
      return (this.mode & this.readMode) === this.readMode;
    }
    set read(val) {
      val ? (this.mode |= this.readMode) : (this.mode &= ~this.readMode);
    }
    get write() {
      return (this.mode & this.writeMode) === this.writeMode;
    }
    set write(val) {
      val ? (this.mode |= this.writeMode) : (this.mode &= ~this.writeMode);
    }
    get isFolder() {
      return FS.isDir(this.mode);
    }
    get isDevice() {
      return FS.isChrdev(this.mode);
    }
  },
  lookupPath(path, opts = {}) {
    if (!path) return { path: '', node: null };
    opts.follow_mount ??= true;
    if (!PATH.isAbs(path)) {
      path = FS.cwd() + '/' + path;
    }
    linkloop: for (var nlinks = 0; nlinks < 40; nlinks++) {
      var parts = path.split('/').filter((p) => !!p && p !== '.');
      var current = FS.root;
      var current_path = '/';
      for (var i = 0; i < parts.length; i++) {
        var islast = i === parts.length - 1;
        if (islast && opts.parent) {
          break;
        }
        if (parts[i] === '..') {
          current_path = PATH.dirname(current_path);
          current = current.parent;
          continue;
        }
        current_path = PATH.join2(current_path, parts[i]);
        try {
          current = FS.lookupNode(current, parts[i]);
        } catch (e) {
          if (e?.errno === 44 && islast && opts.noent_okay) {
            return { path: current_path };
          }
          throw e;
        }
        if (FS.isMountpoint(current) && (!islast || opts.follow_mount)) {
          current = current.mounted.root;
        }
        if (FS.isLink(current.mode) && (!islast || opts.follow)) {
          if (!current.node_ops.readlink) {
            throw new FS.ErrnoError(52);
          }
          var link = current.node_ops.readlink(current);
          if (!PATH.isAbs(link)) {
            link = PATH.dirname(current_path) + '/' + link;
          }
          path = link + '/' + parts.slice(i + 1).join('/');
          continue linkloop;
        }
      }
      return { path: current_path, node: current };
    }
    throw new FS.ErrnoError(32);
  },
  getPath(node) {
    var path;
    while (true) {
      if (FS.isRoot(node)) {
        var mount = node.mount.mountpoint;
        if (!path) return mount;
        return mount[mount.length - 1] !== '/'
          ? `${mount}/${path}`
          : mount + path;
      }
      path = path ? `${node.name}/${path}` : node.name;
      node = node.parent;
    }
  },
  hashName(parentid, name) {
    var hash = 0;
    for (var i = 0; i < name.length; i++) {
      hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
    }
    return ((parentid + hash) >>> 0) % FS.nameTable.length;
  },
  hashAddNode(node) {
    var hash = FS.hashName(node.parent.id, node.name);
    node.name_next = FS.nameTable[hash];
    FS.nameTable[hash] = node;
  },
  hashRemoveNode(node) {
    var hash = FS.hashName(node.parent.id, node.name);
    if (FS.nameTable[hash] === node) {
      FS.nameTable[hash] = node.name_next;
    } else {
      var current = FS.nameTable[hash];
      while (current) {
        if (current.name_next === node) {
          current.name_next = node.name_next;
          break;
        }
        current = current.name_next;
      }
    }
  },
  lookupNode(parent, name) {
    var errCode = FS.mayLookup(parent);
    if (errCode) {
      throw new FS.ErrnoError(errCode);
    }
    var hash = FS.hashName(parent.id, name);
    for (var node = FS.nameTable[hash]; node; node = node.name_next) {
      var nodeName = node.name;
      if (node.parent.id === parent.id && nodeName === name) {
        return node;
      }
    }
    return FS.lookup(parent, name);
  },
  createNode(parent, name, mode, rdev) {
    assert(typeof parent == 'object');
    var node = new FS.FSNode(parent, name, mode, rdev);
    FS.hashAddNode(node);
    return node;
  },
  destroyNode(node) {
    FS.hashRemoveNode(node);
  },
  isRoot(node) {
    return node === node.parent;
  },
  isMountpoint(node) {
    return !!node.mounted;
  },
  isFile(mode) {
    return (mode & 61440) === 32768;
  },
  isDir(mode) {
    return (mode & 61440) === 16384;
  },
  isLink(mode) {
    return (mode & 61440) === 40960;
  },
  isChrdev(mode) {
    return (mode & 61440) === 8192;
  },
  isBlkdev(mode) {
    return (mode & 61440) === 24576;
  },
  isFIFO(mode) {
    return (mode & 61440) === 4096;
  },
  isSocket(mode) {
    return (mode & 49152) === 49152;
  },
  flagsToPermissionString(flag) {
    var perms = ['r', 'w', 'rw'][flag & 3];
    if (flag & 512) {
      perms += 'w';
    }
    return perms;
  },
  nodePermissions(node, perms) {
    if (FS.ignorePermissions) {
      return 0;
    }
    if (perms.includes('r') && !(node.mode & 292)) {
      return 2;
    } else if (perms.includes('w') && !(node.mode & 146)) {
      return 2;
    } else if (perms.includes('x') && !(node.mode & 73)) {
      return 2;
    }
    return 0;
  },
  mayLookup(dir) {
    if (!FS.isDir(dir.mode)) return 54;
    var errCode = FS.nodePermissions(dir, 'x');
    if (errCode) return errCode;
    if (!dir.node_ops.lookup) return 2;
    return 0;
  },
  mayCreate(dir, name) {
    if (!FS.isDir(dir.mode)) {
      return 54;
    }
    try {
      var node = FS.lookupNode(dir, name);
      return 20;
    } catch (e) {}
    return FS.nodePermissions(dir, 'wx');
  },
  mayDelete(dir, name, isdir) {
    var node;
    try {
      node = FS.lookupNode(dir, name);
    } catch (e) {
      return e.errno;
    }
    var errCode = FS.nodePermissions(dir, 'wx');
    if (errCode) {
      return errCode;
    }
    if (isdir) {
      if (!FS.isDir(node.mode)) {
        return 54;
      }
      if (FS.isRoot(node) || FS.getPath(node) === FS.cwd()) {
        return 10;
      }
    } else {
      if (FS.isDir(node.mode)) {
        return 31;
      }
    }
    return 0;
  },
  mayOpen(node, flags) {
    if (!node) {
      return 44;
    }
    if (FS.isLink(node.mode)) {
      return 32;
    } else if (FS.isDir(node.mode)) {
      if (FS.flagsToPermissionString(flags) !== 'r' || flags & 512) {
        return 31;
      }
    }
    return FS.nodePermissions(node, FS.flagsToPermissionString(flags));
  },
  MAX_OPEN_FDS: 4096,
  nextfd() {
    for (var fd = 0; fd <= FS.MAX_OPEN_FDS; fd++) {
      if (!FS.streams[fd]) {
        return fd;
      }
    }
    throw new FS.ErrnoError(33);
  },
  getStreamChecked(fd) {
    var stream = FS.getStream(fd);
    if (!stream) {
      throw new FS.ErrnoError(8);
    }
    return stream;
  },
  getStream: (fd) => FS.streams[fd],
  createStream(stream, fd = -1) {
    assert(fd >= -1);
    stream = Object.assign(new FS.FSStream(), stream);
    if (fd == -1) {
      fd = FS.nextfd();
    }
    stream.fd = fd;
    FS.streams[fd] = stream;
    return stream;
  },
  closeStream(fd) {
    FS.streams[fd] = null;
  },
  dupStream(origStream, fd = -1) {
    var stream = FS.createStream(origStream, fd);
    stream.stream_ops?.dup?.(stream);
    return stream;
  },
  chrdev_stream_ops: {
    open(stream) {
      var device = FS.getDevice(stream.node.rdev);
      stream.stream_ops = device.stream_ops;
      stream.stream_ops.open?.(stream);
    },
    llseek() {
      throw new FS.ErrnoError(70);
    },
  },
  major: (dev) => dev >> 8,
  minor: (dev) => dev & 255,
  makedev: (ma, mi) => (ma << 8) | mi,
  registerDevice(dev, ops) {
    FS.devices[dev] = { stream_ops: ops };
  },
  getDevice: (dev) => FS.devices[dev],
  getMounts(mount) {
    var mounts = [];
    var check = [mount];
    while (check.length) {
      var m = check.pop();
      mounts.push(m);
      check.push(...m.mounts);
    }
    return mounts;
  },
  syncfs(populate, callback) {
    if (typeof populate == 'function') {
      callback = populate;
      populate = false;
    }
    FS.syncFSRequests++;
    if (FS.syncFSRequests > 1) {
      err(
        `warning: ${FS.syncFSRequests} FS.syncfs operations in flight at once, probably just doing extra work`
      );
    }
    var mounts = FS.getMounts(FS.root.mount);
    var completed = 0;
    function doCallback(errCode) {
      assert(FS.syncFSRequests > 0);
      FS.syncFSRequests--;
      return callback(errCode);
    }
    function done(errCode) {
      if (errCode) {
        if (!done.errored) {
          done.errored = true;
          return doCallback(errCode);
        }
        return;
      }
      if (++completed >= mounts.length) {
        doCallback(null);
      }
    }
    mounts.forEach((mount) => {
      if (!mount.type.syncfs) {
        return done(null);
      }
      mount.type.syncfs(mount, populate, done);
    });
  },
  mount(type, opts, mountpoint) {
    if (typeof type == 'string') {
      throw type;
    }
    var root = mountpoint === '/';
    var pseudo = !mountpoint;
    var node;
    if (root && FS.root) {
      throw new FS.ErrnoError(10);
    } else if (!root && !pseudo) {
      var lookup = FS.lookupPath(mountpoint, { follow_mount: false });
      mountpoint = lookup.path;
      node = lookup.node;
      if (FS.isMountpoint(node)) {
        throw new FS.ErrnoError(10);
      }
      if (!FS.isDir(node.mode)) {
        throw new FS.ErrnoError(54);
      }
    }
    var mount = { type, opts, mountpoint, mounts: [] };
    var mountRoot = type.mount(mount);
    mountRoot.mount = mount;
    mount.root = mountRoot;
    if (root) {
      FS.root = mountRoot;
    } else if (node) {
      node.mounted = mount;
      if (node.mount) {
        node.mount.mounts.push(mount);
      }
    }
    return mountRoot;
  },
  unmount(mountpoint) {
    var lookup = FS.lookupPath(mountpoint, { follow_mount: false });
    if (!FS.isMountpoint(lookup.node)) {
      throw new FS.ErrnoError(28);
    }
    var node = lookup.node;
    var mount = node.mounted;
    var mounts = FS.getMounts(mount);
    Object.keys(FS.nameTable).forEach((hash) => {
      var current = FS.nameTable[hash];
      while (current) {
        var next = current.name_next;
        if (mounts.includes(current.mount)) {
          FS.destroyNode(current);
        }
        current = next;
      }
    });
    node.mounted = null;
    var idx = node.mount.mounts.indexOf(mount);
    assert(idx !== -1);
    node.mount.mounts.splice(idx, 1);
  },
  lookup(parent, name) {
    return parent.node_ops.lookup(parent, name);
  },
  mknod(path, mode, dev) {
    var lookup = FS.lookupPath(path, { parent: true });
    var parent = lookup.node;
    var name = PATH.basename(path);
    if (!name || name === '.' || name === '..') {
      throw new FS.ErrnoError(28);
    }
    var errCode = FS.mayCreate(parent, name);
    if (errCode) {
      throw new FS.ErrnoError(errCode);
    }
    if (!parent.node_ops.mknod) {
      throw new FS.ErrnoError(63);
    }
    return parent.node_ops.mknod(parent, name, mode, dev);
  },
  statfs(path) {
    var rtn = {
      bsize: 4096,
      frsize: 4096,
      blocks: 1e6,
      bfree: 5e5,
      bavail: 5e5,
      files: FS.nextInode,
      ffree: FS.nextInode - 1,
      fsid: 42,
      flags: 2,
      namelen: 255,
    };
    var parent = FS.lookupPath(path, { follow: true }).node;
    if (parent?.node_ops.statfs) {
      Object.assign(rtn, parent.node_ops.statfs(parent.mount.opts.root));
    }
    return rtn;
  },
  create(path, mode = 438) {
    mode &= 4095;
    mode |= 32768;
    return FS.mknod(path, mode, 0);
  },
  mkdir(path, mode = 511) {
    mode &= 511 | 512;
    mode |= 16384;
    return FS.mknod(path, mode, 0);
  },
  mkdirTree(path, mode) {
    var dirs = path.split('/');
    var d = '';
    for (var i = 0; i < dirs.length; ++i) {
      if (!dirs[i]) continue;
      d += '/' + dirs[i];
      try {
        FS.mkdir(d, mode);
      } catch (e) {
        if (e.errno != 20) throw e;
      }
    }
  },
  mkdev(path, mode, dev) {
    if (typeof dev == 'undefined') {
      dev = mode;
      mode = 438;
    }
    mode |= 8192;
    return FS.mknod(path, mode, dev);
  },
  symlink(oldpath, newpath) {
    if (!PATH_FS.resolve(oldpath)) {
      throw new FS.ErrnoError(44);
    }
    var lookup = FS.lookupPath(newpath, { parent: true });
    var parent = lookup.node;
    if (!parent) {
      throw new FS.ErrnoError(44);
    }
    var newname = PATH.basename(newpath);
    var errCode = FS.mayCreate(parent, newname);
    if (errCode) {
      throw new FS.ErrnoError(errCode);
    }
    if (!parent.node_ops.symlink) {
      throw new FS.ErrnoError(63);
    }
    return parent.node_ops.symlink(parent, newname, oldpath);
  },
  rename(old_path, new_path) {
    var old_dirname = PATH.dirname(old_path);
    var new_dirname = PATH.dirname(new_path);
    var old_name = PATH.basename(old_path);
    var new_name = PATH.basename(new_path);
    var lookup, old_dir, new_dir;
    lookup = FS.lookupPath(old_path, { parent: true });
    old_dir = lookup.node;
    lookup = FS.lookupPath(new_path, { parent: true });
    new_dir = lookup.node;
    if (!old_dir || !new_dir) throw new FS.ErrnoError(44);
    if (old_dir.mount !== new_dir.mount) {
      throw new FS.ErrnoError(75);
    }
    var old_node = FS.lookupNode(old_dir, old_name);
    var relative = PATH_FS.relative(old_path, new_dirname);
    if (relative.charAt(0) !== '.') {
      throw new FS.ErrnoError(28);
    }
    relative = PATH_FS.relative(new_path, old_dirname);
    if (relative.charAt(0) !== '.') {
      throw new FS.ErrnoError(55);
    }
    var new_node;
    try {
      new_node = FS.lookupNode(new_dir, new_name);
    } catch (e) {}
    if (old_node === new_node) {
      return;
    }
    var isdir = FS.isDir(old_node.mode);
    var errCode = FS.mayDelete(old_dir, old_name, isdir);
    if (errCode) {
      throw new FS.ErrnoError(errCode);
    }
    errCode = new_node
      ? FS.mayDelete(new_dir, new_name, isdir)
      : FS.mayCreate(new_dir, new_name);
    if (errCode) {
      throw new FS.ErrnoError(errCode);
    }
    if (!old_dir.node_ops.rename) {
      throw new FS.ErrnoError(63);
    }
    if (FS.isMountpoint(old_node) || (new_node && FS.isMountpoint(new_node))) {
      throw new FS.ErrnoError(10);
    }
    if (new_dir !== old_dir) {
      errCode = FS.nodePermissions(old_dir, 'w');
      if (errCode) {
        throw new FS.ErrnoError(errCode);
      }
    }
    FS.hashRemoveNode(old_node);
    try {
      old_dir.node_ops.rename(old_node, new_dir, new_name);
      old_node.parent = new_dir;
    } catch (e) {
      throw e;
    } finally {
      FS.hashAddNode(old_node);
    }
  },
  rmdir(path) {
    var lookup = FS.lookupPath(path, { parent: true });
    var parent = lookup.node;
    var name = PATH.basename(path);
    var node = FS.lookupNode(parent, name);
    var errCode = FS.mayDelete(parent, name, true);
    if (errCode) {
      throw new FS.ErrnoError(errCode);
    }
    if (!parent.node_ops.rmdir) {
      throw new FS.ErrnoError(63);
    }
    if (FS.isMountpoint(node)) {
      throw new FS.ErrnoError(10);
    }
    parent.node_ops.rmdir(parent, name);
    FS.destroyNode(node);
  },
  readdir(path) {
    var lookup = FS.lookupPath(path, { follow: true });
    var node = lookup.node;
    if (!node.node_ops.readdir) {
      throw new FS.ErrnoError(54);
    }
    return node.node_ops.readdir(node);
  },
  unlink(path) {
    var lookup = FS.lookupPath(path, { parent: true });
    var parent = lookup.node;
    if (!parent) {
      throw new FS.ErrnoError(44);
    }
    var name = PATH.basename(path);
    var node = FS.lookupNode(parent, name);
    var errCode = FS.mayDelete(parent, name, false);
    if (errCode) {
      throw new FS.ErrnoError(errCode);
    }
    if (!parent.node_ops.unlink) {
      throw new FS.ErrnoError(63);
    }
    if (FS.isMountpoint(node)) {
      throw new FS.ErrnoError(10);
    }
    parent.node_ops.unlink(parent, name);
    FS.destroyNode(node);
  },
  readlink(path) {
    var lookup = FS.lookupPath(path);
    var link = lookup.node;
    if (!link) {
      throw new FS.ErrnoError(44);
    }
    if (!link.node_ops.readlink) {
      throw new FS.ErrnoError(28);
    }
    return link.node_ops.readlink(link);
  },
  stat(path, dontFollow) {
    var lookup = FS.lookupPath(path, { follow: !dontFollow });
    var node = lookup.node;
    if (!node) {
      throw new FS.ErrnoError(44);
    }
    if (!node.node_ops.getattr) {
      throw new FS.ErrnoError(63);
    }
    return node.node_ops.getattr(node);
  },
  lstat(path) {
    return FS.stat(path, true);
  },
  chmod(path, mode, dontFollow) {
    var node;
    if (typeof path == 'string') {
      var lookup = FS.lookupPath(path, { follow: !dontFollow });
      node = lookup.node;
    } else {
      node = path;
    }
    if (!node.node_ops.setattr) {
      throw new FS.ErrnoError(63);
    }
    node.node_ops.setattr(node, {
      mode: (mode & 4095) | (node.mode & ~4095),
      ctime: Date.now(),
    });
  },
  lchmod(path, mode) {
    FS.chmod(path, mode, true);
  },
  fchmod(fd, mode) {
    var stream = FS.getStreamChecked(fd);
    FS.chmod(stream.node, mode);
  },
  chown(path, uid, gid, dontFollow) {
    var node;
    if (typeof path == 'string') {
      var lookup = FS.lookupPath(path, { follow: !dontFollow });
      node = lookup.node;
    } else {
      node = path;
    }
    if (!node.node_ops.setattr) {
      throw new FS.ErrnoError(63);
    }
    node.node_ops.setattr(node, { timestamp: Date.now() });
  },
  lchown(path, uid, gid) {
    FS.chown(path, uid, gid, true);
  },
  fchown(fd, uid, gid) {
    var stream = FS.getStreamChecked(fd);
    FS.chown(stream.node, uid, gid);
  },
  truncate(path, len) {
    if (len < 0) {
      throw new FS.ErrnoError(28);
    }
    var node;
    if (typeof path == 'string') {
      var lookup = FS.lookupPath(path, { follow: true });
      node = lookup.node;
    } else {
      node = path;
    }
    if (!node.node_ops.setattr) {
      throw new FS.ErrnoError(63);
    }
    if (FS.isDir(node.mode)) {
      throw new FS.ErrnoError(31);
    }
    if (!FS.isFile(node.mode)) {
      throw new FS.ErrnoError(28);
    }
    var errCode = FS.nodePermissions(node, 'w');
    if (errCode) {
      throw new FS.ErrnoError(errCode);
    }
    node.node_ops.setattr(node, { size: len, timestamp: Date.now() });
  },
  ftruncate(fd, len) {
    var stream = FS.getStreamChecked(fd);
    if ((stream.flags & 2097155) === 0) {
      throw new FS.ErrnoError(28);
    }
    FS.truncate(stream.node, len);
  },
  utime(path, atime, mtime) {
    var lookup = FS.lookupPath(path, { follow: true });
    var node = lookup.node;
    node.node_ops.setattr(node, { atime, mtime });
  },
  open(path, flags, mode = 438) {
    if (path === '') {
      throw new FS.ErrnoError(44);
    }
    flags = typeof flags == 'string' ? FS_modeStringToFlags(flags) : flags;
    if (flags & 64) {
      mode = (mode & 4095) | 32768;
    } else {
      mode = 0;
    }
    var node;
    if (typeof path == 'object') {
      node = path;
    } else {
      var lookup = FS.lookupPath(path, {
        follow: !(flags & 131072),
        noent_okay: true,
      });
      node = lookup.node;
      path = lookup.path;
    }
    var created = false;
    if (flags & 64) {
      if (node) {
        if (flags & 128) {
          throw new FS.ErrnoError(20);
        }
      } else {
        node = FS.mknod(path, mode, 0);
        created = true;
      }
    }
    if (!node) {
      throw new FS.ErrnoError(44);
    }
    if (FS.isChrdev(node.mode)) {
      flags &= ~512;
    }
    if (flags & 65536 && !FS.isDir(node.mode)) {
      throw new FS.ErrnoError(54);
    }
    if (!created) {
      var errCode = FS.mayOpen(node, flags);
      if (errCode) {
        throw new FS.ErrnoError(errCode);
      }
    }
    if (flags & 512 && !created) {
      FS.truncate(node, 0);
    }
    flags &= ~(128 | 512 | 131072);
    var stream = FS.createStream({
      node,
      path: FS.getPath(node),
      flags,
      seekable: true,
      position: 0,
      stream_ops: node.stream_ops,
      ungotten: [],
      error: false,
    });
    if (stream.stream_ops.open) {
      stream.stream_ops.open(stream);
    }
    if (Module['logReadFiles'] && !(flags & 1)) {
      if (!(path in FS.readFiles)) {
        FS.readFiles[path] = 1;
      }
    }
    return stream;
  },
  close(stream) {
    if (FS.isClosed(stream)) {
      throw new FS.ErrnoError(8);
    }
    if (stream.getdents) stream.getdents = null;
    try {
      if (stream.stream_ops.close) {
        stream.stream_ops.close(stream);
      }
    } catch (e) {
      throw e;
    } finally {
      FS.closeStream(stream.fd);
    }
    stream.fd = null;
  },
  isClosed(stream) {
    return stream.fd === null;
  },
  llseek(stream, offset, whence) {
    if (FS.isClosed(stream)) {
      throw new FS.ErrnoError(8);
    }
    if (!stream.seekable || !stream.stream_ops.llseek) {
      throw new FS.ErrnoError(70);
    }
    if (whence != 0 && whence != 1 && whence != 2) {
      throw new FS.ErrnoError(28);
    }
    stream.position = stream.stream_ops.llseek(stream, offset, whence);
    stream.ungotten = [];
    return stream.position;
  },
  read(stream, buffer, offset, length, position) {
    assert(offset >= 0);
    if (length < 0 || position < 0) {
      throw new FS.ErrnoError(28);
    }
    if (FS.isClosed(stream)) {
      throw new FS.ErrnoError(8);
    }
    if ((stream.flags & 2097155) === 1) {
      throw new FS.ErrnoError(8);
    }
    if (FS.isDir(stream.node.mode)) {
      throw new FS.ErrnoError(31);
    }
    if (!stream.stream_ops.read) {
      throw new FS.ErrnoError(28);
    }
    var seeking = typeof position != 'undefined';
    if (!seeking) {
      position = stream.position;
    } else if (!stream.seekable) {
      throw new FS.ErrnoError(70);
    }
    var bytesRead = stream.stream_ops.read(
      stream,
      buffer,
      offset,
      length,
      position
    );
    if (!seeking) stream.position += bytesRead;
    return bytesRead;
  },
  write(stream, buffer, offset, length, position, canOwn) {
    assert(offset >= 0);
    if (length < 0 || position < 0) {
      throw new FS.ErrnoError(28);
    }
    if (FS.isClosed(stream)) {
      throw new FS.ErrnoError(8);
    }
    if ((stream.flags & 2097155) === 0) {
      throw new FS.ErrnoError(8);
    }
    if (FS.isDir(stream.node.mode)) {
      throw new FS.ErrnoError(31);
    }
    if (!stream.stream_ops.write) {
      throw new FS.ErrnoError(28);
    }
    if (stream.seekable && stream.flags & 1024) {
      FS.llseek(stream, 0, 2);
    }
    var seeking = typeof position != 'undefined';
    if (!seeking) {
      position = stream.position;
    } else if (!stream.seekable) {
      throw new FS.ErrnoError(70);
    }
    var bytesWritten = stream.stream_ops.write(
      stream,
      buffer,
      offset,
      length,
      position,
      canOwn
    );
    if (!seeking) stream.position += bytesWritten;
    return bytesWritten;
  },
  allocate(stream, offset, length) {
    if (FS.isClosed(stream)) {
      throw new FS.ErrnoError(8);
    }
    if (offset < 0 || length <= 0) {
      throw new FS.ErrnoError(28);
    }
    if ((stream.flags & 2097155) === 0) {
      throw new FS.ErrnoError(8);
    }
    if (!FS.isFile(stream.node.mode) && !FS.isDir(stream.node.mode)) {
      throw new FS.ErrnoError(43);
    }
    if (!stream.stream_ops.allocate) {
      throw new FS.ErrnoError(138);
    }
    stream.stream_ops.allocate(stream, offset, length);
  },
  mmap(stream, length, position, prot, flags) {
    if (
      (prot & 2) !== 0 &&
      (flags & 2) === 0 &&
      (stream.flags & 2097155) !== 2
    ) {
      throw new FS.ErrnoError(2);
    }
    if ((stream.flags & 2097155) === 1) {
      throw new FS.ErrnoError(2);
    }
    if (!stream.stream_ops.mmap) {
      throw new FS.ErrnoError(43);
    }
    if (!length) {
      throw new FS.ErrnoError(28);
    }
    return stream.stream_ops.mmap(stream, length, position, prot, flags);
  },
  msync(stream, buffer, offset, length, mmapFlags) {
    assert(offset >= 0);
    if (!stream.stream_ops.msync) {
      return 0;
    }
    return stream.stream_ops.msync(stream, buffer, offset, length, mmapFlags);
  },
  ioctl(stream, cmd, arg) {
    if (!stream.stream_ops.ioctl) {
      throw new FS.ErrnoError(59);
    }
    return stream.stream_ops.ioctl(stream, cmd, arg);
  },
  readFile(path, opts = {}) {
    opts.flags = opts.flags || 0;
    opts.encoding = opts.encoding || 'binary';
    if (opts.encoding !== 'utf8' && opts.encoding !== 'binary') {
      throw new Error(`Invalid encoding type "${opts.encoding}"`);
    }
    var ret;
    var stream = FS.open(path, opts.flags);
    var stat = FS.stat(path);
    var length = stat.size;
    var buf = new Uint8Array(length);
    FS.read(stream, buf, 0, length, 0);
    if (opts.encoding === 'utf8') {
      ret = UTF8ArrayToString(buf);
    } else if (opts.encoding === 'binary') {
      ret = buf;
    }
    FS.close(stream);
    return ret;
  },
  writeFile(path, data, opts = {}) {
    opts.flags = opts.flags || 577;
    var stream = FS.open(path, opts.flags, opts.mode);
    if (typeof data == 'string') {
      var buf = new Uint8Array(lengthBytesUTF8(data) + 1);
      var actualNumBytes = stringToUTF8Array(data, buf, 0, buf.length);
      FS.write(stream, buf, 0, actualNumBytes, undefined, opts.canOwn);
    } else if (ArrayBuffer.isView(data)) {
      FS.write(stream, data, 0, data.byteLength, undefined, opts.canOwn);
    } else {
      throw new Error('Unsupported data type');
    }
    FS.close(stream);
  },
  cwd: () => FS.currentPath,
  chdir(path) {
    var lookup = FS.lookupPath(path, { follow: true });
    if (lookup.node === null) {
      throw new FS.ErrnoError(44);
    }
    if (!FS.isDir(lookup.node.mode)) {
      throw new FS.ErrnoError(54);
    }
    var errCode = FS.nodePermissions(lookup.node, 'x');
    if (errCode) {
      throw new FS.ErrnoError(errCode);
    }
    FS.currentPath = lookup.path;
  },
  createDefaultDirectories() {
    FS.mkdir('/tmp');
    FS.mkdir('/home');
    FS.mkdir('/home/web_user');
  },
  createDefaultDevices() {
    FS.mkdir('/dev');
    FS.registerDevice(FS.makedev(1, 3), {
      read: () => 0,
      write: (stream, buffer, offset, length, pos) => length,
      llseek: () => 0,
    });
    FS.mkdev('/dev/null', FS.makedev(1, 3));
    TTY.register(FS.makedev(5, 0), TTY.default_tty_ops);
    TTY.register(FS.makedev(6, 0), TTY.default_tty1_ops);
    FS.mkdev('/dev/tty', FS.makedev(5, 0));
    FS.mkdev('/dev/tty1', FS.makedev(6, 0));
    var randomBuffer = new Uint8Array(1024),
      randomLeft = 0;
    var randomByte = () => {
      if (randomLeft === 0) {
        randomLeft = randomFill(randomBuffer).byteLength;
      }
      return randomBuffer[--randomLeft];
    };
    FS.createDevice('/dev', 'random', randomByte);
    FS.createDevice('/dev', 'urandom', randomByte);
    FS.mkdir('/dev/shm');
    FS.mkdir('/dev/shm/tmp');
  },
  createSpecialDirectories() {
    FS.mkdir('/proc');
    var proc_self = FS.mkdir('/proc/self');
    FS.mkdir('/proc/self/fd');
    FS.mount(
      {
        mount() {
          var node = FS.createNode(proc_self, 'fd', 16895, 73);
          node.stream_ops = { llseek: MEMFS.stream_ops.llseek };
          node.node_ops = {
            lookup(parent, name) {
              var fd = +name;
              var stream = FS.getStreamChecked(fd);
              var ret = {
                parent: null,
                mount: { mountpoint: 'fake' },
                node_ops: { readlink: () => stream.path },
                id: fd + 1,
              };
              ret.parent = ret;
              return ret;
            },
            readdir() {
              return Array.from(FS.streams.entries())
                .filter(([k, v]) => v)
                .map(([k, v]) => k.toString());
            },
          };
          return node;
        },
      },
      {},
      '/proc/self/fd'
    );
  },
  createStandardStreams(input, output, error) {
    if (input) {
      FS.createDevice('/dev', 'stdin', input);
    } else {
      FS.symlink('/dev/tty', '/dev/stdin');
    }
    if (output) {
      FS.createDevice('/dev', 'stdout', null, output);
    } else {
      FS.symlink('/dev/tty', '/dev/stdout');
    }
    if (error) {
      FS.createDevice('/dev', 'stderr', null, error);
    } else {
      FS.symlink('/dev/tty1', '/dev/stderr');
    }
    var stdin = FS.open('/dev/stdin', 0);
    var stdout = FS.open('/dev/stdout', 1);
    var stderr = FS.open('/dev/stderr', 1);
    assert(stdin.fd === 0, `invalid handle for stdin (${stdin.fd})`);
    assert(stdout.fd === 1, `invalid handle for stdout (${stdout.fd})`);
    assert(stderr.fd === 2, `invalid handle for stderr (${stderr.fd})`);
  },
  staticInit() {
    FS.nameTable = new Array(4096);
    FS.mount(MEMFS, {}, '/');
    FS.createDefaultDirectories();
    FS.createDefaultDevices();
    FS.createSpecialDirectories();
    FS.filesystems = { MEMFS };
  },
  init(input, output, error) {
    assert(
      !FS.initialized,
      'FS.init was previously called. If you want to initialize later with custom parameters, remove any earlier calls (note that one is automatically added to the generated code)'
    );
    FS.initialized = true;
    input ??= Module['stdin'];
    output ??= Module['stdout'];
    error ??= Module['stderr'];
    FS.createStandardStreams(input, output, error);
  },
  quit() {
    FS.initialized = false;
    _fflush(0);
    for (var i = 0; i < FS.streams.length; i++) {
      var stream = FS.streams[i];
      if (!stream) {
        continue;
      }
      FS.close(stream);
    }
  },
  findObject(path, dontResolveLastLink) {
    var ret = FS.analyzePath(path, dontResolveLastLink);
    if (!ret.exists) {
      return null;
    }
    return ret.object;
  },
  analyzePath(path, dontResolveLastLink) {
    try {
      var lookup = FS.lookupPath(path, { follow: !dontResolveLastLink });
      path = lookup.path;
    } catch (e) {}
    var ret = {
      isRoot: false,
      exists: false,
      error: 0,
      name: null,
      path: null,
      object: null,
      parentExists: false,
      parentPath: null,
      parentObject: null,
    };
    try {
      var lookup = FS.lookupPath(path, { parent: true });
      ret.parentExists = true;
      ret.parentPath = lookup.path;
      ret.parentObject = lookup.node;
      ret.name = PATH.basename(path);
      lookup = FS.lookupPath(path, { follow: !dontResolveLastLink });
      ret.exists = true;
      ret.path = lookup.path;
      ret.object = lookup.node;
      ret.name = lookup.node.name;
      ret.isRoot = lookup.path === '/';
    } catch (e) {
      ret.error = e.errno;
    }
    return ret;
  },
  createPath(parent, path, canRead, canWrite) {
    parent = typeof parent == 'string' ? parent : FS.getPath(parent);
    var parts = path.split('/').reverse();
    while (parts.length) {
      var part = parts.pop();
      if (!part) continue;
      var current = PATH.join2(parent, part);
      try {
        FS.mkdir(current);
      } catch (e) {}
      parent = current;
    }
    return current;
  },
  createFile(parent, name, properties, canRead, canWrite) {
    var path = PATH.join2(
      typeof parent == 'string' ? parent : FS.getPath(parent),
      name
    );
    var mode = FS_getMode(canRead, canWrite);
    return FS.create(path, mode);
  },
  createDataFile(parent, name, data, canRead, canWrite, canOwn) {
    var path = name;
    if (parent) {
      parent = typeof parent == 'string' ? parent : FS.getPath(parent);
      path = name ? PATH.join2(parent, name) : parent;
    }
    var mode = FS_getMode(canRead, canWrite);
    var node = FS.create(path, mode);
    if (data) {
      if (typeof data == 'string') {
        var arr = new Array(data.length);
        for (var i = 0, len = data.length; i < len; ++i)
          arr[i] = data.charCodeAt(i);
        data = arr;
      }
      FS.chmod(node, mode | 146);
      var stream = FS.open(node, 577);
      FS.write(stream, data, 0, data.length, 0, canOwn);
      FS.close(stream);
      FS.chmod(node, mode);
    }
  },
  createDevice(parent, name, input, output) {
    var path = PATH.join2(
      typeof parent == 'string' ? parent : FS.getPath(parent),
      name
    );
    var mode = FS_getMode(!!input, !!output);
    FS.createDevice.major ??= 64;
    var dev = FS.makedev(FS.createDevice.major++, 0);
    FS.registerDevice(dev, {
      open(stream) {
        stream.seekable = false;
      },
      close(stream) {
        if (output?.buffer?.length) {
          output(10);
        }
      },
      read(stream, buffer, offset, length, pos) {
        var bytesRead = 0;
        for (var i = 0; i < length; i++) {
          var result;
          try {
            result = input();
          } catch (e) {
            throw new FS.ErrnoError(29);
          }
          if (result === undefined && bytesRead === 0) {
            throw new FS.ErrnoError(6);
          }
          if (result === null || result === undefined) break;
          bytesRead++;
          buffer[offset + i] = result;
        }
        if (bytesRead) {
          stream.node.atime = Date.now();
        }
        return bytesRead;
      },
      write(stream, buffer, offset, length, pos) {
        for (var i = 0; i < length; i++) {
          try {
            output(buffer[offset + i]);
          } catch (e) {
            throw new FS.ErrnoError(29);
          }
        }
        if (length) {
          stream.node.mtime = stream.node.ctime = Date.now();
        }
        return i;
      },
    });
    return FS.mkdev(path, mode, dev);
  },
  forceLoadFile(obj) {
    if (obj.isDevice || obj.isFolder || obj.link || obj.contents) return true;
    if (typeof XMLHttpRequest != 'undefined') {
      throw new Error(
        'Lazy loading should have been performed (contents set) in createLazyFile, but it was not. Lazy loading only works in web workers. Use --embed-file or --preload-file in emcc on the main thread.'
      );
    } else {
      try {
        obj.contents = readBinary(obj.url);
        obj.usedBytes = obj.contents.length;
      } catch (e) {
        throw new FS.ErrnoError(29);
      }
    }
  },
  createLazyFile(parent, name, url, canRead, canWrite) {
    class LazyUint8Array {
      lengthKnown = false;
      chunks = [];
      get(idx) {
        if (idx > this.length - 1 || idx < 0) {
          return undefined;
        }
        var chunkOffset = idx % this.chunkSize;
        var chunkNum = (idx / this.chunkSize) | 0;
        return this.getter(chunkNum)[chunkOffset];
      }
      setDataGetter(getter) {
        this.getter = getter;
      }
      cacheLength() {
        var xhr = new XMLHttpRequest();
        xhr.open('HEAD', url, false);
        xhr.send(null);
        if (!((xhr.status >= 200 && xhr.status < 300) || xhr.status === 304))
          throw new Error("Couldn't load " + url + '. Status: ' + xhr.status);
        var datalength = Number(xhr.getResponseHeader('Content-length'));
        var header;
        var hasByteServing =
          (header = xhr.getResponseHeader('Accept-Ranges')) &&
          header === 'bytes';
        var usesGzip =
          (header = xhr.getResponseHeader('Content-Encoding')) &&
          header === 'gzip';
        var chunkSize = 1024 * 1024;
        if (!hasByteServing) chunkSize = datalength;
        var doXHR = (from, to) => {
          if (from > to)
            throw new Error(
              'invalid range (' + from + ', ' + to + ') or no bytes requested!'
            );
          if (to > datalength - 1)
            throw new Error(
              'only ' + datalength + ' bytes available! programmer error!'
            );
          var xhr = new XMLHttpRequest();
          xhr.open('GET', url, false);
          if (datalength !== chunkSize)
            xhr.setRequestHeader('Range', 'bytes=' + from + '-' + to);
          xhr.responseType = 'arraybuffer';
          if (xhr.overrideMimeType) {
            xhr.overrideMimeType('text/plain; charset=x-user-defined');
          }
          xhr.send(null);
          if (!((xhr.status >= 200 && xhr.status < 300) || xhr.status === 304))
            throw new Error("Couldn't load " + url + '. Status: ' + xhr.status);
          if (xhr.response !== undefined) {
            return new Uint8Array(xhr.response || []);
          }
          return intArrayFromString(xhr.responseText || '', true);
        };
        var lazyArray = this;
        lazyArray.setDataGetter((chunkNum) => {
          var start = chunkNum * chunkSize;
          var end = (chunkNum + 1) * chunkSize - 1;
          end = Math.min(end, datalength - 1);
          if (typeof lazyArray.chunks[chunkNum] == 'undefined') {
            lazyArray.chunks[chunkNum] = doXHR(start, end);
          }
          if (typeof lazyArray.chunks[chunkNum] == 'undefined')
            throw new Error('doXHR failed!');
          return lazyArray.chunks[chunkNum];
        });
        if (usesGzip || !datalength) {
          chunkSize = datalength = 1;
          datalength = this.getter(0).length;
          chunkSize = datalength;
          out(
            'LazyFiles on gzip forces download of the whole file when length is accessed'
          );
        }
        this._length = datalength;
        this._chunkSize = chunkSize;
        this.lengthKnown = true;
      }
      get length() {
        if (!this.lengthKnown) {
          this.cacheLength();
        }
        return this._length;
      }
      get chunkSize() {
        if (!this.lengthKnown) {
          this.cacheLength();
        }
        return this._chunkSize;
      }
    }
    if (typeof XMLHttpRequest != 'undefined') {
      if (!ENVIRONMENT_IS_WORKER)
        throw 'Cannot do synchronous binary XHRs outside webworkers in modern browsers. Use --embed-file or --preload-file in emcc';
      var lazyArray = new LazyUint8Array();
      var properties = { isDevice: false, contents: lazyArray };
    } else {
      var properties = { isDevice: false, url };
    }
    var node = FS.createFile(parent, name, properties, canRead, canWrite);
    if (properties.contents) {
      node.contents = properties.contents;
    } else if (properties.url) {
      node.contents = null;
      node.url = properties.url;
    }
    Object.defineProperties(node, {
      usedBytes: {
        get: function () {
          return this.contents.length;
        },
      },
    });
    var stream_ops = {};
    var keys = Object.keys(node.stream_ops);
    keys.forEach((key) => {
      var fn = node.stream_ops[key];
      stream_ops[key] = (...args) => {
        FS.forceLoadFile(node);
        return fn(...args);
      };
    });
    function writeChunks(stream, buffer, offset, length, position) {
      var contents = stream.node.contents;
      if (position >= contents.length) return 0;
      var size = Math.min(contents.length - position, length);
      assert(size >= 0);
      if (contents.slice) {
        for (var i = 0; i < size; i++) {
          buffer[offset + i] = contents[position + i];
        }
      } else {
        for (var i = 0; i < size; i++) {
          buffer[offset + i] = contents.get(position + i);
        }
      }
      return size;
    }
    stream_ops.read = (stream, buffer, offset, length, position) => {
      FS.forceLoadFile(node);
      return writeChunks(stream, buffer, offset, length, position);
    };
    stream_ops.mmap = (stream, length, position, prot, flags) => {
      FS.forceLoadFile(node);
      var ptr = mmapAlloc(length);
      if (!ptr) {
        throw new FS.ErrnoError(48);
      }
      writeChunks(stream, GROWABLE_HEAP_I8(), ptr, length, position);
      return { ptr, allocated: true };
    };
    node.stream_ops = stream_ops;
    return node;
  },
  absolutePath() {
    abort('FS.absolutePath has been removed; use PATH_FS.resolve instead');
  },
  createFolder() {
    abort('FS.createFolder has been removed; use FS.mkdir instead');
  },
  createLink() {
    abort('FS.createLink has been removed; use FS.symlink instead');
  },
  joinPath() {
    abort('FS.joinPath has been removed; use PATH.join instead');
  },
  mmapAlloc() {
    abort('FS.mmapAlloc has been replaced by the top level function mmapAlloc');
  },
  standardizePath() {
    abort('FS.standardizePath has been removed; use PATH.normalize instead');
  },
};
var SOCKFS = {
  websocketArgs: {},
  callbacks: {},
  on(event, callback) {
    SOCKFS.callbacks[event] = callback;
  },
  emit(event, param) {
    SOCKFS.callbacks[event]?.(param);
  },
  mount(mount) {
    SOCKFS.websocketArgs = Module['websocket'] || {};
    (Module['websocket'] ??= {})['on'] = SOCKFS.on;
    return FS.createNode(null, '/', 16895, 0);
  },
  createSocket(family, type, protocol) {
    type &= ~526336;
    var streaming = type == 1;
    if (streaming && protocol && protocol != 6) {
      throw new FS.ErrnoError(66);
    }
    var sock = {
      family,
      type,
      protocol,
      server: null,
      error: null,
      peers: {},
      pending: [],
      recv_queue: [],
      sock_ops: SOCKFS.websocket_sock_ops,
    };
    var name = SOCKFS.nextname();
    var node = FS.createNode(SOCKFS.root, name, 49152, 0);
    node.sock = sock;
    var stream = FS.createStream({
      path: name,
      node,
      flags: 2,
      seekable: false,
      stream_ops: SOCKFS.stream_ops,
    });
    sock.stream = stream;
    return sock;
  },
  getSocket(fd) {
    var stream = FS.getStream(fd);
    if (!stream || !FS.isSocket(stream.node.mode)) {
      return null;
    }
    return stream.node.sock;
  },
  stream_ops: {
    poll(stream) {
      var sock = stream.node.sock;
      return sock.sock_ops.poll(sock);
    },
    ioctl(stream, request, varargs) {
      var sock = stream.node.sock;
      return sock.sock_ops.ioctl(sock, request, varargs);
    },
    read(stream, buffer, offset, length, position) {
      var sock = stream.node.sock;
      var msg = sock.sock_ops.recvmsg(sock, length);
      if (!msg) {
        return 0;
      }
      buffer.set(msg.buffer, offset);
      return msg.buffer.length;
    },
    write(stream, buffer, offset, length, position) {
      var sock = stream.node.sock;
      return sock.sock_ops.sendmsg(sock, buffer, offset, length);
    },
    close(stream) {
      var sock = stream.node.sock;
      sock.sock_ops.close(sock);
    },
  },
  nextname() {
    if (!SOCKFS.nextname.current) {
      SOCKFS.nextname.current = 0;
    }
    return `socket[${SOCKFS.nextname.current++}]`;
  },
  websocket_sock_ops: {
    createPeer(sock, addr, port) {
      var ws;
      if (typeof addr == 'object') {
        ws = addr;
        addr = null;
        port = null;
      }
      if (ws) {
        if (ws._socket) {
          addr = ws._socket.remoteAddress;
          port = ws._socket.remotePort;
        } else {
          var result = /ws[s]?:\/\/([^:]+):(\d+)/.exec(ws.url);
          if (!result) {
            throw new Error(
              'WebSocket URL must be in the format ws(s)://address:port'
            );
          }
          addr = result[1];
          port = parseInt(result[2], 10);
        }
      } else {
        try {
          var url = 'ws:#'.replace('#', '//');
          var subProtocols = 'binary';
          var opts = undefined;
          if (SOCKFS.websocketArgs['url']) {
            url = SOCKFS.websocketArgs['url'];
          }
          if (SOCKFS.websocketArgs['subprotocol']) {
            subProtocols = SOCKFS.websocketArgs['subprotocol'];
          } else if (SOCKFS.websocketArgs['subprotocol'] === null) {
            subProtocols = 'null';
          }
          if (url === 'ws://' || url === 'wss://') {
            var parts = addr.split('/');
            url = url + parts[0] + ':' + port + '/' + parts.slice(1).join('/');
          }
          if (subProtocols !== 'null') {
            subProtocols = subProtocols.replace(/^ +| +$/g, '').split(/ *, */);
            opts = subProtocols;
          }
          var WebSocketConstructor;
          if (ENVIRONMENT_IS_NODE) {
            WebSocketConstructor = require('ws');
          } else {
            WebSocketConstructor = WebSocket;
          }
          ws = new WebSocketConstructor(url, opts);
          ws.binaryType = 'arraybuffer';
        } catch (e) {
          throw new FS.ErrnoError(23);
        }
      }
      var peer = { addr, port, socket: ws, msg_send_queue: [] };
      SOCKFS.websocket_sock_ops.addPeer(sock, peer);
      SOCKFS.websocket_sock_ops.handlePeerEvents(sock, peer);
      if (sock.type === 2 && typeof sock.sport != 'undefined') {
        peer.msg_send_queue.push(
          new Uint8Array([
            255,
            255,
            255,
            255,
            'p'.charCodeAt(0),
            'o'.charCodeAt(0),
            'r'.charCodeAt(0),
            't'.charCodeAt(0),
            (sock.sport & 65280) >> 8,
            sock.sport & 255,
          ])
        );
      }
      return peer;
    },
    getPeer(sock, addr, port) {
      return sock.peers[addr + ':' + port];
    },
    addPeer(sock, peer) {
      sock.peers[peer.addr + ':' + peer.port] = peer;
    },
    removePeer(sock, peer) {
      delete sock.peers[peer.addr + ':' + peer.port];
    },
    handlePeerEvents(sock, peer) {
      var first = true;
      var handleOpen = function () {
        sock.connecting = false;
        SOCKFS.emit('open', sock.stream.fd);
        try {
          var queued = peer.msg_send_queue.shift();
          while (queued) {
            peer.socket.send(queued);
            queued = peer.msg_send_queue.shift();
          }
        } catch (e) {
          peer.socket.close();
        }
      };
      function handleMessage(data) {
        if (typeof data == 'string') {
          var encoder = new TextEncoder();
          data = encoder.encode(data);
        } else {
          assert(data.byteLength !== undefined);
          if (data.byteLength == 0) {
            return;
          }
          data = new Uint8Array(data);
        }
        var wasfirst = first;
        first = false;
        if (
          wasfirst &&
          data.length === 10 &&
          data[0] === 255 &&
          data[1] === 255 &&
          data[2] === 255 &&
          data[3] === 255 &&
          data[4] === 'p'.charCodeAt(0) &&
          data[5] === 'o'.charCodeAt(0) &&
          data[6] === 'r'.charCodeAt(0) &&
          data[7] === 't'.charCodeAt(0)
        ) {
          var newport = (data[8] << 8) | data[9];
          SOCKFS.websocket_sock_ops.removePeer(sock, peer);
          peer.port = newport;
          SOCKFS.websocket_sock_ops.addPeer(sock, peer);
          return;
        }
        sock.recv_queue.push({ addr: peer.addr, port: peer.port, data });
        SOCKFS.emit('message', sock.stream.fd);
      }
      if (ENVIRONMENT_IS_NODE) {
        peer.socket.on('open', handleOpen);
        peer.socket.on('message', function (data, isBinary) {
          if (!isBinary) {
            return;
          }
          handleMessage(new Uint8Array(data).buffer);
        });
        peer.socket.on('close', function () {
          SOCKFS.emit('close', sock.stream.fd);
        });
        peer.socket.on('error', function (error) {
          sock.error = 14;
          SOCKFS.emit('error', [
            sock.stream.fd,
            sock.error,
            'ECONNREFUSED: Connection refused',
          ]);
        });
      } else {
        peer.socket.onopen = handleOpen;
        peer.socket.onclose = function () {
          SOCKFS.emit('close', sock.stream.fd);
        };
        peer.socket.onmessage = function peer_socket_onmessage(event) {
          handleMessage(event.data);
        };
        peer.socket.onerror = function (error) {
          sock.error = 14;
          SOCKFS.emit('error', [
            sock.stream.fd,
            sock.error,
            'ECONNREFUSED: Connection refused',
          ]);
        };
      }
    },
    poll(sock) {
      if (sock.type === 1 && sock.server) {
        return sock.pending.length ? 64 | 1 : 0;
      }
      var mask = 0;
      var dest =
        sock.type === 1
          ? SOCKFS.websocket_sock_ops.getPeer(sock, sock.daddr, sock.dport)
          : null;
      if (
        sock.recv_queue.length ||
        !dest ||
        (dest && dest.socket.readyState === dest.socket.CLOSING) ||
        (dest && dest.socket.readyState === dest.socket.CLOSED)
      ) {
        mask |= 64 | 1;
      }
      if (!dest || (dest && dest.socket.readyState === dest.socket.OPEN)) {
        mask |= 4;
      }
      if (
        (dest && dest.socket.readyState === dest.socket.CLOSING) ||
        (dest && dest.socket.readyState === dest.socket.CLOSED)
      ) {
        if (sock.connecting) {
          mask |= 4;
        } else {
          mask |= 16;
        }
      }
      return mask;
    },
    ioctl(sock, request, arg) {
      switch (request) {
        case 21531:
          var bytes = 0;
          if (sock.recv_queue.length) {
            bytes = sock.recv_queue[0].data.length;
          }
          GROWABLE_HEAP_I32()[(arg >>> 2) >>> 0] = bytes;
          return 0;
        default:
          return 28;
      }
    },
    close(sock) {
      if (sock.server) {
        try {
          sock.server.close();
        } catch (e) {}
        sock.server = null;
      }
      var peers = Object.keys(sock.peers);
      for (var i = 0; i < peers.length; i++) {
        var peer = sock.peers[peers[i]];
        try {
          peer.socket.close();
        } catch (e) {}
        SOCKFS.websocket_sock_ops.removePeer(sock, peer);
      }
      return 0;
    },
    bind(sock, addr, port) {
      if (
        typeof sock.saddr != 'undefined' ||
        typeof sock.sport != 'undefined'
      ) {
        throw new FS.ErrnoError(28);
      }
      sock.saddr = addr;
      sock.sport = port;
      if (sock.type === 2) {
        if (sock.server) {
          sock.server.close();
          sock.server = null;
        }
        try {
          sock.sock_ops.listen(sock, 0);
        } catch (e) {
          if (!(e.name === 'ErrnoError')) throw e;
          if (e.errno !== 138) throw e;
        }
      }
    },
    connect(sock, addr, port) {
      if (sock.server) {
        throw new FS.ErrnoError(138);
      }
      if (
        typeof sock.daddr != 'undefined' &&
        typeof sock.dport != 'undefined'
      ) {
        var dest = SOCKFS.websocket_sock_ops.getPeer(
          sock,
          sock.daddr,
          sock.dport
        );
        if (dest) {
          if (dest.socket.readyState === dest.socket.CONNECTING) {
            throw new FS.ErrnoError(7);
          } else {
            throw new FS.ErrnoError(30);
          }
        }
      }
      var peer = SOCKFS.websocket_sock_ops.createPeer(sock, addr, port);
      sock.daddr = peer.addr;
      sock.dport = peer.port;
      sock.connecting = true;
    },
    listen(sock, backlog) {
      if (!ENVIRONMENT_IS_NODE) {
        throw new FS.ErrnoError(138);
      }
      if (sock.server) {
        throw new FS.ErrnoError(28);
      }
      var WebSocketServer = require('ws').Server;
      var host = sock.saddr;
      sock.server = new WebSocketServer({ host, port: sock.sport });
      SOCKFS.emit('listen', sock.stream.fd);
      sock.server.on('connection', function (ws) {
        if (sock.type === 1) {
          var newsock = SOCKFS.createSocket(
            sock.family,
            sock.type,
            sock.protocol
          );
          var peer = SOCKFS.websocket_sock_ops.createPeer(newsock, ws);
          newsock.daddr = peer.addr;
          newsock.dport = peer.port;
          sock.pending.push(newsock);
          SOCKFS.emit('connection', newsock.stream.fd);
        } else {
          SOCKFS.websocket_sock_ops.createPeer(sock, ws);
          SOCKFS.emit('connection', sock.stream.fd);
        }
      });
      sock.server.on('close', function () {
        SOCKFS.emit('close', sock.stream.fd);
        sock.server = null;
      });
      sock.server.on('error', function (error) {
        sock.error = 23;
        SOCKFS.emit('error', [
          sock.stream.fd,
          sock.error,
          'EHOSTUNREACH: Host is unreachable',
        ]);
      });
    },
    accept(listensock) {
      if (!listensock.server || !listensock.pending.length) {
        throw new FS.ErrnoError(28);
      }
      var newsock = listensock.pending.shift();
      newsock.stream.flags = listensock.stream.flags;
      return newsock;
    },
    getname(sock, peer) {
      var addr, port;
      if (peer) {
        if (sock.daddr === undefined || sock.dport === undefined) {
          throw new FS.ErrnoError(53);
        }
        addr = sock.daddr;
        port = sock.dport;
      } else {
        addr = sock.saddr || 0;
        port = sock.sport || 0;
      }
      return { addr, port };
    },
    sendmsg(sock, buffer, offset, length, addr, port) {
      if (sock.type === 2) {
        if (addr === undefined || port === undefined) {
          addr = sock.daddr;
          port = sock.dport;
        }
        if (addr === undefined || port === undefined) {
          throw new FS.ErrnoError(17);
        }
      } else {
        addr = sock.daddr;
        port = sock.dport;
      }
      var dest = SOCKFS.websocket_sock_ops.getPeer(sock, addr, port);
      if (sock.type === 1) {
        if (
          !dest ||
          dest.socket.readyState === dest.socket.CLOSING ||
          dest.socket.readyState === dest.socket.CLOSED
        ) {
          throw new FS.ErrnoError(53);
        }
      }
      if (ArrayBuffer.isView(buffer)) {
        offset += buffer.byteOffset;
        buffer = buffer.buffer;
      }
      var data = buffer.slice(offset, offset + length);
      if (data instanceof SharedArrayBuffer) {
        data = new Uint8Array(new Uint8Array(data)).buffer;
      }
      if (!dest || dest.socket.readyState !== dest.socket.OPEN) {
        if (sock.type === 2) {
          if (
            !dest ||
            dest.socket.readyState === dest.socket.CLOSING ||
            dest.socket.readyState === dest.socket.CLOSED
          ) {
            dest = SOCKFS.websocket_sock_ops.createPeer(sock, addr, port);
          }
        }
        dest.msg_send_queue.push(data);
        return length;
      }
      try {
        dest.socket.send(data);
        return length;
      } catch (e) {
        throw new FS.ErrnoError(28);
      }
    },
    recvmsg(sock, length) {
      if (sock.type === 1 && sock.server) {
        throw new FS.ErrnoError(53);
      }
      var queued = sock.recv_queue.shift();
      if (!queued) {
        if (sock.type === 1) {
          var dest = SOCKFS.websocket_sock_ops.getPeer(
            sock,
            sock.daddr,
            sock.dport
          );
          if (!dest) {
            throw new FS.ErrnoError(53);
          }
          if (
            dest.socket.readyState === dest.socket.CLOSING ||
            dest.socket.readyState === dest.socket.CLOSED
          ) {
            return null;
          }
          throw new FS.ErrnoError(6);
        }
        throw new FS.ErrnoError(6);
      }
      var queuedLength = queued.data.byteLength || queued.data.length;
      var queuedOffset = queued.data.byteOffset || 0;
      var queuedBuffer = queued.data.buffer || queued.data;
      var bytesRead = Math.min(length, queuedLength);
      var res = {
        buffer: new Uint8Array(queuedBuffer, queuedOffset, bytesRead),
        addr: queued.addr,
        port: queued.port,
      };
      if (sock.type === 1 && bytesRead < queuedLength) {
        var bytesRemaining = queuedLength - bytesRead;
        queued.data = new Uint8Array(
          queuedBuffer,
          queuedOffset + bytesRead,
          bytesRemaining
        );
        sock.recv_queue.unshift(queued);
      }
      return res;
    },
  },
};
var getSocketFromFD = (fd) => {
  var socket = SOCKFS.getSocket(fd);
  if (!socket) throw new FS.ErrnoError(8);
  return socket;
};
var inetPton4 = (str) => {
  var b = str.split('.');
  for (var i = 0; i < 4; i++) {
    var tmp = Number(b[i]);
    if (isNaN(tmp)) return null;
    b[i] = tmp;
  }
  return (b[0] | (b[1] << 8) | (b[2] << 16) | (b[3] << 24)) >>> 0;
};
var jstoi_q = (str) => parseInt(str);
var inetPton6 = (str) => {
  var words;
  var w, offset, z;
  var valid6regx =
    /^((?=.*::)(?!.*::.+::)(::)?([\dA-F]{1,4}:(:|\b)|){5}|([\dA-F]{1,4}:){6})((([\dA-F]{1,4}((?!\3)::|:\b|$))|(?!\2\3)){2}|(((2[0-4]|1\d|[1-9])?\d|25[0-5])\.?\b){4})$/i;
  var parts = [];
  if (!valid6regx.test(str)) {
    return null;
  }
  if (str === '::') {
    return [0, 0, 0, 0, 0, 0, 0, 0];
  }
  if (str.startsWith('::')) {
    str = str.replace('::', 'Z:');
  } else {
    str = str.replace('::', ':Z:');
  }
  if (str.indexOf('.') > 0) {
    str = str.replace(new RegExp('[.]', 'g'), ':');
    words = str.split(':');
    words[words.length - 4] =
      jstoi_q(words[words.length - 4]) + jstoi_q(words[words.length - 3]) * 256;
    words[words.length - 3] =
      jstoi_q(words[words.length - 2]) + jstoi_q(words[words.length - 1]) * 256;
    words = words.slice(0, words.length - 2);
  } else {
    words = str.split(':');
  }
  offset = 0;
  z = 0;
  for (w = 0; w < words.length; w++) {
    if (typeof words[w] == 'string') {
      if (words[w] === 'Z') {
        for (z = 0; z < 8 - words.length + 1; z++) {
          parts[w + z] = 0;
        }
        offset = z - 1;
      } else {
        parts[w + offset] = _htons(parseInt(words[w], 16));
      }
    } else {
      parts[w + offset] = words[w];
    }
  }
  return [
    (parts[1] << 16) | parts[0],
    (parts[3] << 16) | parts[2],
    (parts[5] << 16) | parts[4],
    (parts[7] << 16) | parts[6],
  ];
};
var writeSockaddr = (sa, family, addr, port, addrlen) => {
  switch (family) {
    case 2:
      addr = inetPton4(addr);
      zeroMemory(sa, 16);
      if (addrlen) {
        GROWABLE_HEAP_I32()[(addrlen >>> 2) >>> 0] = 16;
      }
      GROWABLE_HEAP_I16()[(sa >>> 1) >>> 0] = family;
      GROWABLE_HEAP_I32()[((sa + 4) >>> 2) >>> 0] = addr;
      GROWABLE_HEAP_I16()[((sa + 2) >>> 1) >>> 0] = _htons(port);
      break;
    case 10:
      addr = inetPton6(addr);
      zeroMemory(sa, 28);
      if (addrlen) {
        GROWABLE_HEAP_I32()[(addrlen >>> 2) >>> 0] = 28;
      }
      GROWABLE_HEAP_I32()[(sa >>> 2) >>> 0] = family;
      GROWABLE_HEAP_I32()[((sa + 8) >>> 2) >>> 0] = addr[0];
      GROWABLE_HEAP_I32()[((sa + 12) >>> 2) >>> 0] = addr[1];
      GROWABLE_HEAP_I32()[((sa + 16) >>> 2) >>> 0] = addr[2];
      GROWABLE_HEAP_I32()[((sa + 20) >>> 2) >>> 0] = addr[3];
      GROWABLE_HEAP_I16()[((sa + 2) >>> 1) >>> 0] = _htons(port);
      break;
    default:
      return 5;
  }
  return 0;
};
var DNS = {
  address_map: { id: 1, addrs: {}, names: {} },
  lookup_name(name) {
    var res = inetPton4(name);
    if (res !== null) {
      return name;
    }
    res = inetPton6(name);
    if (res !== null) {
      return name;
    }
    var addr;
    if (DNS.address_map.addrs[name]) {
      addr = DNS.address_map.addrs[name];
    } else {
      var id = DNS.address_map.id++;
      assert(id < 65535, 'exceeded max address mappings of 65535');
      addr = '172.29.' + (id & 255) + '.' + (id & 65280);
      DNS.address_map.names[addr] = name;
      DNS.address_map.addrs[name] = addr;
    }
    return addr;
  },
  lookup_addr(addr) {
    if (DNS.address_map.names[addr]) {
      return DNS.address_map.names[addr];
    }
    return null;
  },
};
function ___syscall_accept4(fd, addr, addrlen, flags, d1, d2) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(3, 0, 1, fd, addr, addrlen, flags, d1, d2);
  addr >>>= 0;
  addrlen >>>= 0;
  try {
    var sock = getSocketFromFD(fd);
    var newsock = sock.sock_ops.accept(sock);
    if (addr) {
      var errno = writeSockaddr(
        addr,
        newsock.family,
        DNS.lookup_name(newsock.daddr),
        newsock.dport,
        addrlen
      );
      assert(!errno);
    }
    return newsock.stream.fd;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
var inetNtop4 = (addr) =>
  (addr & 255) +
  '.' +
  ((addr >> 8) & 255) +
  '.' +
  ((addr >> 16) & 255) +
  '.' +
  ((addr >> 24) & 255);
var inetNtop6 = (ints) => {
  var str = '';
  var word = 0;
  var longest = 0;
  var lastzero = 0;
  var zstart = 0;
  var len = 0;
  var i = 0;
  var parts = [
    ints[0] & 65535,
    ints[0] >> 16,
    ints[1] & 65535,
    ints[1] >> 16,
    ints[2] & 65535,
    ints[2] >> 16,
    ints[3] & 65535,
    ints[3] >> 16,
  ];
  var hasipv4 = true;
  var v4part = '';
  for (i = 0; i < 5; i++) {
    if (parts[i] !== 0) {
      hasipv4 = false;
      break;
    }
  }
  if (hasipv4) {
    v4part = inetNtop4(parts[6] | (parts[7] << 16));
    if (parts[5] === -1) {
      str = '::ffff:';
      str += v4part;
      return str;
    }
    if (parts[5] === 0) {
      str = '::';
      if (v4part === '0.0.0.0') v4part = '';
      if (v4part === '0.0.0.1') v4part = '1';
      str += v4part;
      return str;
    }
  }
  for (word = 0; word < 8; word++) {
    if (parts[word] === 0) {
      if (word - lastzero > 1) {
        len = 0;
      }
      lastzero = word;
      len++;
    }
    if (len > longest) {
      longest = len;
      zstart = word - longest + 1;
    }
  }
  for (word = 0; word < 8; word++) {
    if (longest > 1) {
      if (parts[word] === 0 && word >= zstart && word < zstart + longest) {
        if (word === zstart) {
          str += ':';
          if (zstart === 0) str += ':';
        }
        continue;
      }
    }
    str += Number(_ntohs(parts[word] & 65535)).toString(16);
    str += word < 7 ? ':' : '';
  }
  return str;
};
var readSockaddr = (sa, salen) => {
  var family = GROWABLE_HEAP_I16()[(sa >>> 1) >>> 0];
  var port = _ntohs(GROWABLE_HEAP_U16()[((sa + 2) >>> 1) >>> 0]);
  var addr;
  switch (family) {
    case 2:
      if (salen !== 16) {
        return { errno: 28 };
      }
      addr = GROWABLE_HEAP_I32()[((sa + 4) >>> 2) >>> 0];
      addr = inetNtop4(addr);
      break;
    case 10:
      if (salen !== 28) {
        return { errno: 28 };
      }
      addr = [
        GROWABLE_HEAP_I32()[((sa + 8) >>> 2) >>> 0],
        GROWABLE_HEAP_I32()[((sa + 12) >>> 2) >>> 0],
        GROWABLE_HEAP_I32()[((sa + 16) >>> 2) >>> 0],
        GROWABLE_HEAP_I32()[((sa + 20) >>> 2) >>> 0],
      ];
      addr = inetNtop6(addr);
      break;
    default:
      return { errno: 5 };
  }
  return { family, addr, port };
};
var getSocketAddress = (addrp, addrlen) => {
  var info = readSockaddr(addrp, addrlen);
  if (info.errno) throw new FS.ErrnoError(info.errno);
  info.addr = DNS.lookup_addr(info.addr) || info.addr;
  return info;
};
function ___syscall_bind(fd, addr, addrlen, d1, d2, d3) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(4, 0, 1, fd, addr, addrlen, d1, d2, d3);
  addr >>>= 0;
  addrlen >>>= 0;
  try {
    var sock = getSocketFromFD(fd);
    var info = getSocketAddress(addr, addrlen);
    sock.sock_ops.bind(sock, info.addr, info.port);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
var SYSCALLS = {
  DEFAULT_POLLMASK: 5,
  calculateAt(dirfd, path, allowEmpty) {
    if (PATH.isAbs(path)) {
      return path;
    }
    var dir;
    if (dirfd === -100) {
      dir = FS.cwd();
    } else {
      var dirstream = SYSCALLS.getStreamFromFD(dirfd);
      dir = dirstream.path;
    }
    if (path.length == 0) {
      if (!allowEmpty) {
        throw new FS.ErrnoError(44);
      }
      return dir;
    }
    return dir + '/' + path;
  },
  doStat(func, path, buf) {
    var stat = func(path);
    GROWABLE_HEAP_I32()[(buf >>> 2) >>> 0] = stat.dev;
    GROWABLE_HEAP_I32()[((buf + 4) >>> 2) >>> 0] = stat.mode;
    GROWABLE_HEAP_U32()[((buf + 8) >>> 2) >>> 0] = stat.nlink;
    GROWABLE_HEAP_I32()[((buf + 12) >>> 2) >>> 0] = stat.uid;
    GROWABLE_HEAP_I32()[((buf + 16) >>> 2) >>> 0] = stat.gid;
    GROWABLE_HEAP_I32()[((buf + 20) >>> 2) >>> 0] = stat.rdev;
    HEAP64[(buf + 24) >>> 3] = BigInt(stat.size);
    GROWABLE_HEAP_I32()[((buf + 32) >>> 2) >>> 0] = 4096;
    GROWABLE_HEAP_I32()[((buf + 36) >>> 2) >>> 0] = stat.blocks;
    var atime = stat.atime.getTime();
    var mtime = stat.mtime.getTime();
    var ctime = stat.ctime.getTime();
    HEAP64[(buf + 40) >>> 3] = BigInt(Math.floor(atime / 1e3));
    GROWABLE_HEAP_U32()[((buf + 48) >>> 2) >>> 0] = (atime % 1e3) * 1e3 * 1e3;
    HEAP64[(buf + 56) >>> 3] = BigInt(Math.floor(mtime / 1e3));
    GROWABLE_HEAP_U32()[((buf + 64) >>> 2) >>> 0] = (mtime % 1e3) * 1e3 * 1e3;
    HEAP64[(buf + 72) >>> 3] = BigInt(Math.floor(ctime / 1e3));
    GROWABLE_HEAP_U32()[((buf + 80) >>> 2) >>> 0] = (ctime % 1e3) * 1e3 * 1e3;
    HEAP64[(buf + 88) >>> 3] = BigInt(stat.ino);
    return 0;
  },
  doMsync(addr, stream, len, flags, offset) {
    if (!FS.isFile(stream.node.mode)) {
      throw new FS.ErrnoError(43);
    }
    if (flags & 2) {
      return 0;
    }
    var buffer = GROWABLE_HEAP_U8().slice(addr, addr + len);
    FS.msync(stream, buffer, offset, len, flags);
  },
  getStreamFromFD(fd) {
    var stream = FS.getStreamChecked(fd);
    return stream;
  },
  varargs: undefined,
  getStr(ptr) {
    var ret = UTF8ToString(ptr);
    return ret;
  },
};
function ___syscall_chdir(path) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(5, 0, 1, path);
  path >>>= 0;
  try {
    path = SYSCALLS.getStr(path);
    FS.chdir(path);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_chmod(path, mode) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(6, 0, 1, path, mode);
  path >>>= 0;
  try {
    path = SYSCALLS.getStr(path);
    FS.chmod(path, mode);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_connect(fd, addr, addrlen, d1, d2, d3) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(7, 0, 1, fd, addr, addrlen, d1, d2, d3);
  addr >>>= 0;
  addrlen >>>= 0;
  try {
    var sock = getSocketFromFD(fd);
    var info = getSocketAddress(addr, addrlen);
    sock.sock_ops.connect(sock, info.addr, info.port);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_dup(fd) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(8, 0, 1, fd);
  try {
    var old = SYSCALLS.getStreamFromFD(fd);
    return FS.dupStream(old).fd;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_dup3(fd, newfd, flags) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(9, 0, 1, fd, newfd, flags);
  try {
    var old = SYSCALLS.getStreamFromFD(fd);
    assert(!flags);
    if (old.fd === newfd) return -28;
    if (newfd < 0 || newfd >= FS.MAX_OPEN_FDS) return -8;
    var existing = FS.getStream(newfd);
    if (existing) FS.close(existing);
    return FS.dupStream(old, newfd).fd;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_faccessat(dirfd, path, amode, flags) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(10, 0, 1, dirfd, path, amode, flags);
  path >>>= 0;
  try {
    path = SYSCALLS.getStr(path);
    assert(flags === 0 || flags == 512);
    path = SYSCALLS.calculateAt(dirfd, path);
    if (amode & ~7) {
      return -28;
    }
    var lookup = FS.lookupPath(path, { follow: true });
    var node = lookup.node;
    if (!node) {
      return -44;
    }
    var perms = '';
    if (amode & 4) perms += 'r';
    if (amode & 2) perms += 'w';
    if (amode & 1) perms += 'x';
    if (perms && FS.nodePermissions(node, perms)) {
      return -2;
    }
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_fchmodat2(dirfd, path, mode, flags) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(11, 0, 1, dirfd, path, mode, flags);
  path >>>= 0;
  try {
    var nofollow = flags & 256;
    path = SYSCALLS.getStr(path);
    path = SYSCALLS.calculateAt(dirfd, path);
    FS.chmod(path, mode, nofollow);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_fchownat(dirfd, path, owner, group, flags) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(12, 0, 1, dirfd, path, owner, group, flags);
  path >>>= 0;
  try {
    path = SYSCALLS.getStr(path);
    var nofollow = flags & 256;
    flags = flags & ~256;
    assert(flags === 0);
    path = SYSCALLS.calculateAt(dirfd, path);
    (nofollow ? FS.lchown : FS.chown)(path, owner, group);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
var syscallGetVarargI = () => {
  assert(SYSCALLS.varargs != undefined);
  var ret = GROWABLE_HEAP_I32()[(+SYSCALLS.varargs >>> 2) >>> 0];
  SYSCALLS.varargs += 4;
  return ret;
};
var syscallGetVarargP = syscallGetVarargI;
function ___syscall_fcntl64(fd, cmd, varargs) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(13, 0, 1, fd, cmd, varargs);
  varargs >>>= 0;
  SYSCALLS.varargs = varargs;
  try {
    var stream = SYSCALLS.getStreamFromFD(fd);
    switch (cmd) {
      case 0: {
        var arg = syscallGetVarargI();
        if (arg < 0) {
          return -28;
        }
        while (FS.streams[arg]) {
          arg++;
        }
        var newStream;
        newStream = FS.dupStream(stream, arg);
        return newStream.fd;
      }
      case 1:
      case 2:
        return 0;
      case 3:
        return stream.flags;
      case 4: {
        var arg = syscallGetVarargI();
        stream.flags |= arg;
        return 0;
      }
      case 12: {
        var arg = syscallGetVarargP();
        var offset = 0;
        GROWABLE_HEAP_I16()[((arg + offset) >>> 1) >>> 0] = 2;
        return 0;
      }
      case 13:
      case 14:
        return 0;
    }
    return -28;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_fstat64(fd, buf) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(14, 0, 1, fd, buf);
  buf >>>= 0;
  try {
    var stream = SYSCALLS.getStreamFromFD(fd);
    return SYSCALLS.doStat(FS.stat, stream.path, buf);
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_ftruncate64(fd, length) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(15, 0, 1, fd, length);
  length = bigintToI53Checked(length);
  try {
    if (isNaN(length)) return 61;
    FS.ftruncate(fd, length);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
var stringToUTF8 = (str, outPtr, maxBytesToWrite) => {
  assert(
    typeof maxBytesToWrite == 'number',
    'stringToUTF8(str, outPtr, maxBytesToWrite) is missing the third parameter that specifies the length of the output buffer!'
  );
  return stringToUTF8Array(str, GROWABLE_HEAP_U8(), outPtr, maxBytesToWrite);
};
function ___syscall_getcwd(buf, size) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(16, 0, 1, buf, size);
  buf >>>= 0;
  size >>>= 0;
  try {
    if (size === 0) return -28;
    var cwd = FS.cwd();
    var cwdLengthInBytes = lengthBytesUTF8(cwd) + 1;
    if (size < cwdLengthInBytes) return -68;
    stringToUTF8(cwd, buf, size);
    return cwdLengthInBytes;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_getdents64(fd, dirp, count) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(17, 0, 1, fd, dirp, count);
  dirp >>>= 0;
  count >>>= 0;
  try {
    var stream = SYSCALLS.getStreamFromFD(fd);
    stream.getdents ||= FS.readdir(stream.path);
    var struct_size = 280;
    var pos = 0;
    var off = FS.llseek(stream, 0, 1);
    var startIdx = Math.floor(off / struct_size);
    var endIdx = Math.min(
      stream.getdents.length,
      startIdx + Math.floor(count / struct_size)
    );
    for (var idx = startIdx; idx < endIdx; idx++) {
      var id;
      var type;
      var name = stream.getdents[idx];
      if (name === '.') {
        id = stream.node.id;
        type = 4;
      } else if (name === '..') {
        var lookup = FS.lookupPath(stream.path, { parent: true });
        id = lookup.node.id;
        type = 4;
      } else {
        var child;
        try {
          child = FS.lookupNode(stream.node, name);
        } catch (e) {
          if (e?.errno === 28) {
            continue;
          }
          throw e;
        }
        id = child.id;
        type = FS.isChrdev(child.mode)
          ? 2
          : FS.isDir(child.mode)
            ? 4
            : FS.isLink(child.mode)
              ? 10
              : 8;
      }
      assert(id);
      HEAP64[(dirp + pos) >>> 3] = BigInt(id);
      HEAP64[(dirp + pos + 8) >>> 3] = BigInt((idx + 1) * struct_size);
      GROWABLE_HEAP_I16()[((dirp + pos + 16) >>> 1) >>> 0] = 280;
      GROWABLE_HEAP_I8()[(dirp + pos + 18) >>> 0] = type;
      stringToUTF8(name, dirp + pos + 19, 256);
      pos += struct_size;
    }
    FS.llseek(stream, idx * struct_size, 0);
    return pos;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_getpeername(fd, addr, addrlen, d1, d2, d3) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(18, 0, 1, fd, addr, addrlen, d1, d2, d3);
  addr >>>= 0;
  addrlen >>>= 0;
  try {
    var sock = getSocketFromFD(fd);
    if (!sock.daddr) {
      return -53;
    }
    var errno = writeSockaddr(
      addr,
      sock.family,
      DNS.lookup_name(sock.daddr),
      sock.dport,
      addrlen
    );
    assert(!errno);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_getsockname(fd, addr, addrlen, d1, d2, d3) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(19, 0, 1, fd, addr, addrlen, d1, d2, d3);
  addr >>>= 0;
  addrlen >>>= 0;
  try {
    var sock = getSocketFromFD(fd);
    var errno = writeSockaddr(
      addr,
      sock.family,
      DNS.lookup_name(sock.saddr || '0.0.0.0'),
      sock.sport,
      addrlen
    );
    assert(!errno);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_getsockopt(fd, level, optname, optval, optlen, d1) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(20, 0, 1, fd, level, optname, optval, optlen, d1);
  optval >>>= 0;
  optlen >>>= 0;
  try {
    var sock = getSocketFromFD(fd);
    if (level === 1) {
      if (optname === 4) {
        GROWABLE_HEAP_I32()[(optval >>> 2) >>> 0] = sock.error;
        GROWABLE_HEAP_I32()[(optlen >>> 2) >>> 0] = 4;
        sock.error = null;
        return 0;
      }
    }
    return -50;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_ioctl(fd, op, varargs) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(21, 0, 1, fd, op, varargs);
  varargs >>>= 0;
  SYSCALLS.varargs = varargs;
  try {
    var stream = SYSCALLS.getStreamFromFD(fd);
    switch (op) {
      case 21509: {
        if (!stream.tty) return -59;
        return 0;
      }
      case 21505: {
        if (!stream.tty) return -59;
        if (stream.tty.ops.ioctl_tcgets) {
          var termios = stream.tty.ops.ioctl_tcgets(stream);
          var argp = syscallGetVarargP();
          GROWABLE_HEAP_I32()[(argp >>> 2) >>> 0] = termios.c_iflag || 0;
          GROWABLE_HEAP_I32()[((argp + 4) >>> 2) >>> 0] = termios.c_oflag || 0;
          GROWABLE_HEAP_I32()[((argp + 8) >>> 2) >>> 0] = termios.c_cflag || 0;
          GROWABLE_HEAP_I32()[((argp + 12) >>> 2) >>> 0] = termios.c_lflag || 0;
          for (var i = 0; i < 32; i++) {
            GROWABLE_HEAP_I8()[(argp + i + 17) >>> 0] = termios.c_cc[i] || 0;
          }
          return 0;
        }
        return 0;
      }
      case 21510:
      case 21511:
      case 21512: {
        if (!stream.tty) return -59;
        return 0;
      }
      case 21506:
      case 21507:
      case 21508: {
        if (!stream.tty) return -59;
        if (stream.tty.ops.ioctl_tcsets) {
          var argp = syscallGetVarargP();
          var c_iflag = GROWABLE_HEAP_I32()[(argp >>> 2) >>> 0];
          var c_oflag = GROWABLE_HEAP_I32()[((argp + 4) >>> 2) >>> 0];
          var c_cflag = GROWABLE_HEAP_I32()[((argp + 8) >>> 2) >>> 0];
          var c_lflag = GROWABLE_HEAP_I32()[((argp + 12) >>> 2) >>> 0];
          var c_cc = [];
          for (var i = 0; i < 32; i++) {
            c_cc.push(GROWABLE_HEAP_I8()[(argp + i + 17) >>> 0]);
          }
          return stream.tty.ops.ioctl_tcsets(stream.tty, op, {
            c_iflag,
            c_oflag,
            c_cflag,
            c_lflag,
            c_cc,
          });
        }
        return 0;
      }
      case 21519: {
        if (!stream.tty) return -59;
        var argp = syscallGetVarargP();
        GROWABLE_HEAP_I32()[(argp >>> 2) >>> 0] = 0;
        return 0;
      }
      case 21520: {
        if (!stream.tty) return -59;
        return -28;
      }
      case 21531: {
        var argp = syscallGetVarargP();
        return FS.ioctl(stream, op, argp);
      }
      case 21523: {
        if (!stream.tty) return -59;
        if (stream.tty.ops.ioctl_tiocgwinsz) {
          var winsize = stream.tty.ops.ioctl_tiocgwinsz(stream.tty);
          var argp = syscallGetVarargP();
          GROWABLE_HEAP_I16()[(argp >>> 1) >>> 0] = winsize[0];
          GROWABLE_HEAP_I16()[((argp + 2) >>> 1) >>> 0] = winsize[1];
        }
        return 0;
      }
      case 21524: {
        if (!stream.tty) return -59;
        return 0;
      }
      case 21515: {
        if (!stream.tty) return -59;
        return 0;
      }
      default:
        return -28;
    }
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_listen(fd, backlog) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(22, 0, 1, fd, backlog);
  try {
    var sock = getSocketFromFD(fd);
    sock.sock_ops.listen(sock, backlog);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_lstat64(path, buf) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(23, 0, 1, path, buf);
  path >>>= 0;
  buf >>>= 0;
  try {
    path = SYSCALLS.getStr(path);
    return SYSCALLS.doStat(FS.lstat, path, buf);
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_mkdirat(dirfd, path, mode) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(24, 0, 1, dirfd, path, mode);
  path >>>= 0;
  try {
    path = SYSCALLS.getStr(path);
    path = SYSCALLS.calculateAt(dirfd, path);
    FS.mkdir(path, mode, 0);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_newfstatat(dirfd, path, buf, flags) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(25, 0, 1, dirfd, path, buf, flags);
  path >>>= 0;
  buf >>>= 0;
  try {
    path = SYSCALLS.getStr(path);
    var nofollow = flags & 256;
    var allowEmpty = flags & 4096;
    flags = flags & ~6400;
    assert(!flags, `unknown flags in __syscall_newfstatat: ${flags}`);
    path = SYSCALLS.calculateAt(dirfd, path, allowEmpty);
    return SYSCALLS.doStat(nofollow ? FS.lstat : FS.stat, path, buf);
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_openat(dirfd, path, flags, varargs) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(26, 0, 1, dirfd, path, flags, varargs);
  path >>>= 0;
  varargs >>>= 0;
  SYSCALLS.varargs = varargs;
  try {
    path = SYSCALLS.getStr(path);
    path = SYSCALLS.calculateAt(dirfd, path);
    var mode = varargs ? syscallGetVarargI() : 0;
    return FS.open(path, flags, mode).fd;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
var PIPEFS = {
  BUCKET_BUFFER_SIZE: 8192,
  mount(mount) {
    return FS.createNode(null, '/', 16384 | 511, 0);
  },
  createPipe() {
    var pipe = { buckets: [], refcnt: 2 };
    pipe.buckets.push({
      buffer: new Uint8Array(PIPEFS.BUCKET_BUFFER_SIZE),
      offset: 0,
      roffset: 0,
    });
    var rName = PIPEFS.nextname();
    var wName = PIPEFS.nextname();
    var rNode = FS.createNode(PIPEFS.root, rName, 4096, 0);
    var wNode = FS.createNode(PIPEFS.root, wName, 4096, 0);
    rNode.pipe = pipe;
    wNode.pipe = pipe;
    var readableStream = FS.createStream({
      path: rName,
      node: rNode,
      flags: 0,
      seekable: false,
      stream_ops: PIPEFS.stream_ops,
    });
    rNode.stream = readableStream;
    var writableStream = FS.createStream({
      path: wName,
      node: wNode,
      flags: 1,
      seekable: false,
      stream_ops: PIPEFS.stream_ops,
    });
    wNode.stream = writableStream;
    return { readable_fd: readableStream.fd, writable_fd: writableStream.fd };
  },
  stream_ops: {
    poll(stream) {
      var pipe = stream.node.pipe;
      if ((stream.flags & 2097155) === 1) {
        return 256 | 4;
      }
      if (pipe.buckets.length > 0) {
        for (var i = 0; i < pipe.buckets.length; i++) {
          var bucket = pipe.buckets[i];
          if (bucket.offset - bucket.roffset > 0) {
            return 64 | 1;
          }
        }
      }
      return 0;
    },
    ioctl(stream, request, varargs) {
      return 28;
    },
    fsync(stream) {
      return 28;
    },
    read(stream, buffer, offset, length, position) {
      var pipe = stream.node.pipe;
      var currentLength = 0;
      for (var i = 0; i < pipe.buckets.length; i++) {
        var bucket = pipe.buckets[i];
        currentLength += bucket.offset - bucket.roffset;
      }
      assert(
        buffer instanceof ArrayBuffer ||
          buffer instanceof SharedArrayBuffer ||
          ArrayBuffer.isView(buffer)
      );
      var data = buffer.subarray(offset, offset + length);
      if (length <= 0) {
        return 0;
      }
      if (currentLength == 0) {
        throw new FS.ErrnoError(6);
      }
      var toRead = Math.min(currentLength, length);
      var totalRead = toRead;
      var toRemove = 0;
      for (var i = 0; i < pipe.buckets.length; i++) {
        var currBucket = pipe.buckets[i];
        var bucketSize = currBucket.offset - currBucket.roffset;
        if (toRead <= bucketSize) {
          var tmpSlice = currBucket.buffer.subarray(
            currBucket.roffset,
            currBucket.offset
          );
          if (toRead < bucketSize) {
            tmpSlice = tmpSlice.subarray(0, toRead);
            currBucket.roffset += toRead;
          } else {
            toRemove++;
          }
          data.set(tmpSlice);
          break;
        } else {
          var tmpSlice = currBucket.buffer.subarray(
            currBucket.roffset,
            currBucket.offset
          );
          data.set(tmpSlice);
          data = data.subarray(tmpSlice.byteLength);
          toRead -= tmpSlice.byteLength;
          toRemove++;
        }
      }
      if (toRemove && toRemove == pipe.buckets.length) {
        toRemove--;
        pipe.buckets[toRemove].offset = 0;
        pipe.buckets[toRemove].roffset = 0;
      }
      pipe.buckets.splice(0, toRemove);
      return totalRead;
    },
    write(stream, buffer, offset, length, position) {
      var pipe = stream.node.pipe;
      assert(
        buffer instanceof ArrayBuffer ||
          buffer instanceof SharedArrayBuffer ||
          ArrayBuffer.isView(buffer)
      );
      var data = buffer.subarray(offset, offset + length);
      var dataLen = data.byteLength;
      if (dataLen <= 0) {
        return 0;
      }
      var currBucket = null;
      if (pipe.buckets.length == 0) {
        currBucket = {
          buffer: new Uint8Array(PIPEFS.BUCKET_BUFFER_SIZE),
          offset: 0,
          roffset: 0,
        };
        pipe.buckets.push(currBucket);
      } else {
        currBucket = pipe.buckets[pipe.buckets.length - 1];
      }
      assert(currBucket.offset <= PIPEFS.BUCKET_BUFFER_SIZE);
      var freeBytesInCurrBuffer = PIPEFS.BUCKET_BUFFER_SIZE - currBucket.offset;
      if (freeBytesInCurrBuffer >= dataLen) {
        currBucket.buffer.set(data, currBucket.offset);
        currBucket.offset += dataLen;
        return dataLen;
      } else if (freeBytesInCurrBuffer > 0) {
        currBucket.buffer.set(
          data.subarray(0, freeBytesInCurrBuffer),
          currBucket.offset
        );
        currBucket.offset += freeBytesInCurrBuffer;
        data = data.subarray(freeBytesInCurrBuffer, data.byteLength);
      }
      var numBuckets = (data.byteLength / PIPEFS.BUCKET_BUFFER_SIZE) | 0;
      var remElements = data.byteLength % PIPEFS.BUCKET_BUFFER_SIZE;
      for (var i = 0; i < numBuckets; i++) {
        var newBucket = {
          buffer: new Uint8Array(PIPEFS.BUCKET_BUFFER_SIZE),
          offset: PIPEFS.BUCKET_BUFFER_SIZE,
          roffset: 0,
        };
        pipe.buckets.push(newBucket);
        newBucket.buffer.set(data.subarray(0, PIPEFS.BUCKET_BUFFER_SIZE));
        data = data.subarray(PIPEFS.BUCKET_BUFFER_SIZE, data.byteLength);
      }
      if (remElements > 0) {
        var newBucket = {
          buffer: new Uint8Array(PIPEFS.BUCKET_BUFFER_SIZE),
          offset: data.byteLength,
          roffset: 0,
        };
        pipe.buckets.push(newBucket);
        newBucket.buffer.set(data);
      }
      return dataLen;
    },
    close(stream) {
      var pipe = stream.node.pipe;
      pipe.refcnt--;
      if (pipe.refcnt === 0) {
        pipe.buckets = null;
      }
    },
  },
  nextname() {
    if (!PIPEFS.nextname.current) {
      PIPEFS.nextname.current = 0;
    }
    return 'pipe[' + PIPEFS.nextname.current++ + ']';
  },
};
function ___syscall_pipe(fdPtr) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(27, 0, 1, fdPtr);
  fdPtr >>>= 0;
  try {
    if (fdPtr == 0) {
      throw new FS.ErrnoError(21);
    }
    var res = PIPEFS.createPipe();
    GROWABLE_HEAP_I32()[(fdPtr >>> 2) >>> 0] = res.readable_fd;
    GROWABLE_HEAP_I32()[((fdPtr + 4) >>> 2) >>> 0] = res.writable_fd;
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_poll(fds, nfds, timeout) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(28, 0, 1, fds, nfds, timeout);
  fds >>>= 0;
  try {
    var nonzero = 0;
    for (var i = 0; i < nfds; i++) {
      var pollfd = fds + 8 * i;
      var fd = GROWABLE_HEAP_I32()[(pollfd >>> 2) >>> 0];
      var events = GROWABLE_HEAP_I16()[((pollfd + 4) >>> 1) >>> 0];
      var mask = 32;
      var stream = FS.getStream(fd);
      if (stream) {
        mask = SYSCALLS.DEFAULT_POLLMASK;
        if (stream.stream_ops.poll) {
          mask = stream.stream_ops.poll(stream, -1);
        }
      }
      mask &= events | 8 | 16;
      if (mask) nonzero++;
      GROWABLE_HEAP_I16()[((pollfd + 6) >>> 1) >>> 0] = mask;
    }
    return nonzero;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_readlinkat(dirfd, path, buf, bufsize) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(29, 0, 1, dirfd, path, buf, bufsize);
  path >>>= 0;
  buf >>>= 0;
  bufsize >>>= 0;
  try {
    path = SYSCALLS.getStr(path);
    path = SYSCALLS.calculateAt(dirfd, path);
    if (bufsize <= 0) return -28;
    var ret = FS.readlink(path);
    var len = Math.min(bufsize, lengthBytesUTF8(ret));
    var endChar = GROWABLE_HEAP_I8()[(buf + len) >>> 0];
    stringToUTF8(ret, buf, bufsize + 1);
    GROWABLE_HEAP_I8()[(buf + len) >>> 0] = endChar;
    return len;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_recvfrom(fd, buf, len, flags, addr, addrlen) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(30, 0, 1, fd, buf, len, flags, addr, addrlen);
  buf >>>= 0;
  len >>>= 0;
  addr >>>= 0;
  addrlen >>>= 0;
  try {
    var sock = getSocketFromFD(fd);
    var msg = sock.sock_ops.recvmsg(sock, len);
    if (!msg) return 0;
    if (addr) {
      var errno = writeSockaddr(
        addr,
        sock.family,
        DNS.lookup_name(msg.addr),
        msg.port,
        addrlen
      );
      assert(!errno);
    }
    GROWABLE_HEAP_U8().set(msg.buffer, buf >>> 0);
    return msg.buffer.byteLength;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_renameat(olddirfd, oldpath, newdirfd, newpath) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(31, 0, 1, olddirfd, oldpath, newdirfd, newpath);
  oldpath >>>= 0;
  newpath >>>= 0;
  try {
    oldpath = SYSCALLS.getStr(oldpath);
    newpath = SYSCALLS.getStr(newpath);
    oldpath = SYSCALLS.calculateAt(olddirfd, oldpath);
    newpath = SYSCALLS.calculateAt(newdirfd, newpath);
    FS.rename(oldpath, newpath);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_rmdir(path) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(32, 0, 1, path);
  path >>>= 0;
  try {
    path = SYSCALLS.getStr(path);
    FS.rmdir(path);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_sendto(fd, message, length, flags, addr, addr_len) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(
      33,
      0,
      1,
      fd,
      message,
      length,
      flags,
      addr,
      addr_len
    );
  message >>>= 0;
  length >>>= 0;
  addr >>>= 0;
  addr_len >>>= 0;
  try {
    var sock = getSocketFromFD(fd);
    if (!addr) {
      return FS.write(sock.stream, GROWABLE_HEAP_I8(), message, length);
    }
    var dest = getSocketAddress(addr, addr_len);
    return sock.sock_ops.sendmsg(
      sock,
      GROWABLE_HEAP_I8(),
      message,
      length,
      dest.addr,
      dest.port
    );
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_socket(domain, type, protocol) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(34, 0, 1, domain, type, protocol);
  try {
    var sock = SOCKFS.createSocket(domain, type, protocol);
    assert(sock.stream.fd < 64);
    return sock.stream.fd;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_stat64(path, buf) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(35, 0, 1, path, buf);
  path >>>= 0;
  buf >>>= 0;
  try {
    path = SYSCALLS.getStr(path);
    return SYSCALLS.doStat(FS.stat, path, buf);
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_symlinkat(target, dirfd, linkpath) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(36, 0, 1, target, dirfd, linkpath);
  target >>>= 0;
  linkpath >>>= 0;
  try {
    target = SYSCALLS.getStr(target);
    linkpath = SYSCALLS.getStr(linkpath);
    linkpath = SYSCALLS.calculateAt(dirfd, linkpath);
    FS.symlink(target, linkpath);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function ___syscall_unlinkat(dirfd, path, flags) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(37, 0, 1, dirfd, path, flags);
  path >>>= 0;
  try {
    path = SYSCALLS.getStr(path);
    path = SYSCALLS.calculateAt(dirfd, path);
    if (flags === 0) {
      FS.unlink(path);
    } else if (flags === 512) {
      FS.rmdir(path);
    } else {
      abort('Invalid flags passed to unlinkat');
    }
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
var readI53FromI64 = (ptr) =>
  GROWABLE_HEAP_U32()[(ptr >>> 2) >>> 0] +
  GROWABLE_HEAP_I32()[((ptr + 4) >>> 2) >>> 0] * 4294967296;
function ___syscall_utimensat(dirfd, path, times, flags) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(38, 0, 1, dirfd, path, times, flags);
  path >>>= 0;
  times >>>= 0;
  try {
    path = SYSCALLS.getStr(path);
    assert(flags === 0);
    path = SYSCALLS.calculateAt(dirfd, path, true);
    var now = Date.now(),
      atime,
      mtime;
    if (!times) {
      atime = now;
      mtime = now;
    } else {
      var seconds = readI53FromI64(times);
      var nanoseconds = GROWABLE_HEAP_I32()[((times + 8) >>> 2) >>> 0];
      if (nanoseconds == 1073741823) {
        atime = now;
      } else if (nanoseconds == 1073741822) {
        atime = null;
      } else {
        atime = seconds * 1e3 + nanoseconds / (1e3 * 1e3);
      }
      times += 16;
      seconds = readI53FromI64(times);
      nanoseconds = GROWABLE_HEAP_I32()[((times + 8) >>> 2) >>> 0];
      if (nanoseconds == 1073741823) {
        mtime = now;
      } else if (nanoseconds == 1073741822) {
        mtime = null;
      } else {
        mtime = seconds * 1e3 + nanoseconds / (1e3 * 1e3);
      }
    }
    if ((mtime ?? atime) !== null) {
      FS.utime(path, atime, mtime);
    }
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
var getCppExceptionTag = () => wasmExports['__cpp_exception'];
var getCppExceptionThrownObjectFromWebAssemblyException = (ex) => {
  var unwind_header = ex.getArg(getCppExceptionTag(), 0);
  return ___thrown_object_from_unwind_exception(unwind_header);
};
var getExceptionMessageCommon = (ptr) => {
  var sp = stackSave();
  var type_addr_addr = stackAlloc(4);
  var message_addr_addr = stackAlloc(4);
  ___get_exception_message(ptr, type_addr_addr, message_addr_addr);
  var type_addr = GROWABLE_HEAP_U32()[(type_addr_addr >>> 2) >>> 0];
  var message_addr = GROWABLE_HEAP_U32()[(message_addr_addr >>> 2) >>> 0];
  var type = UTF8ToString(type_addr);
  _free(type_addr);
  var message;
  if (message_addr) {
    message = UTF8ToString(message_addr);
    _free(message_addr);
  }
  stackRestore(sp);
  return [type, message];
};
var getExceptionMessage = (ex) => {
  var ptr = getCppExceptionThrownObjectFromWebAssemblyException(ex);
  return getExceptionMessageCommon(ptr);
};
Module['getExceptionMessage'] = getExceptionMessage;
var ___throw_exception_with_stack_trace = (ex) => {
  var e = new WebAssembly.Exception(getCppExceptionTag(), [ex], {
    traceStack: true,
  });
  e.message = getExceptionMessage(e);
  throw e;
};
var __abort_js = () => abort('native code called abort()');
var createNamedFunction = (name, body) =>
  Object.defineProperty(body, 'name', { value: name });
var emval_freelist = [];
var emval_handles = [];
var BindingError;
var throwBindingError = (message) => {
  throw new BindingError(message);
};
var count_emval_handles = () =>
  emval_handles.length / 2 - 5 - emval_freelist.length;
var init_emval = () => {
  emval_handles.push(0, 1, undefined, 1, null, 1, true, 1, false, 1);
  assert(emval_handles.length === 5 * 2);
  Module['count_emval_handles'] = count_emval_handles;
};
var Emval = {
  toValue: (handle) => {
    if (!handle) {
      throwBindingError('Cannot use deleted val. handle = ' + handle);
    }
    assert(
      handle === 2 || (emval_handles[handle] !== undefined && handle % 2 === 0),
      `invalid handle: ${handle}`
    );
    return emval_handles[handle];
  },
  toHandle: (value) => {
    switch (value) {
      case undefined:
        return 2;
      case null:
        return 4;
      case true:
        return 6;
      case false:
        return 8;
      default: {
        const handle = emval_freelist.pop() || emval_handles.length;
        emval_handles[handle] = value;
        emval_handles[handle + 1] = 1;
        return handle;
      }
    }
  },
};
var extendError = (baseErrorType, errorName) => {
  var errorClass = createNamedFunction(errorName, function (message) {
    this.name = errorName;
    this.message = message;
    var stack = new Error(message).stack;
    if (stack !== undefined) {
      this.stack =
        this.toString() + '\n' + stack.replace(/^Error(:[^\n]*)?\n/, '');
    }
  });
  errorClass.prototype = Object.create(baseErrorType.prototype);
  errorClass.prototype.constructor = errorClass;
  errorClass.prototype.toString = function () {
    if (this.message === undefined) {
      return this.name;
    } else {
      return `${this.name}: ${this.message}`;
    }
  };
  return errorClass;
};
var PureVirtualError;
var embind_init_charCodes = () => {
  var codes = new Array(256);
  for (var i = 0; i < 256; ++i) {
    codes[i] = String.fromCharCode(i);
  }
  embind_charCodes = codes;
};
var embind_charCodes;
var readLatin1String = (ptr) => {
  var ret = '';
  var c = ptr;
  while (GROWABLE_HEAP_U8()[c >>> 0]) {
    ret += embind_charCodes[GROWABLE_HEAP_U8()[c++ >>> 0]];
  }
  return ret;
};
var registeredInstances = {};
var getBasestPointer = (class_, ptr) => {
  if (ptr === undefined) {
    throwBindingError('ptr should not be undefined');
  }
  while (class_.baseClass) {
    ptr = class_.upcast(ptr);
    class_ = class_.baseClass;
  }
  return ptr;
};
var registerInheritedInstance = (class_, ptr, instance) => {
  ptr = getBasestPointer(class_, ptr);
  if (registeredInstances.hasOwnProperty(ptr)) {
    throwBindingError(`Tried to register registered instance: ${ptr}`);
  } else {
    registeredInstances[ptr] = instance;
  }
};
var registeredTypes = {};
var getTypeName = (type) => {
  var ptr = ___getTypeName(type);
  var rv = readLatin1String(ptr);
  _free(ptr);
  return rv;
};
var requireRegisteredType = (rawType, humanName) => {
  var impl = registeredTypes[rawType];
  if (undefined === impl) {
    throwBindingError(`${humanName} has unknown type ${getTypeName(rawType)}`);
  }
  return impl;
};
var unregisterInheritedInstance = (class_, ptr) => {
  ptr = getBasestPointer(class_, ptr);
  if (registeredInstances.hasOwnProperty(ptr)) {
    delete registeredInstances[ptr];
  } else {
    throwBindingError(`Tried to unregister unregistered instance: ${ptr}`);
  }
};
var detachFinalizer = (handle) => {};
var finalizationRegistry = false;
var runDestructor = ($$) => {
  if ($$.smartPtr) {
    $$.smartPtrType.rawDestructor($$.smartPtr);
  } else {
    $$.ptrType.registeredClass.rawDestructor($$.ptr);
  }
};
var releaseClassHandle = ($$) => {
  $$.count.value -= 1;
  var toDelete = 0 === $$.count.value;
  if (toDelete) {
    runDestructor($$);
  }
};
var downcastPointer = (ptr, ptrClass, desiredClass) => {
  if (ptrClass === desiredClass) {
    return ptr;
  }
  if (undefined === desiredClass.baseClass) {
    return null;
  }
  var rv = downcastPointer(ptr, ptrClass, desiredClass.baseClass);
  if (rv === null) {
    return null;
  }
  return desiredClass.downcast(rv);
};
var registeredPointers = {};
var getInheritedInstance = (class_, ptr) => {
  ptr = getBasestPointer(class_, ptr);
  return registeredInstances[ptr];
};
var InternalError;
var throwInternalError = (message) => {
  throw new InternalError(message);
};
var makeClassHandle = (prototype, record) => {
  if (!record.ptrType || !record.ptr) {
    throwInternalError('makeClassHandle requires ptr and ptrType');
  }
  var hasSmartPtrType = !!record.smartPtrType;
  var hasSmartPtr = !!record.smartPtr;
  if (hasSmartPtrType !== hasSmartPtr) {
    throwInternalError('Both smartPtrType and smartPtr must be specified');
  }
  record.count = { value: 1 };
  return attachFinalizer(
    Object.create(prototype, { $$: { value: record, writable: true } })
  );
};
function RegisteredPointer_fromWireType(ptr) {
  var rawPointer = this.getPointee(ptr);
  if (!rawPointer) {
    this.destructor(ptr);
    return null;
  }
  var registeredInstance = getInheritedInstance(
    this.registeredClass,
    rawPointer
  );
  if (undefined !== registeredInstance) {
    if (0 === registeredInstance.$$.count.value) {
      registeredInstance.$$.ptr = rawPointer;
      registeredInstance.$$.smartPtr = ptr;
      return registeredInstance['clone']();
    } else {
      var rv = registeredInstance['clone']();
      this.destructor(ptr);
      return rv;
    }
  }
  function makeDefaultHandle() {
    if (this.isSmartPointer) {
      return makeClassHandle(this.registeredClass.instancePrototype, {
        ptrType: this.pointeeType,
        ptr: rawPointer,
        smartPtrType: this,
        smartPtr: ptr,
      });
    } else {
      return makeClassHandle(this.registeredClass.instancePrototype, {
        ptrType: this,
        ptr,
      });
    }
  }
  var actualType = this.registeredClass.getActualType(rawPointer);
  var registeredPointerRecord = registeredPointers[actualType];
  if (!registeredPointerRecord) {
    return makeDefaultHandle.call(this);
  }
  var toType;
  if (this.isConst) {
    toType = registeredPointerRecord.constPointerType;
  } else {
    toType = registeredPointerRecord.pointerType;
  }
  var dp = downcastPointer(
    rawPointer,
    this.registeredClass,
    toType.registeredClass
  );
  if (dp === null) {
    return makeDefaultHandle.call(this);
  }
  if (this.isSmartPointer) {
    return makeClassHandle(toType.registeredClass.instancePrototype, {
      ptrType: toType,
      ptr: dp,
      smartPtrType: this,
      smartPtr: ptr,
    });
  } else {
    return makeClassHandle(toType.registeredClass.instancePrototype, {
      ptrType: toType,
      ptr: dp,
    });
  }
}
var attachFinalizer = (handle) => {
  if ('undefined' === typeof FinalizationRegistry) {
    attachFinalizer = (handle) => handle;
    return handle;
  }
  finalizationRegistry = new FinalizationRegistry((info) => {
    console.warn(info.leakWarning);
    releaseClassHandle(info.$$);
  });
  attachFinalizer = (handle) => {
    var $$ = handle.$$;
    var hasSmartPtr = !!$$.smartPtr;
    if (hasSmartPtr) {
      var info = { $$ };
      var cls = $$.ptrType.registeredClass;
      var err = new Error(
        `Embind found a leaked C++ instance ${cls.name} <${ptrToString($$.ptr)}>.\n` +
          "We'll free it automatically in this case, but this functionality is not reliable across various environments.\n" +
          "Make sure to invoke .delete() manually once you're done with the instance instead.\n" +
          'Originally allocated'
      );
      if ('captureStackTrace' in Error) {
        Error.captureStackTrace(err, RegisteredPointer_fromWireType);
      }
      info.leakWarning = err.stack.replace(/^Error: /, '');
      finalizationRegistry.register(handle, info, handle);
    }
    return handle;
  };
  detachFinalizer = (handle) => finalizationRegistry.unregister(handle);
  return attachFinalizer(handle);
};
function __embind_create_inheriting_constructor(
  constructorName,
  wrapperType,
  properties
) {
  constructorName >>>= 0;
  wrapperType >>>= 0;
  properties >>>= 0;
  constructorName = readLatin1String(constructorName);
  wrapperType = requireRegisteredType(wrapperType, 'wrapper');
  properties = Emval.toValue(properties);
  var registeredClass = wrapperType.registeredClass;
  var wrapperPrototype = registeredClass.instancePrototype;
  var baseClass = registeredClass.baseClass;
  var baseClassPrototype = baseClass.instancePrototype;
  var baseConstructor = registeredClass.baseClass.constructor;
  var ctor = createNamedFunction(constructorName, function (...args) {
    registeredClass.baseClass.pureVirtualFunctions.forEach(
      function (name) {
        if (this[name] === baseClassPrototype[name]) {
          throw new PureVirtualError(
            `Pure virtual function ${name} must be implemented in JavaScript`
          );
        }
      }.bind(this)
    );
    Object.defineProperty(this, '__parent', { value: wrapperPrototype });
    this['__construct'](...args);
  });
  wrapperPrototype['__construct'] = function __construct(...args) {
    if (this === wrapperPrototype) {
      throwBindingError("Pass correct 'this' to __construct");
    }
    var inner = baseConstructor['implement'](this, ...args);
    detachFinalizer(inner);
    var $$ = inner.$$;
    inner['notifyOnDestruction']();
    $$.preservePointerOnDelete = true;
    Object.defineProperties(this, { $$: { value: $$ } });
    attachFinalizer(this);
    registerInheritedInstance(registeredClass, $$.ptr, this);
  };
  wrapperPrototype['__destruct'] = function __destruct() {
    if (this === wrapperPrototype) {
      throwBindingError("Pass correct 'this' to __destruct");
    }
    detachFinalizer(this);
    unregisterInheritedInstance(registeredClass, this.$$.ptr);
  };
  ctor.prototype = Object.create(wrapperPrototype);
  Object.assign(ctor.prototype, properties);
  return Emval.toHandle(ctor);
}
var structRegistrations = {};
var runDestructors = (destructors) => {
  while (destructors.length) {
    var ptr = destructors.pop();
    var del = destructors.pop();
    del(ptr);
  }
};
function readPointer(pointer) {
  return this['fromWireType'](GROWABLE_HEAP_U32()[(pointer >>> 2) >>> 0]);
}
var awaitingDependencies = {};
var typeDependencies = {};
var whenDependentTypesAreResolved = (
  myTypes,
  dependentTypes,
  getTypeConverters
) => {
  myTypes.forEach((type) => (typeDependencies[type] = dependentTypes));
  function onComplete(typeConverters) {
    var myTypeConverters = getTypeConverters(typeConverters);
    if (myTypeConverters.length !== myTypes.length) {
      throwInternalError('Mismatched type converter count');
    }
    for (var i = 0; i < myTypes.length; ++i) {
      registerType(myTypes[i], myTypeConverters[i]);
    }
  }
  var typeConverters = new Array(dependentTypes.length);
  var unregisteredTypes = [];
  var registered = 0;
  dependentTypes.forEach((dt, i) => {
    if (registeredTypes.hasOwnProperty(dt)) {
      typeConverters[i] = registeredTypes[dt];
    } else {
      unregisteredTypes.push(dt);
      if (!awaitingDependencies.hasOwnProperty(dt)) {
        awaitingDependencies[dt] = [];
      }
      awaitingDependencies[dt].push(() => {
        typeConverters[i] = registeredTypes[dt];
        ++registered;
        if (registered === unregisteredTypes.length) {
          onComplete(typeConverters);
        }
      });
    }
  });
  if (0 === unregisteredTypes.length) {
    onComplete(typeConverters);
  }
};
var __embind_finalize_value_object = function (structType) {
  structType >>>= 0;
  var reg = structRegistrations[structType];
  delete structRegistrations[structType];
  var rawConstructor = reg.rawConstructor;
  var rawDestructor = reg.rawDestructor;
  var fieldRecords = reg.fields;
  var fieldTypes = fieldRecords
    .map((field) => field.getterReturnType)
    .concat(fieldRecords.map((field) => field.setterArgumentType));
  whenDependentTypesAreResolved([structType], fieldTypes, (fieldTypes) => {
    var fields = {};
    fieldRecords.forEach((field, i) => {
      var fieldName = field.fieldName;
      var getterReturnType = fieldTypes[i];
      var getter = field.getter;
      var getterContext = field.getterContext;
      var setterArgumentType = fieldTypes[i + fieldRecords.length];
      var setter = field.setter;
      var setterContext = field.setterContext;
      fields[fieldName] = {
        read: (ptr) =>
          getterReturnType['fromWireType'](getter(getterContext, ptr)),
        write: (ptr, o) => {
          var destructors = [];
          setter(
            setterContext,
            ptr,
            setterArgumentType['toWireType'](destructors, o)
          );
          runDestructors(destructors);
        },
      };
    });
    return [
      {
        name: reg.name,
        fromWireType: (ptr) => {
          var rv = {};
          for (var i in fields) {
            rv[i] = fields[i].read(ptr);
          }
          rawDestructor(ptr);
          return rv;
        },
        toWireType: (destructors, o) => {
          for (var fieldName in fields) {
            if (!(fieldName in o)) {
              throw new TypeError(`Missing field: "${fieldName}"`);
            }
          }
          var ptr = rawConstructor();
          for (fieldName in fields) {
            fields[fieldName].write(ptr, o[fieldName]);
          }
          if (destructors !== null) {
            destructors.push(rawDestructor, ptr);
          }
          return ptr;
        },
        argPackAdvance: GenericWireTypeSize,
        readValueFromPointer: readPointer,
        destructorFunction: rawDestructor,
      },
    ];
  });
};
var embindRepr = (v) => {
  if (v === null) {
    return 'null';
  }
  var t = typeof v;
  if (t === 'object' || t === 'array' || t === 'function') {
    return v.toString();
  } else {
    return '' + v;
  }
};
function sharedRegisterType(rawType, registeredInstance, options = {}) {
  var name = registeredInstance.name;
  if (!rawType) {
    throwBindingError(
      `type "${name}" must have a positive integer typeid pointer`
    );
  }
  if (registeredTypes.hasOwnProperty(rawType)) {
    if (options.ignoreDuplicateRegistrations) {
      return;
    } else {
      throwBindingError(`Cannot register type '${name}' twice`);
    }
  }
  registeredTypes[rawType] = registeredInstance;
  delete typeDependencies[rawType];
  if (awaitingDependencies.hasOwnProperty(rawType)) {
    var callbacks = awaitingDependencies[rawType];
    delete awaitingDependencies[rawType];
    callbacks.forEach((cb) => cb());
  }
}
function registerType(rawType, registeredInstance, options = {}) {
  if (registeredInstance.argPackAdvance === undefined) {
    throw new TypeError(
      'registerType registeredInstance requires argPackAdvance'
    );
  }
  return sharedRegisterType(rawType, registeredInstance, options);
}
var integerReadValueFromPointer = (name, width, signed) => {
  switch (width) {
    case 1:
      return signed
        ? (pointer) => GROWABLE_HEAP_I8()[pointer >>> 0]
        : (pointer) => GROWABLE_HEAP_U8()[pointer >>> 0];
    case 2:
      return signed
        ? (pointer) => GROWABLE_HEAP_I16()[(pointer >>> 1) >>> 0]
        : (pointer) => GROWABLE_HEAP_U16()[(pointer >>> 1) >>> 0];
    case 4:
      return signed
        ? (pointer) => GROWABLE_HEAP_I32()[(pointer >>> 2) >>> 0]
        : (pointer) => GROWABLE_HEAP_U32()[(pointer >>> 2) >>> 0];
    case 8:
      return signed
        ? (pointer) => HEAP64[pointer >>> 3]
        : (pointer) => HEAPU64[pointer >>> 3];
    default:
      throw new TypeError(`invalid integer width (${width}): ${name}`);
  }
};
function __embind_register_bigint(
  primitiveType,
  name,
  size,
  minRange,
  maxRange
) {
  primitiveType >>>= 0;
  name >>>= 0;
  size >>>= 0;
  name = readLatin1String(name);
  var isUnsignedType = name.indexOf('u') != -1;
  if (isUnsignedType) {
    maxRange = (1n << 64n) - 1n;
  }
  registerType(primitiveType, {
    name,
    fromWireType: (value) => value,
    toWireType: function (destructors, value) {
      if (typeof value != 'bigint' && typeof value != 'number') {
        throw new TypeError(
          `Cannot convert "${embindRepr(value)}" to ${this.name}`
        );
      }
      if (typeof value == 'number') {
        value = BigInt(value);
      }
      if (value < minRange || value > maxRange) {
        throw new TypeError(
          `Passing a number "${embindRepr(value)}" from JS side to C/C++ side to an argument of type "${name}", which is outside the valid range [${minRange}, ${maxRange}]!`
        );
      }
      return value;
    },
    argPackAdvance: GenericWireTypeSize,
    readValueFromPointer: integerReadValueFromPointer(
      name,
      size,
      !isUnsignedType
    ),
    destructorFunction: null,
  });
}
var GenericWireTypeSize = 8;
function __embind_register_bool(rawType, name, trueValue, falseValue) {
  rawType >>>= 0;
  name >>>= 0;
  name = readLatin1String(name);
  registerType(rawType, {
    name,
    fromWireType: function (wt) {
      return !!wt;
    },
    toWireType: function (destructors, o) {
      return o ? trueValue : falseValue;
    },
    argPackAdvance: GenericWireTypeSize,
    readValueFromPointer: function (pointer) {
      return this['fromWireType'](GROWABLE_HEAP_U8()[pointer >>> 0]);
    },
    destructorFunction: null,
  });
}
var shallowCopyInternalPointer = (o) => ({
  count: o.count,
  deleteScheduled: o.deleteScheduled,
  preservePointerOnDelete: o.preservePointerOnDelete,
  ptr: o.ptr,
  ptrType: o.ptrType,
  smartPtr: o.smartPtr,
  smartPtrType: o.smartPtrType,
});
var throwInstanceAlreadyDeleted = (obj) => {
  function getInstanceTypeName(handle) {
    return handle.$$.ptrType.registeredClass.name;
  }
  throwBindingError(getInstanceTypeName(obj) + ' instance already deleted');
};
var deletionQueue = [];
var flushPendingDeletes = () => {
  while (deletionQueue.length) {
    var obj = deletionQueue.pop();
    obj.$$.deleteScheduled = false;
    obj['delete']();
  }
};
var delayFunction;
var init_ClassHandle = () => {
  Object.assign(ClassHandle.prototype, {
    isAliasOf(other) {
      if (!(this instanceof ClassHandle)) {
        return false;
      }
      if (!(other instanceof ClassHandle)) {
        return false;
      }
      var leftClass = this.$$.ptrType.registeredClass;
      var left = this.$$.ptr;
      other.$$ = other.$$;
      var rightClass = other.$$.ptrType.registeredClass;
      var right = other.$$.ptr;
      while (leftClass.baseClass) {
        left = leftClass.upcast(left);
        leftClass = leftClass.baseClass;
      }
      while (rightClass.baseClass) {
        right = rightClass.upcast(right);
        rightClass = rightClass.baseClass;
      }
      return leftClass === rightClass && left === right;
    },
    clone() {
      if (!this.$$.ptr) {
        throwInstanceAlreadyDeleted(this);
      }
      if (this.$$.preservePointerOnDelete) {
        this.$$.count.value += 1;
        return this;
      } else {
        var clone = attachFinalizer(
          Object.create(Object.getPrototypeOf(this), {
            $$: { value: shallowCopyInternalPointer(this.$$) },
          })
        );
        clone.$$.count.value += 1;
        clone.$$.deleteScheduled = false;
        return clone;
      }
    },
    delete() {
      if (!this.$$.ptr) {
        throwInstanceAlreadyDeleted(this);
      }
      if (this.$$.deleteScheduled && !this.$$.preservePointerOnDelete) {
        throwBindingError('Object already scheduled for deletion');
      }
      detachFinalizer(this);
      releaseClassHandle(this.$$);
      if (!this.$$.preservePointerOnDelete) {
        this.$$.smartPtr = undefined;
        this.$$.ptr = undefined;
      }
    },
    isDeleted() {
      return !this.$$.ptr;
    },
    deleteLater() {
      if (!this.$$.ptr) {
        throwInstanceAlreadyDeleted(this);
      }
      if (this.$$.deleteScheduled && !this.$$.preservePointerOnDelete) {
        throwBindingError('Object already scheduled for deletion');
      }
      deletionQueue.push(this);
      if (deletionQueue.length === 1 && delayFunction) {
        delayFunction(flushPendingDeletes);
      }
      this.$$.deleteScheduled = true;
      return this;
    },
  });
};
function ClassHandle() {}
var ensureOverloadTable = (proto, methodName, humanName) => {
  if (undefined === proto[methodName].overloadTable) {
    var prevFunc = proto[methodName];
    proto[methodName] = function (...args) {
      if (!proto[methodName].overloadTable.hasOwnProperty(args.length)) {
        throwBindingError(
          `Function '${humanName}' called with an invalid number of arguments (${args.length}) - expects one of (${proto[methodName].overloadTable})!`
        );
      }
      return proto[methodName].overloadTable[args.length].apply(this, args);
    };
    proto[methodName].overloadTable = [];
    proto[methodName].overloadTable[prevFunc.argCount] = prevFunc;
  }
};
var exposePublicSymbol = (name, value, numArguments) => {
  if (Module.hasOwnProperty(name)) {
    if (
      undefined === numArguments ||
      (undefined !== Module[name].overloadTable &&
        undefined !== Module[name].overloadTable[numArguments])
    ) {
      throwBindingError(`Cannot register public name '${name}' twice`);
    }
    ensureOverloadTable(Module, name, name);
    if (Module[name].overloadTable.hasOwnProperty(numArguments)) {
      throwBindingError(
        `Cannot register multiple overloads of a function with the same number of arguments (${numArguments})!`
      );
    }
    Module[name].overloadTable[numArguments] = value;
  } else {
    Module[name] = value;
    Module[name].argCount = numArguments;
  }
};
var char_0 = 48;
var char_9 = 57;
var makeLegalFunctionName = (name) => {
  assert(typeof name === 'string');
  name = name.replace(/[^a-zA-Z0-9_]/g, '$');
  var f = name.charCodeAt(0);
  if (f >= char_0 && f <= char_9) {
    return `_${name}`;
  }
  return name;
};
function RegisteredClass(
  name,
  constructor,
  instancePrototype,
  rawDestructor,
  baseClass,
  getActualType,
  upcast,
  downcast
) {
  this.name = name;
  this.constructor = constructor;
  this.instancePrototype = instancePrototype;
  this.rawDestructor = rawDestructor;
  this.baseClass = baseClass;
  this.getActualType = getActualType;
  this.upcast = upcast;
  this.downcast = downcast;
  this.pureVirtualFunctions = [];
}
var upcastPointer = (ptr, ptrClass, desiredClass) => {
  while (ptrClass !== desiredClass) {
    if (!ptrClass.upcast) {
      throwBindingError(
        `Expected null or instance of ${desiredClass.name}, got an instance of ${ptrClass.name}`
      );
    }
    ptr = ptrClass.upcast(ptr);
    ptrClass = ptrClass.baseClass;
  }
  return ptr;
};
function constNoSmartPtrRawPointerToWireType(destructors, handle) {
  if (handle === null) {
    if (this.isReference) {
      throwBindingError(`null is not a valid ${this.name}`);
    }
    return 0;
  }
  if (!handle.$$) {
    throwBindingError(`Cannot pass "${embindRepr(handle)}" as a ${this.name}`);
  }
  if (!handle.$$.ptr) {
    throwBindingError(
      `Cannot pass deleted object as a pointer of type ${this.name}`
    );
  }
  var handleClass = handle.$$.ptrType.registeredClass;
  var ptr = upcastPointer(handle.$$.ptr, handleClass, this.registeredClass);
  return ptr;
}
function genericPointerToWireType(destructors, handle) {
  var ptr;
  if (handle === null) {
    if (this.isReference) {
      throwBindingError(`null is not a valid ${this.name}`);
    }
    if (this.isSmartPointer) {
      ptr = this.rawConstructor();
      if (destructors !== null) {
        destructors.push(this.rawDestructor, ptr);
      }
      return ptr;
    } else {
      return 0;
    }
  }
  if (!handle || !handle.$$) {
    throwBindingError(`Cannot pass "${embindRepr(handle)}" as a ${this.name}`);
  }
  if (!handle.$$.ptr) {
    throwBindingError(
      `Cannot pass deleted object as a pointer of type ${this.name}`
    );
  }
  if (!this.isConst && handle.$$.ptrType.isConst) {
    throwBindingError(
      `Cannot convert argument of type ${handle.$$.smartPtrType ? handle.$$.smartPtrType.name : handle.$$.ptrType.name} to parameter type ${this.name}`
    );
  }
  var handleClass = handle.$$.ptrType.registeredClass;
  ptr = upcastPointer(handle.$$.ptr, handleClass, this.registeredClass);
  if (this.isSmartPointer) {
    if (undefined === handle.$$.smartPtr) {
      throwBindingError('Passing raw pointer to smart pointer is illegal');
    }
    switch (this.sharingPolicy) {
      case 0:
        if (handle.$$.smartPtrType === this) {
          ptr = handle.$$.smartPtr;
        } else {
          throwBindingError(
            `Cannot convert argument of type ${handle.$$.smartPtrType ? handle.$$.smartPtrType.name : handle.$$.ptrType.name} to parameter type ${this.name}`
          );
        }
        break;
      case 1:
        ptr = handle.$$.smartPtr;
        break;
      case 2:
        if (handle.$$.smartPtrType === this) {
          ptr = handle.$$.smartPtr;
        } else {
          var clonedHandle = handle['clone']();
          ptr = this.rawShare(
            ptr,
            Emval.toHandle(() => clonedHandle['delete']())
          );
          if (destructors !== null) {
            destructors.push(this.rawDestructor, ptr);
          }
        }
        break;
      default:
        throwBindingError('Unsupporting sharing policy');
    }
  }
  return ptr;
}
function nonConstNoSmartPtrRawPointerToWireType(destructors, handle) {
  if (handle === null) {
    if (this.isReference) {
      throwBindingError(`null is not a valid ${this.name}`);
    }
    return 0;
  }
  if (!handle.$$) {
    throwBindingError(`Cannot pass "${embindRepr(handle)}" as a ${this.name}`);
  }
  if (!handle.$$.ptr) {
    throwBindingError(
      `Cannot pass deleted object as a pointer of type ${this.name}`
    );
  }
  if (handle.$$.ptrType.isConst) {
    throwBindingError(
      `Cannot convert argument of type ${handle.$$.ptrType.name} to parameter type ${this.name}`
    );
  }
  var handleClass = handle.$$.ptrType.registeredClass;
  var ptr = upcastPointer(handle.$$.ptr, handleClass, this.registeredClass);
  return ptr;
}
var init_RegisteredPointer = () => {
  Object.assign(RegisteredPointer.prototype, {
    getPointee(ptr) {
      if (this.rawGetPointee) {
        ptr = this.rawGetPointee(ptr);
      }
      return ptr;
    },
    destructor(ptr) {
      this.rawDestructor?.(ptr);
    },
    argPackAdvance: GenericWireTypeSize,
    readValueFromPointer: readPointer,
    fromWireType: RegisteredPointer_fromWireType,
  });
};
function RegisteredPointer(
  name,
  registeredClass,
  isReference,
  isConst,
  isSmartPointer,
  pointeeType,
  sharingPolicy,
  rawGetPointee,
  rawConstructor,
  rawShare,
  rawDestructor
) {
  this.name = name;
  this.registeredClass = registeredClass;
  this.isReference = isReference;
  this.isConst = isConst;
  this.isSmartPointer = isSmartPointer;
  this.pointeeType = pointeeType;
  this.sharingPolicy = sharingPolicy;
  this.rawGetPointee = rawGetPointee;
  this.rawConstructor = rawConstructor;
  this.rawShare = rawShare;
  this.rawDestructor = rawDestructor;
  if (!isSmartPointer && registeredClass.baseClass === undefined) {
    if (isConst) {
      this['toWireType'] = constNoSmartPtrRawPointerToWireType;
      this.destructorFunction = null;
    } else {
      this['toWireType'] = nonConstNoSmartPtrRawPointerToWireType;
      this.destructorFunction = null;
    }
  } else {
    this['toWireType'] = genericPointerToWireType;
  }
}
var replacePublicSymbol = (name, value, numArguments) => {
  if (!Module.hasOwnProperty(name)) {
    throwInternalError('Replacing nonexistent public symbol');
  }
  if (undefined !== Module[name].overloadTable && undefined !== numArguments) {
    Module[name].overloadTable[numArguments] = value;
  } else {
    Module[name] = value;
    Module[name].argCount = numArguments;
  }
};
var dynCall = (sig, ptr, args = []) => {
  assert(getWasmTableEntry(ptr), `missing table entry in dynCall: ${ptr}`);
  var rtn = getWasmTableEntry(ptr)(...args);
  return sig[0] == 'p' ? rtn >>> 0 : rtn;
};
var getDynCaller = (sig, ptr) => {
  assert(
    sig.includes('j') || sig.includes('p'),
    'getDynCaller should only be called with i64 sigs'
  );
  return (...args) => dynCall(sig, ptr, args);
};
var embind__requireFunction = (signature, rawFunction) => {
  signature = readLatin1String(signature);
  function makeDynCaller() {
    if (signature.includes('p')) {
      return getDynCaller(signature, rawFunction);
    }
    return getWasmTableEntry(rawFunction);
  }
  var fp = makeDynCaller();
  if (typeof fp != 'function') {
    throwBindingError(
      `unknown function pointer with signature ${signature}: ${rawFunction}`
    );
  }
  return fp;
};
var UnboundTypeError;
var throwUnboundTypeError = (message, types) => {
  var unboundTypes = [];
  var seen = {};
  function visit(type) {
    if (seen[type]) {
      return;
    }
    if (registeredTypes[type]) {
      return;
    }
    if (typeDependencies[type]) {
      typeDependencies[type].forEach(visit);
      return;
    }
    unboundTypes.push(type);
    seen[type] = true;
  }
  types.forEach(visit);
  throw new UnboundTypeError(
    `${message}: ` + unboundTypes.map(getTypeName).join([', '])
  );
};
function __embind_register_class(
  rawType,
  rawPointerType,
  rawConstPointerType,
  baseClassRawType,
  getActualTypeSignature,
  getActualType,
  upcastSignature,
  upcast,
  downcastSignature,
  downcast,
  name,
  destructorSignature,
  rawDestructor
) {
  rawType >>>= 0;
  rawPointerType >>>= 0;
  rawConstPointerType >>>= 0;
  baseClassRawType >>>= 0;
  getActualTypeSignature >>>= 0;
  getActualType >>>= 0;
  upcastSignature >>>= 0;
  upcast >>>= 0;
  downcastSignature >>>= 0;
  downcast >>>= 0;
  name >>>= 0;
  destructorSignature >>>= 0;
  rawDestructor >>>= 0;
  name = readLatin1String(name);
  getActualType = embind__requireFunction(
    getActualTypeSignature,
    getActualType
  );
  upcast &&= embind__requireFunction(upcastSignature, upcast);
  downcast &&= embind__requireFunction(downcastSignature, downcast);
  rawDestructor = embind__requireFunction(destructorSignature, rawDestructor);
  var legalFunctionName = makeLegalFunctionName(name);
  exposePublicSymbol(legalFunctionName, function () {
    throwUnboundTypeError(`Cannot construct ${name} due to unbound types`, [
      baseClassRawType,
    ]);
  });
  whenDependentTypesAreResolved(
    [rawType, rawPointerType, rawConstPointerType],
    baseClassRawType ? [baseClassRawType] : [],
    (base) => {
      base = base[0];
      var baseClass;
      var basePrototype;
      if (baseClassRawType) {
        baseClass = base.registeredClass;
        basePrototype = baseClass.instancePrototype;
      } else {
        basePrototype = ClassHandle.prototype;
      }
      var constructor = createNamedFunction(name, function (...args) {
        if (Object.getPrototypeOf(this) !== instancePrototype) {
          throw new BindingError("Use 'new' to construct " + name);
        }
        if (undefined === registeredClass.constructor_body) {
          throw new BindingError(name + ' has no accessible constructor');
        }
        var body = registeredClass.constructor_body[args.length];
        if (undefined === body) {
          throw new BindingError(
            `Tried to invoke ctor of ${name} with invalid number of parameters (${args.length}) - expected (${Object.keys(registeredClass.constructor_body).toString()}) parameters instead!`
          );
        }
        return body.apply(this, args);
      });
      var instancePrototype = Object.create(basePrototype, {
        constructor: { value: constructor },
      });
      constructor.prototype = instancePrototype;
      var registeredClass = new RegisteredClass(
        name,
        constructor,
        instancePrototype,
        rawDestructor,
        baseClass,
        getActualType,
        upcast,
        downcast
      );
      if (registeredClass.baseClass) {
        registeredClass.baseClass.__derivedClasses ??= [];
        registeredClass.baseClass.__derivedClasses.push(registeredClass);
      }
      var referenceConverter = new RegisteredPointer(
        name,
        registeredClass,
        true,
        false,
        false
      );
      var pointerConverter = new RegisteredPointer(
        name + '*',
        registeredClass,
        false,
        false,
        false
      );
      var constPointerConverter = new RegisteredPointer(
        name + ' const*',
        registeredClass,
        false,
        true,
        false
      );
      registeredPointers[rawType] = {
        pointerType: pointerConverter,
        constPointerType: constPointerConverter,
      };
      replacePublicSymbol(legalFunctionName, constructor);
      return [referenceConverter, pointerConverter, constPointerConverter];
    }
  );
}
function usesDestructorStack(argTypes) {
  for (var i = 1; i < argTypes.length; ++i) {
    if (argTypes[i] !== null && argTypes[i].destructorFunction === undefined) {
      return true;
    }
  }
  return false;
}
function newFunc(constructor, argumentList) {
  if (!(constructor instanceof Function)) {
    throw new TypeError(
      `new_ called with constructor type ${typeof constructor} which is not a function`
    );
  }
  var dummy = createNamedFunction(
    constructor.name || 'unknownFunctionName',
    function () {}
  );
  dummy.prototype = constructor.prototype;
  var obj = new dummy();
  var r = constructor.apply(obj, argumentList);
  return r instanceof Object ? r : obj;
}
function checkArgCount(
  numArgs,
  minArgs,
  maxArgs,
  humanName,
  throwBindingError
) {
  if (numArgs < minArgs || numArgs > maxArgs) {
    var argCountMessage =
      minArgs == maxArgs ? minArgs : `${minArgs} to ${maxArgs}`;
    throwBindingError(
      `function ${humanName} called with ${numArgs} arguments, expected ${argCountMessage}`
    );
  }
}
function createJsInvoker(argTypes, isClassMethodFunc, returns, isAsync) {
  var needsDestructorStack = usesDestructorStack(argTypes);
  var argCount = argTypes.length - 2;
  var argsList = [];
  var argsListWired = ['fn'];
  if (isClassMethodFunc) {
    argsListWired.push('thisWired');
  }
  for (var i = 0; i < argCount; ++i) {
    argsList.push(`arg${i}`);
    argsListWired.push(`arg${i}Wired`);
  }
  argsList = argsList.join(',');
  argsListWired = argsListWired.join(',');
  var invokerFnBody = `return function (${argsList}) {\n`;
  invokerFnBody +=
    'checkArgCount(arguments.length, minArgs, maxArgs, humanName, throwBindingError);\n';
  if (needsDestructorStack) {
    invokerFnBody += 'var destructors = [];\n';
  }
  var dtorStack = needsDestructorStack ? 'destructors' : 'null';
  var args1 = [
    'humanName',
    'throwBindingError',
    'invoker',
    'fn',
    'runDestructors',
    'retType',
    'classParam',
  ];
  if (isClassMethodFunc) {
    invokerFnBody += `var thisWired = classParam['toWireType'](${dtorStack}, this);\n`;
  }
  for (var i = 0; i < argCount; ++i) {
    invokerFnBody += `var arg${i}Wired = argType${i}['toWireType'](${dtorStack}, arg${i});\n`;
    args1.push(`argType${i}`);
  }
  invokerFnBody +=
    (returns || isAsync ? 'var rv = ' : '') + `invoker(${argsListWired});\n`;
  if (needsDestructorStack) {
    invokerFnBody += 'runDestructors(destructors);\n';
  } else {
    for (var i = isClassMethodFunc ? 1 : 2; i < argTypes.length; ++i) {
      var paramName = i === 1 ? 'thisWired' : 'arg' + (i - 2) + 'Wired';
      if (argTypes[i].destructorFunction !== null) {
        invokerFnBody += `${paramName}_dtor(${paramName});\n`;
        args1.push(`${paramName}_dtor`);
      }
    }
  }
  if (returns) {
    invokerFnBody +=
      "var ret = retType['fromWireType'](rv);\n" + 'return ret;\n';
  } else {
  }
  invokerFnBody += '}\n';
  args1.push('checkArgCount', 'minArgs', 'maxArgs');
  invokerFnBody = `if (arguments.length !== ${args1.length}){ throw new Error(humanName + "Expected ${args1.length} closure arguments " + arguments.length + " given."); }\n${invokerFnBody}`;
  return [args1, invokerFnBody];
}
function getRequiredArgCount(argTypes) {
  var requiredArgCount = argTypes.length - 2;
  for (var i = argTypes.length - 1; i >= 2; --i) {
    if (!argTypes[i].optional) {
      break;
    }
    requiredArgCount--;
  }
  return requiredArgCount;
}
function craftInvokerFunction(
  humanName,
  argTypes,
  classType,
  cppInvokerFunc,
  cppTargetFunc,
  isAsync
) {
  var argCount = argTypes.length;
  if (argCount < 2) {
    throwBindingError(
      "argTypes array size mismatch! Must at least get return value and 'this' types!"
    );
  }
  assert(!isAsync, 'Async bindings are only supported with JSPI.');
  var isClassMethodFunc = argTypes[1] !== null && classType !== null;
  var needsDestructorStack = usesDestructorStack(argTypes);
  var returns = argTypes[0].name !== 'void';
  var expectedArgCount = argCount - 2;
  var minArgs = getRequiredArgCount(argTypes);
  var closureArgs = [
    humanName,
    throwBindingError,
    cppInvokerFunc,
    cppTargetFunc,
    runDestructors,
    argTypes[0],
    argTypes[1],
  ];
  for (var i = 0; i < argCount - 2; ++i) {
    closureArgs.push(argTypes[i + 2]);
  }
  if (!needsDestructorStack) {
    for (var i = isClassMethodFunc ? 1 : 2; i < argTypes.length; ++i) {
      if (argTypes[i].destructorFunction !== null) {
        closureArgs.push(argTypes[i].destructorFunction);
      }
    }
  }
  closureArgs.push(checkArgCount, minArgs, expectedArgCount);
  let [args, invokerFnBody] = createJsInvoker(
    argTypes,
    isClassMethodFunc,
    returns,
    isAsync
  );
  args.push(invokerFnBody);
  var invokerFn = newFunc(Function, args)(...closureArgs);
  return createNamedFunction(humanName, invokerFn);
}
var heap32VectorToArray = (count, firstElement) => {
  var array = [];
  for (var i = 0; i < count; i++) {
    array.push(GROWABLE_HEAP_U32()[((firstElement + i * 4) >>> 2) >>> 0]);
  }
  return array;
};
var getFunctionName = (signature) => {
  signature = signature.trim();
  const argsIndex = signature.indexOf('(');
  if (argsIndex !== -1) {
    assert(
      signature[signature.length - 1] == ')',
      'Parentheses for argument names should match.'
    );
    return signature.substr(0, argsIndex);
  } else {
    return signature;
  }
};
var __embind_register_class_class_function = function (
  rawClassType,
  methodName,
  argCount,
  rawArgTypesAddr,
  invokerSignature,
  rawInvoker,
  fn,
  isAsync,
  isNonnullReturn
) {
  rawClassType >>>= 0;
  methodName >>>= 0;
  rawArgTypesAddr >>>= 0;
  invokerSignature >>>= 0;
  rawInvoker >>>= 0;
  fn >>>= 0;
  var rawArgTypes = heap32VectorToArray(argCount, rawArgTypesAddr);
  methodName = readLatin1String(methodName);
  methodName = getFunctionName(methodName);
  rawInvoker = embind__requireFunction(invokerSignature, rawInvoker);
  whenDependentTypesAreResolved([], [rawClassType], (classType) => {
    classType = classType[0];
    var humanName = `${classType.name}.${methodName}`;
    function unboundTypesHandler() {
      throwUnboundTypeError(
        `Cannot call ${humanName} due to unbound types`,
        rawArgTypes
      );
    }
    if (methodName.startsWith('@@')) {
      methodName = Symbol[methodName.substring(2)];
    }
    var proto = classType.registeredClass.constructor;
    if (undefined === proto[methodName]) {
      unboundTypesHandler.argCount = argCount - 1;
      proto[methodName] = unboundTypesHandler;
    } else {
      ensureOverloadTable(proto, methodName, humanName);
      proto[methodName].overloadTable[argCount - 1] = unboundTypesHandler;
    }
    whenDependentTypesAreResolved([], rawArgTypes, (argTypes) => {
      var invokerArgsArray = [argTypes[0], null].concat(argTypes.slice(1));
      var func = craftInvokerFunction(
        humanName,
        invokerArgsArray,
        null,
        rawInvoker,
        fn,
        isAsync
      );
      if (undefined === proto[methodName].overloadTable) {
        func.argCount = argCount - 1;
        proto[methodName] = func;
      } else {
        proto[methodName].overloadTable[argCount - 1] = func;
      }
      if (classType.registeredClass.__derivedClasses) {
        for (const derivedClass of classType.registeredClass.__derivedClasses) {
          if (!derivedClass.constructor.hasOwnProperty(methodName)) {
            derivedClass.constructor[methodName] = func;
          }
        }
      }
      return [];
    });
    return [];
  });
};
var __embind_register_class_constructor = function (
  rawClassType,
  argCount,
  rawArgTypesAddr,
  invokerSignature,
  invoker,
  rawConstructor
) {
  rawClassType >>>= 0;
  rawArgTypesAddr >>>= 0;
  invokerSignature >>>= 0;
  invoker >>>= 0;
  rawConstructor >>>= 0;
  assert(argCount > 0);
  var rawArgTypes = heap32VectorToArray(argCount, rawArgTypesAddr);
  invoker = embind__requireFunction(invokerSignature, invoker);
  whenDependentTypesAreResolved([], [rawClassType], (classType) => {
    classType = classType[0];
    var humanName = `constructor ${classType.name}`;
    if (undefined === classType.registeredClass.constructor_body) {
      classType.registeredClass.constructor_body = [];
    }
    if (
      undefined !== classType.registeredClass.constructor_body[argCount - 1]
    ) {
      throw new BindingError(
        `Cannot register multiple constructors with identical number of parameters (${argCount - 1}) for class '${classType.name}'! Overload resolution is currently only performed using the parameter count, not actual type info!`
      );
    }
    classType.registeredClass.constructor_body[argCount - 1] = () => {
      throwUnboundTypeError(
        `Cannot construct ${classType.name} due to unbound types`,
        rawArgTypes
      );
    };
    whenDependentTypesAreResolved([], rawArgTypes, (argTypes) => {
      argTypes.splice(1, 0, null);
      classType.registeredClass.constructor_body[argCount - 1] =
        craftInvokerFunction(
          humanName,
          argTypes,
          null,
          invoker,
          rawConstructor
        );
      return [];
    });
    return [];
  });
};
var __embind_register_class_function = function (
  rawClassType,
  methodName,
  argCount,
  rawArgTypesAddr,
  invokerSignature,
  rawInvoker,
  context,
  isPureVirtual,
  isAsync,
  isNonnullReturn
) {
  rawClassType >>>= 0;
  methodName >>>= 0;
  rawArgTypesAddr >>>= 0;
  invokerSignature >>>= 0;
  rawInvoker >>>= 0;
  context >>>= 0;
  var rawArgTypes = heap32VectorToArray(argCount, rawArgTypesAddr);
  methodName = readLatin1String(methodName);
  methodName = getFunctionName(methodName);
  rawInvoker = embind__requireFunction(invokerSignature, rawInvoker);
  whenDependentTypesAreResolved([], [rawClassType], (classType) => {
    classType = classType[0];
    var humanName = `${classType.name}.${methodName}`;
    if (methodName.startsWith('@@')) {
      methodName = Symbol[methodName.substring(2)];
    }
    if (isPureVirtual) {
      classType.registeredClass.pureVirtualFunctions.push(methodName);
    }
    function unboundTypesHandler() {
      throwUnboundTypeError(
        `Cannot call ${humanName} due to unbound types`,
        rawArgTypes
      );
    }
    var proto = classType.registeredClass.instancePrototype;
    var method = proto[methodName];
    if (
      undefined === method ||
      (undefined === method.overloadTable &&
        method.className !== classType.name &&
        method.argCount === argCount - 2)
    ) {
      unboundTypesHandler.argCount = argCount - 2;
      unboundTypesHandler.className = classType.name;
      proto[methodName] = unboundTypesHandler;
    } else {
      ensureOverloadTable(proto, methodName, humanName);
      proto[methodName].overloadTable[argCount - 2] = unboundTypesHandler;
    }
    whenDependentTypesAreResolved([], rawArgTypes, (argTypes) => {
      var memberFunction = craftInvokerFunction(
        humanName,
        argTypes,
        classType,
        rawInvoker,
        context,
        isAsync
      );
      if (undefined === proto[methodName].overloadTable) {
        memberFunction.argCount = argCount - 2;
        proto[methodName] = memberFunction;
      } else {
        proto[methodName].overloadTable[argCount - 2] = memberFunction;
      }
      return [];
    });
    return [];
  });
};
var validateThis = (this_, classType, humanName) => {
  if (!(this_ instanceof Object)) {
    throwBindingError(`${humanName} with invalid "this": ${this_}`);
  }
  if (!(this_ instanceof classType.registeredClass.constructor)) {
    throwBindingError(
      `${humanName} incompatible with "this" of type ${this_.constructor.name}`
    );
  }
  if (!this_.$$.ptr) {
    throwBindingError(
      `cannot call emscripten binding method ${humanName} on deleted object`
    );
  }
  return upcastPointer(
    this_.$$.ptr,
    this_.$$.ptrType.registeredClass,
    classType.registeredClass
  );
};
var __embind_register_class_property = function (
  classType,
  fieldName,
  getterReturnType,
  getterSignature,
  getter,
  getterContext,
  setterArgumentType,
  setterSignature,
  setter,
  setterContext
) {
  classType >>>= 0;
  fieldName >>>= 0;
  getterReturnType >>>= 0;
  getterSignature >>>= 0;
  getter >>>= 0;
  getterContext >>>= 0;
  setterArgumentType >>>= 0;
  setterSignature >>>= 0;
  setter >>>= 0;
  setterContext >>>= 0;
  fieldName = readLatin1String(fieldName);
  getter = embind__requireFunction(getterSignature, getter);
  whenDependentTypesAreResolved([], [classType], (classType) => {
    classType = classType[0];
    var humanName = `${classType.name}.${fieldName}`;
    var desc = {
      get() {
        throwUnboundTypeError(
          `Cannot access ${humanName} due to unbound types`,
          [getterReturnType, setterArgumentType]
        );
      },
      enumerable: true,
      configurable: true,
    };
    if (setter) {
      desc.set = () =>
        throwUnboundTypeError(
          `Cannot access ${humanName} due to unbound types`,
          [getterReturnType, setterArgumentType]
        );
    } else {
      desc.set = (v) =>
        throwBindingError(humanName + ' is a read-only property');
    }
    Object.defineProperty(
      classType.registeredClass.instancePrototype,
      fieldName,
      desc
    );
    whenDependentTypesAreResolved(
      [],
      setter ? [getterReturnType, setterArgumentType] : [getterReturnType],
      (types) => {
        var getterReturnType = types[0];
        var desc = {
          get() {
            var ptr = validateThis(this, classType, humanName + ' getter');
            return getterReturnType['fromWireType'](getter(getterContext, ptr));
          },
          enumerable: true,
        };
        if (setter) {
          setter = embind__requireFunction(setterSignature, setter);
          var setterArgumentType = types[1];
          desc.set = function (v) {
            var ptr = validateThis(this, classType, humanName + ' setter');
            var destructors = [];
            setter(
              setterContext,
              ptr,
              setterArgumentType['toWireType'](destructors, v)
            );
            runDestructors(destructors);
          };
        }
        Object.defineProperty(
          classType.registeredClass.instancePrototype,
          fieldName,
          desc
        );
        return [];
      }
    );
    return [];
  });
};
function __emval_decref(handle) {
  handle >>>= 0;
  if (handle > 9 && 0 === --emval_handles[handle + 1]) {
    assert(
      emval_handles[handle] !== undefined,
      `Decref for unallocated handle.`
    );
    emval_handles[handle] = undefined;
    emval_freelist.push(handle);
  }
}
var EmValType = {
  name: 'emscripten::val',
  fromWireType: (handle) => {
    var rv = Emval.toValue(handle);
    __emval_decref(handle);
    return rv;
  },
  toWireType: (destructors, value) => Emval.toHandle(value),
  argPackAdvance: GenericWireTypeSize,
  readValueFromPointer: readPointer,
  destructorFunction: null,
};
function __embind_register_emval(rawType) {
  rawType >>>= 0;
  return registerType(rawType, EmValType);
}
var enumReadValueFromPointer = (name, width, signed) => {
  switch (width) {
    case 1:
      return signed
        ? function (pointer) {
            return this['fromWireType'](GROWABLE_HEAP_I8()[pointer >>> 0]);
          }
        : function (pointer) {
            return this['fromWireType'](GROWABLE_HEAP_U8()[pointer >>> 0]);
          };
    case 2:
      return signed
        ? function (pointer) {
            return this['fromWireType'](
              GROWABLE_HEAP_I16()[(pointer >>> 1) >>> 0]
            );
          }
        : function (pointer) {
            return this['fromWireType'](
              GROWABLE_HEAP_U16()[(pointer >>> 1) >>> 0]
            );
          };
    case 4:
      return signed
        ? function (pointer) {
            return this['fromWireType'](
              GROWABLE_HEAP_I32()[(pointer >>> 2) >>> 0]
            );
          }
        : function (pointer) {
            return this['fromWireType'](
              GROWABLE_HEAP_U32()[(pointer >>> 2) >>> 0]
            );
          };
    default:
      throw new TypeError(`invalid integer width (${width}): ${name}`);
  }
};
function __embind_register_enum(rawType, name, size, isSigned) {
  rawType >>>= 0;
  name >>>= 0;
  size >>>= 0;
  name = readLatin1String(name);
  function ctor() {}
  ctor.values = {};
  registerType(rawType, {
    name,
    constructor: ctor,
    fromWireType: function (c) {
      return this.constructor.values[c];
    },
    toWireType: (destructors, c) => c.value,
    argPackAdvance: GenericWireTypeSize,
    readValueFromPointer: enumReadValueFromPointer(name, size, isSigned),
    destructorFunction: null,
  });
  exposePublicSymbol(name, ctor);
}
function __embind_register_enum_value(rawEnumType, name, enumValue) {
  rawEnumType >>>= 0;
  name >>>= 0;
  var enumType = requireRegisteredType(rawEnumType, 'enum');
  name = readLatin1String(name);
  var Enum = enumType.constructor;
  var Value = Object.create(enumType.constructor.prototype, {
    value: { value: enumValue },
    constructor: {
      value: createNamedFunction(`${enumType.name}_${name}`, function () {}),
    },
  });
  Enum.values[enumValue] = Value;
  Enum[name] = Value;
}
var floatReadValueFromPointer = (name, width) => {
  switch (width) {
    case 4:
      return function (pointer) {
        return this['fromWireType'](GROWABLE_HEAP_F32()[(pointer >>> 2) >>> 0]);
      };
    case 8:
      return function (pointer) {
        return this['fromWireType'](GROWABLE_HEAP_F64()[(pointer >>> 3) >>> 0]);
      };
    default:
      throw new TypeError(`invalid float width (${width}): ${name}`);
  }
};
var __embind_register_float = function (rawType, name, size) {
  rawType >>>= 0;
  name >>>= 0;
  size >>>= 0;
  name = readLatin1String(name);
  registerType(rawType, {
    name,
    fromWireType: (value) => value,
    toWireType: (destructors, value) => {
      if (typeof value != 'number' && typeof value != 'boolean') {
        throw new TypeError(
          `Cannot convert ${embindRepr(value)} to ${this.name}`
        );
      }
      return value;
    },
    argPackAdvance: GenericWireTypeSize,
    readValueFromPointer: floatReadValueFromPointer(name, size),
    destructorFunction: null,
  });
};
function __embind_register_function(
  name,
  argCount,
  rawArgTypesAddr,
  signature,
  rawInvoker,
  fn,
  isAsync,
  isNonnullReturn
) {
  name >>>= 0;
  rawArgTypesAddr >>>= 0;
  signature >>>= 0;
  rawInvoker >>>= 0;
  fn >>>= 0;
  var argTypes = heap32VectorToArray(argCount, rawArgTypesAddr);
  name = readLatin1String(name);
  name = getFunctionName(name);
  rawInvoker = embind__requireFunction(signature, rawInvoker);
  exposePublicSymbol(
    name,
    function () {
      throwUnboundTypeError(
        `Cannot call ${name} due to unbound types`,
        argTypes
      );
    },
    argCount - 1
  );
  whenDependentTypesAreResolved([], argTypes, (argTypes) => {
    var invokerArgsArray = [argTypes[0], null].concat(argTypes.slice(1));
    replacePublicSymbol(
      name,
      craftInvokerFunction(
        name,
        invokerArgsArray,
        null,
        rawInvoker,
        fn,
        isAsync
      ),
      argCount - 1
    );
    return [];
  });
}
function __embind_register_integer(
  primitiveType,
  name,
  size,
  minRange,
  maxRange
) {
  primitiveType >>>= 0;
  name >>>= 0;
  size >>>= 0;
  name = readLatin1String(name);
  if (maxRange === -1) {
    maxRange = 4294967295;
  }
  var fromWireType = (value) => value;
  if (minRange === 0) {
    var bitshift = 32 - 8 * size;
    fromWireType = (value) => (value << bitshift) >>> bitshift;
  }
  var isUnsignedType = name.includes('unsigned');
  var checkAssertions = (value, toTypeName) => {
    if (typeof value != 'number' && typeof value != 'boolean') {
      throw new TypeError(
        `Cannot convert "${embindRepr(value)}" to ${toTypeName}`
      );
    }
    if (value < minRange || value > maxRange) {
      throw new TypeError(
        `Passing a number "${embindRepr(value)}" from JS side to C/C++ side to an argument of type "${name}", which is outside the valid range [${minRange}, ${maxRange}]!`
      );
    }
  };
  var toWireType;
  if (isUnsignedType) {
    toWireType = function (destructors, value) {
      checkAssertions(value, this.name);
      return value >>> 0;
    };
  } else {
    toWireType = function (destructors, value) {
      checkAssertions(value, this.name);
      return value;
    };
  }
  registerType(primitiveType, {
    name,
    fromWireType,
    toWireType,
    argPackAdvance: GenericWireTypeSize,
    readValueFromPointer: integerReadValueFromPointer(
      name,
      size,
      minRange !== 0
    ),
    destructorFunction: null,
  });
}
function __embind_register_memory_view(rawType, dataTypeIndex, name) {
  rawType >>>= 0;
  name >>>= 0;
  var typeMapping = [
    Int8Array,
    Uint8Array,
    Int16Array,
    Uint16Array,
    Int32Array,
    Uint32Array,
    Float32Array,
    Float64Array,
    BigInt64Array,
    BigUint64Array,
  ];
  var TA = typeMapping[dataTypeIndex];
  function decodeMemoryView(handle) {
    var size = GROWABLE_HEAP_U32()[(handle >>> 2) >>> 0];
    var data = GROWABLE_HEAP_U32()[((handle + 4) >>> 2) >>> 0];
    return new TA(GROWABLE_HEAP_I8().buffer, data, size);
  }
  name = readLatin1String(name);
  registerType(
    rawType,
    {
      name,
      fromWireType: decodeMemoryView,
      argPackAdvance: GenericWireTypeSize,
      readValueFromPointer: decodeMemoryView,
    },
    { ignoreDuplicateRegistrations: true }
  );
}
var __embind_register_smart_ptr = function (
  rawType,
  rawPointeeType,
  name,
  sharingPolicy,
  getPointeeSignature,
  rawGetPointee,
  constructorSignature,
  rawConstructor,
  shareSignature,
  rawShare,
  destructorSignature,
  rawDestructor
) {
  rawType >>>= 0;
  rawPointeeType >>>= 0;
  name >>>= 0;
  getPointeeSignature >>>= 0;
  rawGetPointee >>>= 0;
  constructorSignature >>>= 0;
  rawConstructor >>>= 0;
  shareSignature >>>= 0;
  rawShare >>>= 0;
  destructorSignature >>>= 0;
  rawDestructor >>>= 0;
  name = readLatin1String(name);
  rawGetPointee = embind__requireFunction(getPointeeSignature, rawGetPointee);
  rawConstructor = embind__requireFunction(
    constructorSignature,
    rawConstructor
  );
  rawShare = embind__requireFunction(shareSignature, rawShare);
  rawDestructor = embind__requireFunction(destructorSignature, rawDestructor);
  whenDependentTypesAreResolved([rawType], [rawPointeeType], (pointeeType) => {
    pointeeType = pointeeType[0];
    var registeredPointer = new RegisteredPointer(
      name,
      pointeeType.registeredClass,
      false,
      false,
      true,
      pointeeType,
      sharingPolicy,
      rawGetPointee,
      rawConstructor,
      rawShare,
      rawDestructor
    );
    return [registeredPointer];
  });
};
function __embind_register_std_string(rawType, name) {
  rawType >>>= 0;
  name >>>= 0;
  name = readLatin1String(name);
  var stdStringIsUTF8 = true;
  registerType(rawType, {
    name,
    fromWireType(value) {
      var length = GROWABLE_HEAP_U32()[(value >>> 2) >>> 0];
      var payload = value + 4;
      var str;
      if (stdStringIsUTF8) {
        var decodeStartPtr = payload;
        for (var i = 0; i <= length; ++i) {
          var currentBytePtr = payload + i;
          if (i == length || GROWABLE_HEAP_U8()[currentBytePtr >>> 0] == 0) {
            var maxRead = currentBytePtr - decodeStartPtr;
            var stringSegment = UTF8ToString(decodeStartPtr, maxRead);
            if (str === undefined) {
              str = stringSegment;
            } else {
              str += String.fromCharCode(0);
              str += stringSegment;
            }
            decodeStartPtr = currentBytePtr + 1;
          }
        }
      } else {
        var a = new Array(length);
        for (var i = 0; i < length; ++i) {
          a[i] = String.fromCharCode(GROWABLE_HEAP_U8()[(payload + i) >>> 0]);
        }
        str = a.join('');
      }
      _free(value);
      return str;
    },
    toWireType(destructors, value) {
      if (value instanceof ArrayBuffer) {
        value = new Uint8Array(value);
      }
      var length;
      var valueIsOfTypeString = typeof value == 'string';
      if (
        !(
          valueIsOfTypeString ||
          value instanceof Uint8Array ||
          value instanceof Uint8ClampedArray ||
          value instanceof Int8Array
        )
      ) {
        throwBindingError('Cannot pass non-string to std::string');
      }
      if (stdStringIsUTF8 && valueIsOfTypeString) {
        length = lengthBytesUTF8(value);
      } else {
        length = value.length;
      }
      var base = _malloc(4 + length + 1);
      var ptr = base + 4;
      GROWABLE_HEAP_U32()[(base >>> 2) >>> 0] = length;
      if (stdStringIsUTF8 && valueIsOfTypeString) {
        stringToUTF8(value, ptr, length + 1);
      } else {
        if (valueIsOfTypeString) {
          for (var i = 0; i < length; ++i) {
            var charCode = value.charCodeAt(i);
            if (charCode > 255) {
              _free(ptr);
              throwBindingError(
                'String has UTF-16 code units that do not fit in 8 bits'
              );
            }
            GROWABLE_HEAP_U8()[(ptr + i) >>> 0] = charCode;
          }
        } else {
          for (var i = 0; i < length; ++i) {
            GROWABLE_HEAP_U8()[(ptr + i) >>> 0] = value[i];
          }
        }
      }
      if (destructors !== null) {
        destructors.push(_free, base);
      }
      return base;
    },
    argPackAdvance: GenericWireTypeSize,
    readValueFromPointer: readPointer,
    destructorFunction(ptr) {
      _free(ptr);
    },
  });
}
var UTF16Decoder =
  typeof TextDecoder != 'undefined' ? new TextDecoder('utf-16le') : undefined;
var UTF16ToString = (ptr, maxBytesToRead) => {
  assert(
    ptr % 2 == 0,
    'Pointer passed to UTF16ToString must be aligned to two bytes!'
  );
  var endPtr = ptr;
  var idx = endPtr >> 1;
  var maxIdx = idx + maxBytesToRead / 2;
  while (!(idx >= maxIdx) && GROWABLE_HEAP_U16()[idx >>> 0]) ++idx;
  endPtr = idx << 1;
  if (endPtr - ptr > 32 && UTF16Decoder)
    return UTF16Decoder.decode(GROWABLE_HEAP_U8().slice(ptr, endPtr));
  var str = '';
  for (var i = 0; !(i >= maxBytesToRead / 2); ++i) {
    var codeUnit = GROWABLE_HEAP_I16()[((ptr + i * 2) >>> 1) >>> 0];
    if (codeUnit == 0) break;
    str += String.fromCharCode(codeUnit);
  }
  return str;
};
var stringToUTF16 = (str, outPtr, maxBytesToWrite) => {
  assert(
    outPtr % 2 == 0,
    'Pointer passed to stringToUTF16 must be aligned to two bytes!'
  );
  assert(
    typeof maxBytesToWrite == 'number',
    'stringToUTF16(str, outPtr, maxBytesToWrite) is missing the third parameter that specifies the length of the output buffer!'
  );
  maxBytesToWrite ??= 2147483647;
  if (maxBytesToWrite < 2) return 0;
  maxBytesToWrite -= 2;
  var startPtr = outPtr;
  var numCharsToWrite =
    maxBytesToWrite < str.length * 2 ? maxBytesToWrite / 2 : str.length;
  for (var i = 0; i < numCharsToWrite; ++i) {
    var codeUnit = str.charCodeAt(i);
    GROWABLE_HEAP_I16()[(outPtr >>> 1) >>> 0] = codeUnit;
    outPtr += 2;
  }
  GROWABLE_HEAP_I16()[(outPtr >>> 1) >>> 0] = 0;
  return outPtr - startPtr;
};
var lengthBytesUTF16 = (str) => str.length * 2;
var UTF32ToString = (ptr, maxBytesToRead) => {
  assert(
    ptr % 4 == 0,
    'Pointer passed to UTF32ToString must be aligned to four bytes!'
  );
  var i = 0;
  var str = '';
  while (!(i >= maxBytesToRead / 4)) {
    var utf32 = GROWABLE_HEAP_I32()[((ptr + i * 4) >>> 2) >>> 0];
    if (utf32 == 0) break;
    ++i;
    if (utf32 >= 65536) {
      var ch = utf32 - 65536;
      str += String.fromCharCode(55296 | (ch >> 10), 56320 | (ch & 1023));
    } else {
      str += String.fromCharCode(utf32);
    }
  }
  return str;
};
var stringToUTF32 = (str, outPtr, maxBytesToWrite) => {
  outPtr >>>= 0;
  assert(
    outPtr % 4 == 0,
    'Pointer passed to stringToUTF32 must be aligned to four bytes!'
  );
  assert(
    typeof maxBytesToWrite == 'number',
    'stringToUTF32(str, outPtr, maxBytesToWrite) is missing the third parameter that specifies the length of the output buffer!'
  );
  maxBytesToWrite ??= 2147483647;
  if (maxBytesToWrite < 4) return 0;
  var startPtr = outPtr;
  var endPtr = startPtr + maxBytesToWrite - 4;
  for (var i = 0; i < str.length; ++i) {
    var codeUnit = str.charCodeAt(i);
    if (codeUnit >= 55296 && codeUnit <= 57343) {
      var trailSurrogate = str.charCodeAt(++i);
      codeUnit = (65536 + ((codeUnit & 1023) << 10)) | (trailSurrogate & 1023);
    }
    GROWABLE_HEAP_I32()[(outPtr >>> 2) >>> 0] = codeUnit;
    outPtr += 4;
    if (outPtr + 4 > endPtr) break;
  }
  GROWABLE_HEAP_I32()[(outPtr >>> 2) >>> 0] = 0;
  return outPtr - startPtr;
};
var lengthBytesUTF32 = (str) => {
  var len = 0;
  for (var i = 0; i < str.length; ++i) {
    var codeUnit = str.charCodeAt(i);
    if (codeUnit >= 55296 && codeUnit <= 57343) ++i;
    len += 4;
  }
  return len;
};
var __embind_register_std_wstring = function (rawType, charSize, name) {
  rawType >>>= 0;
  charSize >>>= 0;
  name >>>= 0;
  name = readLatin1String(name);
  var decodeString, encodeString, readCharAt, lengthBytesUTF;
  if (charSize === 2) {
    decodeString = UTF16ToString;
    encodeString = stringToUTF16;
    lengthBytesUTF = lengthBytesUTF16;
    readCharAt = (pointer) => GROWABLE_HEAP_U16()[(pointer >>> 1) >>> 0];
  } else if (charSize === 4) {
    decodeString = UTF32ToString;
    encodeString = stringToUTF32;
    lengthBytesUTF = lengthBytesUTF32;
    readCharAt = (pointer) => GROWABLE_HEAP_U32()[(pointer >>> 2) >>> 0];
  }
  registerType(rawType, {
    name,
    fromWireType: (value) => {
      var length = GROWABLE_HEAP_U32()[(value >>> 2) >>> 0];
      var str;
      var decodeStartPtr = value + 4;
      for (var i = 0; i <= length; ++i) {
        var currentBytePtr = value + 4 + i * charSize;
        if (i == length || readCharAt(currentBytePtr) == 0) {
          var maxReadBytes = currentBytePtr - decodeStartPtr;
          var stringSegment = decodeString(decodeStartPtr, maxReadBytes);
          if (str === undefined) {
            str = stringSegment;
          } else {
            str += String.fromCharCode(0);
            str += stringSegment;
          }
          decodeStartPtr = currentBytePtr + charSize;
        }
      }
      _free(value);
      return str;
    },
    toWireType: (destructors, value) => {
      if (!(typeof value == 'string')) {
        throwBindingError(`Cannot pass non-string to C++ string type ${name}`);
      }
      var length = lengthBytesUTF(value);
      var ptr = _malloc(4 + length + charSize);
      GROWABLE_HEAP_U32()[(ptr >>> 2) >>> 0] = length / charSize;
      encodeString(value, ptr + 4, length + charSize);
      if (destructors !== null) {
        destructors.push(_free, ptr);
      }
      return ptr;
    },
    argPackAdvance: GenericWireTypeSize,
    readValueFromPointer: readPointer,
    destructorFunction(ptr) {
      _free(ptr);
    },
  });
};
function __embind_register_value_object(
  rawType,
  name,
  constructorSignature,
  rawConstructor,
  destructorSignature,
  rawDestructor
) {
  rawType >>>= 0;
  name >>>= 0;
  constructorSignature >>>= 0;
  rawConstructor >>>= 0;
  destructorSignature >>>= 0;
  rawDestructor >>>= 0;
  structRegistrations[rawType] = {
    name: readLatin1String(name),
    rawConstructor: embind__requireFunction(
      constructorSignature,
      rawConstructor
    ),
    rawDestructor: embind__requireFunction(destructorSignature, rawDestructor),
    fields: [],
  };
}
function __embind_register_value_object_field(
  structType,
  fieldName,
  getterReturnType,
  getterSignature,
  getter,
  getterContext,
  setterArgumentType,
  setterSignature,
  setter,
  setterContext
) {
  structType >>>= 0;
  fieldName >>>= 0;
  getterReturnType >>>= 0;
  getterSignature >>>= 0;
  getter >>>= 0;
  getterContext >>>= 0;
  setterArgumentType >>>= 0;
  setterSignature >>>= 0;
  setter >>>= 0;
  setterContext >>>= 0;
  structRegistrations[structType].fields.push({
    fieldName: readLatin1String(fieldName),
    getterReturnType,
    getter: embind__requireFunction(getterSignature, getter),
    getterContext,
    setterArgumentType,
    setter: embind__requireFunction(setterSignature, setter),
    setterContext,
  });
}
var __embind_register_void = function (rawType, name) {
  rawType >>>= 0;
  name >>>= 0;
  name = readLatin1String(name);
  registerType(rawType, {
    isVoid: true,
    name,
    argPackAdvance: 0,
    fromWireType: () => undefined,
    toWireType: (destructors, o) => undefined,
  });
};
function __emscripten_init_main_thread_js(tb) {
  tb >>>= 0;
  __emscripten_thread_init(tb, 1, 1, 0, 2097152, false);
  PThread.threadInitTLS();
}
var maybeExit = () => {
  if (!keepRuntimeAlive()) {
    try {
      if (ENVIRONMENT_IS_PTHREAD) __emscripten_thread_exit(EXITSTATUS);
      else _exit(EXITSTATUS);
    } catch (e) {
      handleException(e);
    }
  }
};
var callUserCallback = (func) => {
  if (ABORT) {
    err(
      'user callback triggered after runtime exited or application aborted.  Ignoring.'
    );
    return;
  }
  try {
    func();
    maybeExit();
  } catch (e) {
    handleException(e);
  }
};
function __emscripten_thread_mailbox_await(pthread_ptr) {
  pthread_ptr >>>= 0;
  if (typeof Atomics.waitAsync === 'function') {
    var wait = Atomics.waitAsync(
      GROWABLE_HEAP_I32(),
      pthread_ptr >>> 2,
      pthread_ptr
    );
    assert(wait.async);
    wait.value.then(checkMailbox);
    var waitingAsync = pthread_ptr + 128;
    Atomics.store(GROWABLE_HEAP_I32(), waitingAsync >>> 2, 1);
  }
}
var checkMailbox = () => {
  var pthread_ptr = _pthread_self();
  if (pthread_ptr) {
    __emscripten_thread_mailbox_await(pthread_ptr);
    callUserCallback(__emscripten_check_mailbox);
  }
};
function __emscripten_notify_mailbox_postmessage(targetThread, currThreadId) {
  targetThread >>>= 0;
  currThreadId >>>= 0;
  if (targetThread == currThreadId) {
    setTimeout(checkMailbox);
  } else if (ENVIRONMENT_IS_PTHREAD) {
    postMessage({ targetThread, cmd: 'checkMailbox' });
  } else {
    var worker = PThread.pthreads[targetThread];
    if (!worker) {
      err(
        `Cannot send message to thread with ID ${targetThread}, unknown thread ID!`
      );
      return;
    }
    worker.postMessage({ cmd: 'checkMailbox' });
  }
}
var proxiedJSCallArgs = [];
function __emscripten_receive_on_main_thread_js(
  funcIndex,
  emAsmAddr,
  callingThread,
  numCallArgs,
  args
) {
  emAsmAddr >>>= 0;
  callingThread >>>= 0;
  args >>>= 0;
  numCallArgs /= 2;
  proxiedJSCallArgs.length = numCallArgs;
  var b = args >>> 3;
  for (var i = 0; i < numCallArgs; i++) {
    if (HEAP64[b + 2 * i]) {
      proxiedJSCallArgs[i] = HEAP64[b + 2 * i + 1];
    } else {
      proxiedJSCallArgs[i] = GROWABLE_HEAP_F64()[(b + 2 * i + 1) >>> 0];
    }
  }
  var func = emAsmAddr
    ? ASM_CONSTS[emAsmAddr]
    : proxiedFunctionTable[funcIndex];
  assert(!(funcIndex && emAsmAddr));
  assert(
    func.length == numCallArgs,
    'Call args mismatch in _emscripten_receive_on_main_thread_js'
  );
  PThread.currentProxiedOperationCallerThread = callingThread;
  var rtn = func(...proxiedJSCallArgs);
  PThread.currentProxiedOperationCallerThread = 0;
  assert(typeof rtn != 'bigint');
  return rtn;
}
var __emscripten_runtime_keepalive_clear = () => {
  noExitRuntime = false;
  runtimeKeepaliveCounter = 0;
};
function __emscripten_thread_cleanup(thread) {
  thread >>>= 0;
  if (!ENVIRONMENT_IS_PTHREAD) cleanupThread(thread);
  else postMessage({ cmd: 'cleanupThread', thread });
}
function __emscripten_thread_set_strongref(thread) {
  thread >>>= 0;
  if (ENVIRONMENT_IS_NODE) {
    PThread.pthreads[thread].ref();
  }
}
var emval_returnValue = (returnType, destructorsRef, handle) => {
  var destructors = [];
  var result = returnType['toWireType'](destructors, handle);
  if (destructors.length) {
    GROWABLE_HEAP_U32()[(destructorsRef >>> 2) >>> 0] =
      Emval.toHandle(destructors);
  }
  return result;
};
function __emval_as(handle, returnType, destructorsRef) {
  handle >>>= 0;
  returnType >>>= 0;
  destructorsRef >>>= 0;
  handle = Emval.toValue(handle);
  returnType = requireRegisteredType(returnType, 'emval::as');
  return emval_returnValue(returnType, destructorsRef, handle);
}
function __emval_as_int64(handle, returnType) {
  handle >>>= 0;
  returnType >>>= 0;
  handle = Emval.toValue(handle);
  returnType = requireRegisteredType(returnType, 'emval::as');
  return returnType['toWireType'](null, handle);
}
function __emval_as_uint64(handle, returnType) {
  handle >>>= 0;
  returnType >>>= 0;
  handle = Emval.toValue(handle);
  returnType = requireRegisteredType(returnType, 'emval::as');
  return returnType['toWireType'](null, handle);
}
var emval_symbols = {};
var getStringOrSymbol = (address) => {
  var symbol = emval_symbols[address];
  if (symbol === undefined) {
    return readLatin1String(address);
  }
  return symbol;
};
var emval_methodCallers = [];
function __emval_call_method(
  caller,
  objHandle,
  methodName,
  destructorsRef,
  args
) {
  caller >>>= 0;
  objHandle >>>= 0;
  methodName >>>= 0;
  destructorsRef >>>= 0;
  args >>>= 0;
  caller = emval_methodCallers[caller];
  objHandle = Emval.toValue(objHandle);
  methodName = getStringOrSymbol(methodName);
  return caller(objHandle, objHandle[methodName], destructorsRef, args);
}
var emval_addMethodCaller = (caller) => {
  var id = emval_methodCallers.length;
  emval_methodCallers.push(caller);
  return id;
};
var emval_lookupTypes = (argCount, argTypes) => {
  var a = new Array(argCount);
  for (var i = 0; i < argCount; ++i) {
    a[i] = requireRegisteredType(
      GROWABLE_HEAP_U32()[((argTypes + i * 4) >>> 2) >>> 0],
      'parameter ' + i
    );
  }
  return a;
};
var reflectConstruct = Reflect.construct;
function __emval_get_method_caller(argCount, argTypes, kind) {
  argTypes >>>= 0;
  var types = emval_lookupTypes(argCount, argTypes);
  var retType = types.shift();
  argCount--;
  var functionBody = `return function (obj, func, destructorsRef, args) {\n`;
  var offset = 0;
  var argsList = [];
  if (kind === 0) {
    argsList.push('obj');
  }
  var params = ['retType'];
  var args = [retType];
  for (var i = 0; i < argCount; ++i) {
    argsList.push('arg' + i);
    params.push('argType' + i);
    args.push(types[i]);
    functionBody += `  var arg${i} = argType${i}.readValueFromPointer(args${offset ? '+' + offset : ''});\n`;
    offset += types[i].argPackAdvance;
  }
  var invoker = kind === 1 ? 'new func' : 'func.call';
  functionBody += `  var rv = ${invoker}(${argsList.join(', ')});\n`;
  if (!retType.isVoid) {
    params.push('emval_returnValue');
    args.push(emval_returnValue);
    functionBody +=
      '  return emval_returnValue(retType, destructorsRef, rv);\n';
  }
  functionBody += '};\n';
  params.push(functionBody);
  var invokerFunction = newFunc(Function, params)(...args);
  var functionName = `methodCaller<(${types.map((t) => t.name).join(', ')}) => ${retType.name}>`;
  return emval_addMethodCaller(
    createNamedFunction(functionName, invokerFunction)
  );
}
function __emval_get_property(handle, key) {
  handle >>>= 0;
  key >>>= 0;
  handle = Emval.toValue(handle);
  key = Emval.toValue(key);
  return Emval.toHandle(handle[key]);
}
function __emval_new_cstring(v) {
  v >>>= 0;
  return Emval.toHandle(getStringOrSymbol(v));
}
function __emval_run_destructors(handle) {
  handle >>>= 0;
  var destructors = Emval.toValue(handle);
  runDestructors(destructors);
  __emval_decref(handle);
}
function __emval_take_value(type, arg) {
  type >>>= 0;
  arg >>>= 0;
  type = requireRegisteredType(type, '_emval_take_value');
  var v = type['readValueFromPointer'](arg);
  return Emval.toHandle(v);
}
function __gmtime_js(time, tmPtr) {
  time = bigintToI53Checked(time);
  tmPtr >>>= 0;
  var date = new Date(time * 1e3);
  GROWABLE_HEAP_I32()[(tmPtr >>> 2) >>> 0] = date.getUTCSeconds();
  GROWABLE_HEAP_I32()[((tmPtr + 4) >>> 2) >>> 0] = date.getUTCMinutes();
  GROWABLE_HEAP_I32()[((tmPtr + 8) >>> 2) >>> 0] = date.getUTCHours();
  GROWABLE_HEAP_I32()[((tmPtr + 12) >>> 2) >>> 0] = date.getUTCDate();
  GROWABLE_HEAP_I32()[((tmPtr + 16) >>> 2) >>> 0] = date.getUTCMonth();
  GROWABLE_HEAP_I32()[((tmPtr + 20) >>> 2) >>> 0] =
    date.getUTCFullYear() - 1900;
  GROWABLE_HEAP_I32()[((tmPtr + 24) >>> 2) >>> 0] = date.getUTCDay();
  var start = Date.UTC(date.getUTCFullYear(), 0, 1, 0, 0, 0, 0);
  var yday = ((date.getTime() - start) / (1e3 * 60 * 60 * 24)) | 0;
  GROWABLE_HEAP_I32()[((tmPtr + 28) >>> 2) >>> 0] = yday;
}
var isLeapYear = (year) =>
  year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
var MONTH_DAYS_LEAP_CUMULATIVE = [
  0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335,
];
var MONTH_DAYS_REGULAR_CUMULATIVE = [
  0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334,
];
var ydayFromDate = (date) => {
  var leap = isLeapYear(date.getFullYear());
  var monthDaysCumulative = leap
    ? MONTH_DAYS_LEAP_CUMULATIVE
    : MONTH_DAYS_REGULAR_CUMULATIVE;
  var yday = monthDaysCumulative[date.getMonth()] + date.getDate() - 1;
  return yday;
};
function __localtime_js(time, tmPtr) {
  time = bigintToI53Checked(time);
  tmPtr >>>= 0;
  var date = new Date(time * 1e3);
  GROWABLE_HEAP_I32()[(tmPtr >>> 2) >>> 0] = date.getSeconds();
  GROWABLE_HEAP_I32()[((tmPtr + 4) >>> 2) >>> 0] = date.getMinutes();
  GROWABLE_HEAP_I32()[((tmPtr + 8) >>> 2) >>> 0] = date.getHours();
  GROWABLE_HEAP_I32()[((tmPtr + 12) >>> 2) >>> 0] = date.getDate();
  GROWABLE_HEAP_I32()[((tmPtr + 16) >>> 2) >>> 0] = date.getMonth();
  GROWABLE_HEAP_I32()[((tmPtr + 20) >>> 2) >>> 0] = date.getFullYear() - 1900;
  GROWABLE_HEAP_I32()[((tmPtr + 24) >>> 2) >>> 0] = date.getDay();
  var yday = ydayFromDate(date) | 0;
  GROWABLE_HEAP_I32()[((tmPtr + 28) >>> 2) >>> 0] = yday;
  GROWABLE_HEAP_I32()[((tmPtr + 36) >>> 2) >>> 0] = -(
    date.getTimezoneOffset() * 60
  );
  var start = new Date(date.getFullYear(), 0, 1);
  var summerOffset = new Date(date.getFullYear(), 6, 1).getTimezoneOffset();
  var winterOffset = start.getTimezoneOffset();
  var dst =
    (summerOffset != winterOffset &&
      date.getTimezoneOffset() == Math.min(winterOffset, summerOffset)) | 0;
  GROWABLE_HEAP_I32()[((tmPtr + 32) >>> 2) >>> 0] = dst;
}
var __mktime_js = function (tmPtr) {
  tmPtr >>>= 0;
  var ret = (() => {
    var date = new Date(
      GROWABLE_HEAP_I32()[((tmPtr + 20) >>> 2) >>> 0] + 1900,
      GROWABLE_HEAP_I32()[((tmPtr + 16) >>> 2) >>> 0],
      GROWABLE_HEAP_I32()[((tmPtr + 12) >>> 2) >>> 0],
      GROWABLE_HEAP_I32()[((tmPtr + 8) >>> 2) >>> 0],
      GROWABLE_HEAP_I32()[((tmPtr + 4) >>> 2) >>> 0],
      GROWABLE_HEAP_I32()[(tmPtr >>> 2) >>> 0],
      0
    );
    var dst = GROWABLE_HEAP_I32()[((tmPtr + 32) >>> 2) >>> 0];
    var guessedOffset = date.getTimezoneOffset();
    var start = new Date(date.getFullYear(), 0, 1);
    var summerOffset = new Date(date.getFullYear(), 6, 1).getTimezoneOffset();
    var winterOffset = start.getTimezoneOffset();
    var dstOffset = Math.min(winterOffset, summerOffset);
    if (dst < 0) {
      GROWABLE_HEAP_I32()[((tmPtr + 32) >>> 2) >>> 0] = Number(
        summerOffset != winterOffset && dstOffset == guessedOffset
      );
    } else if (dst > 0 != (dstOffset == guessedOffset)) {
      var nonDstOffset = Math.max(winterOffset, summerOffset);
      var trueOffset = dst > 0 ? dstOffset : nonDstOffset;
      date.setTime(date.getTime() + (trueOffset - guessedOffset) * 6e4);
    }
    GROWABLE_HEAP_I32()[((tmPtr + 24) >>> 2) >>> 0] = date.getDay();
    var yday = ydayFromDate(date) | 0;
    GROWABLE_HEAP_I32()[((tmPtr + 28) >>> 2) >>> 0] = yday;
    GROWABLE_HEAP_I32()[(tmPtr >>> 2) >>> 0] = date.getSeconds();
    GROWABLE_HEAP_I32()[((tmPtr + 4) >>> 2) >>> 0] = date.getMinutes();
    GROWABLE_HEAP_I32()[((tmPtr + 8) >>> 2) >>> 0] = date.getHours();
    GROWABLE_HEAP_I32()[((tmPtr + 12) >>> 2) >>> 0] = date.getDate();
    GROWABLE_HEAP_I32()[((tmPtr + 16) >>> 2) >>> 0] = date.getMonth();
    GROWABLE_HEAP_I32()[((tmPtr + 20) >>> 2) >>> 0] = date.getYear();
    var timeMs = date.getTime();
    if (isNaN(timeMs)) {
      return -1;
    }
    return timeMs / 1e3;
  })();
  return BigInt(ret);
};
function __mmap_js(len, prot, flags, fd, offset, allocated, addr) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(
      39,
      0,
      1,
      len,
      prot,
      flags,
      fd,
      offset,
      allocated,
      addr
    );
  len >>>= 0;
  offset = bigintToI53Checked(offset);
  allocated >>>= 0;
  addr >>>= 0;
  try {
    if (isNaN(offset)) return 61;
    var stream = SYSCALLS.getStreamFromFD(fd);
    var res = FS.mmap(stream, len, offset, prot, flags);
    var ptr = res.ptr;
    GROWABLE_HEAP_I32()[(allocated >>> 2) >>> 0] = res.allocated;
    GROWABLE_HEAP_U32()[(addr >>> 2) >>> 0] = ptr;
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
function __munmap_js(addr, len, prot, flags, fd, offset) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(40, 0, 1, addr, len, prot, flags, fd, offset);
  addr >>>= 0;
  len >>>= 0;
  offset = bigintToI53Checked(offset);
  try {
    var stream = SYSCALLS.getStreamFromFD(fd);
    if (prot & 2) {
      SYSCALLS.doMsync(addr, stream, len, flags, offset);
    }
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
}
var __timegm_js = function (tmPtr) {
  tmPtr >>>= 0;
  var ret = (() => {
    var time = Date.UTC(
      GROWABLE_HEAP_I32()[((tmPtr + 20) >>> 2) >>> 0] + 1900,
      GROWABLE_HEAP_I32()[((tmPtr + 16) >>> 2) >>> 0],
      GROWABLE_HEAP_I32()[((tmPtr + 12) >>> 2) >>> 0],
      GROWABLE_HEAP_I32()[((tmPtr + 8) >>> 2) >>> 0],
      GROWABLE_HEAP_I32()[((tmPtr + 4) >>> 2) >>> 0],
      GROWABLE_HEAP_I32()[(tmPtr >>> 2) >>> 0],
      0
    );
    var date = new Date(time);
    GROWABLE_HEAP_I32()[((tmPtr + 24) >>> 2) >>> 0] = date.getUTCDay();
    var start = Date.UTC(date.getUTCFullYear(), 0, 1, 0, 0, 0, 0);
    var yday = ((date.getTime() - start) / (1e3 * 60 * 60 * 24)) | 0;
    GROWABLE_HEAP_I32()[((tmPtr + 28) >>> 2) >>> 0] = yday;
    return date.getTime() / 1e3;
  })();
  return BigInt(ret);
};
var __tzset_js = function (timezone, daylight, std_name, dst_name) {
  timezone >>>= 0;
  daylight >>>= 0;
  std_name >>>= 0;
  dst_name >>>= 0;
  var currentYear = new Date().getFullYear();
  var winter = new Date(currentYear, 0, 1);
  var summer = new Date(currentYear, 6, 1);
  var winterOffset = winter.getTimezoneOffset();
  var summerOffset = summer.getTimezoneOffset();
  var stdTimezoneOffset = Math.max(winterOffset, summerOffset);
  GROWABLE_HEAP_U32()[(timezone >>> 2) >>> 0] = stdTimezoneOffset * 60;
  GROWABLE_HEAP_I32()[(daylight >>> 2) >>> 0] = Number(
    winterOffset != summerOffset
  );
  var extractZone = (timezoneOffset) => {
    var sign = timezoneOffset >= 0 ? '-' : '+';
    var absOffset = Math.abs(timezoneOffset);
    var hours = String(Math.floor(absOffset / 60)).padStart(2, '0');
    var minutes = String(absOffset % 60).padStart(2, '0');
    return `UTC${sign}${hours}${minutes}`;
  };
  var winterName = extractZone(winterOffset);
  var summerName = extractZone(summerOffset);
  assert(winterName);
  assert(summerName);
  assert(
    lengthBytesUTF8(winterName) <= 16,
    `timezone name truncated to fit in TZNAME_MAX (${winterName})`
  );
  assert(
    lengthBytesUTF8(summerName) <= 16,
    `timezone name truncated to fit in TZNAME_MAX (${summerName})`
  );
  if (summerOffset < winterOffset) {
    stringToUTF8(winterName, std_name, 17);
    stringToUTF8(summerName, dst_name, 17);
  } else {
    stringToUTF8(winterName, dst_name, 17);
    stringToUTF8(summerName, std_name, 17);
  }
};
var _emscripten_get_now = () => performance.timeOrigin + performance.now();
var _emscripten_date_now = () => Date.now();
var nowIsMonotonic = 1;
var checkWasiClock = (clock_id) => clock_id >= 0 && clock_id <= 3;
function _clock_time_get(clk_id, ignored_precision, ptime) {
  ignored_precision = bigintToI53Checked(ignored_precision);
  ptime >>>= 0;
  if (!checkWasiClock(clk_id)) {
    return 28;
  }
  var now;
  if (clk_id === 0) {
    now = _emscripten_date_now();
  } else if (nowIsMonotonic) {
    now = _emscripten_get_now();
  } else {
    return 52;
  }
  var nsec = Math.round(now * 1e3 * 1e3);
  HEAP64[ptime >>> 3] = BigInt(nsec);
  return 0;
}
var readEmAsmArgsArray = [];
var readEmAsmArgs = (sigPtr, buf) => {
  assert(Array.isArray(readEmAsmArgsArray));
  assert(buf % 16 == 0);
  readEmAsmArgsArray.length = 0;
  var ch;
  while ((ch = GROWABLE_HEAP_U8()[sigPtr++ >>> 0])) {
    var chr = String.fromCharCode(ch);
    var validChars = ['d', 'f', 'i', 'p'];
    validChars.push('j');
    assert(
      validChars.includes(chr),
      `Invalid character ${ch}("${chr}") in readEmAsmArgs! Use only [${validChars}], and do not specify "v" for void return argument.`
    );
    var wide = ch != 105;
    wide &= ch != 112;
    buf += wide && buf % 8 ? 4 : 0;
    readEmAsmArgsArray.push(
      ch == 112
        ? GROWABLE_HEAP_U32()[(buf >>> 2) >>> 0]
        : ch == 106
          ? HEAP64[buf >>> 3]
          : ch == 105
            ? GROWABLE_HEAP_I32()[(buf >>> 2) >>> 0]
            : GROWABLE_HEAP_F64()[(buf >>> 3) >>> 0]
    );
    buf += wide ? 8 : 4;
  }
  return readEmAsmArgsArray;
};
var runEmAsmFunction = (code, sigPtr, argbuf) => {
  var args = readEmAsmArgs(sigPtr, argbuf);
  assert(
    ASM_CONSTS.hasOwnProperty(code),
    `No EM_ASM constant found at address ${code}.  The loaded WebAssembly file is likely out of sync with the generated JavaScript.`
  );
  return ASM_CONSTS[code](...args);
};
function _emscripten_asm_const_int(code, sigPtr, argbuf) {
  code >>>= 0;
  sigPtr >>>= 0;
  argbuf >>>= 0;
  return runEmAsmFunction(code, sigPtr, argbuf);
}
var _emscripten_check_blocking_allowed = () => {
  if (ENVIRONMENT_IS_NODE) return;
  if (ENVIRONMENT_IS_WORKER) return;
  warnOnce(
    'Blocking on the main thread is very dangerous, see https://emscripten.org/docs/porting/pthreads.html#blocking-on-the-main-browser-thread'
  );
};
function _emscripten_err(str) {
  str >>>= 0;
  return err(UTF8ToString(str));
}
var _emscripten_exit_with_live_runtime = () => {
  runtimeKeepalivePush();
  throw 'unwind';
};
var getHeapMax = () => 4294901760;
function _emscripten_get_heap_max() {
  return getHeapMax();
}
var _emscripten_num_logical_cores = () =>
  ENVIRONMENT_IS_NODE
    ? require('os').cpus().length
    : navigator['hardwareConcurrency'];
var growMemory = (size) => {
  var b = wasmMemory.buffer;
  var pages = ((size - b.byteLength + 65535) / 65536) | 0;
  try {
    wasmMemory.grow(pages);
    updateMemoryViews();
    return 1;
  } catch (e) {
    err(
      `growMemory: Attempted to grow heap from ${b.byteLength} bytes to ${size} bytes, but got error: ${e}`
    );
  }
};
function _emscripten_resize_heap(requestedSize) {
  requestedSize >>>= 0;
  var oldSize = GROWABLE_HEAP_U8().length;
  if (requestedSize <= oldSize) {
    return false;
  }
  var maxHeapSize = getHeapMax();
  if (requestedSize > maxHeapSize) {
    err(
      `Cannot enlarge memory, requested ${requestedSize} bytes, but the limit is ${maxHeapSize} bytes!`
    );
    return false;
  }
  for (var cutDown = 1; cutDown <= 4; cutDown *= 2) {
    var overGrownHeapSize = oldSize * (1 + 0.2 / cutDown);
    overGrownHeapSize = Math.min(overGrownHeapSize, requestedSize + 100663296);
    var newSize = Math.min(
      maxHeapSize,
      alignMemory(Math.max(requestedSize, overGrownHeapSize), 65536)
    );
    var replacement = growMemory(newSize);
    if (replacement) {
      return true;
    }
  }
  err(
    `Failed to grow the heap from ${oldSize} bytes to ${newSize} bytes, not enough memory!`
  );
  return false;
}
var _emscripten_runtime_keepalive_check = keepRuntimeAlive;
var _emscripten_unwind_to_js_event_loop = () => {
  throw 'unwind';
};
var ENV = {};
var getExecutableName = () => thisProgram || './this.program';
var getEnvStrings = () => {
  if (!getEnvStrings.strings) {
    var lang =
      (
        (typeof navigator == 'object' &&
          navigator.languages &&
          navigator.languages[0]) ||
        'C'
      ).replace('-', '_') + '.UTF-8';
    var env = {
      USER: 'web_user',
      LOGNAME: 'web_user',
      PATH: '/',
      PWD: '/',
      HOME: '/home/web_user',
      LANG: lang,
      _: getExecutableName(),
    };
    for (var x in ENV) {
      if (ENV[x] === undefined) delete env[x];
      else env[x] = ENV[x];
    }
    var strings = [];
    for (var x in env) {
      strings.push(`${x}=${env[x]}`);
    }
    getEnvStrings.strings = strings;
  }
  return getEnvStrings.strings;
};
var stringToAscii = (str, buffer) => {
  for (var i = 0; i < str.length; ++i) {
    assert(str.charCodeAt(i) === (str.charCodeAt(i) & 255));
    GROWABLE_HEAP_I8()[buffer++ >>> 0] = str.charCodeAt(i);
  }
  GROWABLE_HEAP_I8()[buffer >>> 0] = 0;
};
var _environ_get = function (__environ, environ_buf) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(41, 0, 1, __environ, environ_buf);
  __environ >>>= 0;
  environ_buf >>>= 0;
  var bufSize = 0;
  getEnvStrings().forEach((string, i) => {
    var ptr = environ_buf + bufSize;
    GROWABLE_HEAP_U32()[((__environ + i * 4) >>> 2) >>> 0] = ptr;
    stringToAscii(string, ptr);
    bufSize += string.length + 1;
  });
  return 0;
};
var _environ_sizes_get = function (penviron_count, penviron_buf_size) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(42, 0, 1, penviron_count, penviron_buf_size);
  penviron_count >>>= 0;
  penviron_buf_size >>>= 0;
  var strings = getEnvStrings();
  GROWABLE_HEAP_U32()[(penviron_count >>> 2) >>> 0] = strings.length;
  var bufSize = 0;
  strings.forEach((string) => (bufSize += string.length + 1));
  GROWABLE_HEAP_U32()[(penviron_buf_size >>> 2) >>> 0] = bufSize;
  return 0;
};
function _fd_close(fd) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(43, 0, 1, fd);
  try {
    var stream = SYSCALLS.getStreamFromFD(fd);
    FS.close(stream);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
}
function _fd_fdstat_get(fd, pbuf) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(44, 0, 1, fd, pbuf);
  pbuf >>>= 0;
  try {
    var rightsBase = 0;
    var rightsInheriting = 0;
    var flags = 0;
    {
      var stream = SYSCALLS.getStreamFromFD(fd);
      var type = stream.tty
        ? 2
        : FS.isDir(stream.mode)
          ? 3
          : FS.isLink(stream.mode)
            ? 7
            : 4;
    }
    GROWABLE_HEAP_I8()[pbuf >>> 0] = type;
    GROWABLE_HEAP_I16()[((pbuf + 2) >>> 1) >>> 0] = flags;
    HEAP64[(pbuf + 8) >>> 3] = BigInt(rightsBase);
    HEAP64[(pbuf + 16) >>> 3] = BigInt(rightsInheriting);
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
}
var doReadv = (stream, iov, iovcnt, offset) => {
  var ret = 0;
  for (var i = 0; i < iovcnt; i++) {
    var ptr = GROWABLE_HEAP_U32()[(iov >>> 2) >>> 0];
    var len = GROWABLE_HEAP_U32()[((iov + 4) >>> 2) >>> 0];
    iov += 8;
    var curr = FS.read(stream, GROWABLE_HEAP_I8(), ptr, len, offset);
    if (curr < 0) return -1;
    ret += curr;
    if (curr < len) break;
    if (typeof offset != 'undefined') {
      offset += curr;
    }
  }
  return ret;
};
function _fd_pread(fd, iov, iovcnt, offset, pnum) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(45, 0, 1, fd, iov, iovcnt, offset, pnum);
  iov >>>= 0;
  iovcnt >>>= 0;
  offset = bigintToI53Checked(offset);
  pnum >>>= 0;
  try {
    if (isNaN(offset)) return 61;
    var stream = SYSCALLS.getStreamFromFD(fd);
    var num = doReadv(stream, iov, iovcnt, offset);
    GROWABLE_HEAP_U32()[(pnum >>> 2) >>> 0] = num;
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
}
var doWritev = (stream, iov, iovcnt, offset) => {
  var ret = 0;
  for (var i = 0; i < iovcnt; i++) {
    var ptr = GROWABLE_HEAP_U32()[(iov >>> 2) >>> 0];
    var len = GROWABLE_HEAP_U32()[((iov + 4) >>> 2) >>> 0];
    iov += 8;
    var curr = FS.write(stream, GROWABLE_HEAP_I8(), ptr, len, offset);
    if (curr < 0) return -1;
    ret += curr;
    if (curr < len) {
      break;
    }
    if (typeof offset != 'undefined') {
      offset += curr;
    }
  }
  return ret;
};
function _fd_pwrite(fd, iov, iovcnt, offset, pnum) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(46, 0, 1, fd, iov, iovcnt, offset, pnum);
  iov >>>= 0;
  iovcnt >>>= 0;
  offset = bigintToI53Checked(offset);
  pnum >>>= 0;
  try {
    if (isNaN(offset)) return 61;
    var stream = SYSCALLS.getStreamFromFD(fd);
    var num = doWritev(stream, iov, iovcnt, offset);
    GROWABLE_HEAP_U32()[(pnum >>> 2) >>> 0] = num;
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
}
function _fd_read(fd, iov, iovcnt, pnum) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(47, 0, 1, fd, iov, iovcnt, pnum);
  iov >>>= 0;
  iovcnt >>>= 0;
  pnum >>>= 0;
  try {
    var stream = SYSCALLS.getStreamFromFD(fd);
    var num = doReadv(stream, iov, iovcnt);
    GROWABLE_HEAP_U32()[(pnum >>> 2) >>> 0] = num;
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
}
function _fd_seek(fd, offset, whence, newOffset) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(48, 0, 1, fd, offset, whence, newOffset);
  offset = bigintToI53Checked(offset);
  newOffset >>>= 0;
  try {
    if (isNaN(offset)) return 61;
    var stream = SYSCALLS.getStreamFromFD(fd);
    FS.llseek(stream, offset, whence);
    HEAP64[newOffset >>> 3] = BigInt(stream.position);
    if (stream.getdents && offset === 0 && whence === 0) stream.getdents = null;
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
}
function _fd_sync(fd) {
  if (ENVIRONMENT_IS_PTHREAD) return proxyToMainThread(49, 0, 1, fd);
  try {
    var stream = SYSCALLS.getStreamFromFD(fd);
    if (stream.stream_ops?.fsync) {
      return stream.stream_ops.fsync(stream);
    }
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
}
function _fd_write(fd, iov, iovcnt, pnum) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(50, 0, 1, fd, iov, iovcnt, pnum);
  iov >>>= 0;
  iovcnt >>>= 0;
  pnum >>>= 0;
  try {
    var stream = SYSCALLS.getStreamFromFD(fd);
    var num = doWritev(stream, iov, iovcnt);
    GROWABLE_HEAP_U32()[(pnum >>> 2) >>> 0] = num;
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
}
function _getaddrinfo(node, service, hint, out) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(51, 0, 1, node, service, hint, out);
  node >>>= 0;
  service >>>= 0;
  hint >>>= 0;
  out >>>= 0;
  var addr = 0;
  var port = 0;
  var flags = 0;
  var family = 0;
  var type = 0;
  var proto = 0;
  var ai;
  function allocaddrinfo(family, type, proto, canon, addr, port) {
    var sa, salen, ai;
    var errno;
    salen = family === 10 ? 28 : 16;
    addr = family === 10 ? inetNtop6(addr) : inetNtop4(addr);
    sa = _malloc(salen);
    errno = writeSockaddr(sa, family, addr, port);
    assert(!errno);
    ai = _malloc(32);
    GROWABLE_HEAP_I32()[((ai + 4) >>> 2) >>> 0] = family;
    GROWABLE_HEAP_I32()[((ai + 8) >>> 2) >>> 0] = type;
    GROWABLE_HEAP_I32()[((ai + 12) >>> 2) >>> 0] = proto;
    GROWABLE_HEAP_U32()[((ai + 24) >>> 2) >>> 0] = canon;
    GROWABLE_HEAP_U32()[((ai + 20) >>> 2) >>> 0] = sa;
    if (family === 10) {
      GROWABLE_HEAP_I32()[((ai + 16) >>> 2) >>> 0] = 28;
    } else {
      GROWABLE_HEAP_I32()[((ai + 16) >>> 2) >>> 0] = 16;
    }
    GROWABLE_HEAP_I32()[((ai + 28) >>> 2) >>> 0] = 0;
    return ai;
  }
  if (hint) {
    flags = GROWABLE_HEAP_I32()[(hint >>> 2) >>> 0];
    family = GROWABLE_HEAP_I32()[((hint + 4) >>> 2) >>> 0];
    type = GROWABLE_HEAP_I32()[((hint + 8) >>> 2) >>> 0];
    proto = GROWABLE_HEAP_I32()[((hint + 12) >>> 2) >>> 0];
  }
  if (type && !proto) {
    proto = type === 2 ? 17 : 6;
  }
  if (!type && proto) {
    type = proto === 17 ? 2 : 1;
  }
  if (proto === 0) {
    proto = 6;
  }
  if (type === 0) {
    type = 1;
  }
  if (!node && !service) {
    return -2;
  }
  if (flags & ~(1 | 2 | 4 | 1024 | 8 | 16 | 32)) {
    return -1;
  }
  if (hint !== 0 && GROWABLE_HEAP_I32()[(hint >>> 2) >>> 0] & 2 && !node) {
    return -1;
  }
  if (flags & 32) {
    return -2;
  }
  if (type !== 0 && type !== 1 && type !== 2) {
    return -7;
  }
  if (family !== 0 && family !== 2 && family !== 10) {
    return -6;
  }
  if (service) {
    service = UTF8ToString(service);
    port = parseInt(service, 10);
    if (isNaN(port)) {
      if (flags & 1024) {
        return -2;
      }
      return -8;
    }
  }
  if (!node) {
    if (family === 0) {
      family = 2;
    }
    if ((flags & 1) === 0) {
      if (family === 2) {
        addr = _htonl(2130706433);
      } else {
        addr = [0, 0, 0, _htonl(1)];
      }
    }
    ai = allocaddrinfo(family, type, proto, null, addr, port);
    GROWABLE_HEAP_U32()[(out >>> 2) >>> 0] = ai;
    return 0;
  }
  node = UTF8ToString(node);
  addr = inetPton4(node);
  if (addr !== null) {
    if (family === 0 || family === 2) {
      family = 2;
    } else if (family === 10 && flags & 8) {
      addr = [0, 0, _htonl(65535), addr];
      family = 10;
    } else {
      return -2;
    }
  } else {
    addr = inetPton6(node);
    if (addr !== null) {
      if (family === 0 || family === 10) {
        family = 10;
      } else {
        return -2;
      }
    }
  }
  if (addr != null) {
    ai = allocaddrinfo(family, type, proto, node, addr, port);
    GROWABLE_HEAP_U32()[(out >>> 2) >>> 0] = ai;
    return 0;
  }
  if (flags & 4) {
    return -2;
  }
  node = DNS.lookup_name(node);
  addr = inetPton4(node);
  if (family === 0) {
    family = 2;
  } else if (family === 10) {
    addr = [0, 0, _htonl(65535), addr];
  }
  ai = allocaddrinfo(family, type, proto, null, addr, port);
  GROWABLE_HEAP_U32()[(out >>> 2) >>> 0] = ai;
  return 0;
}
function _getnameinfo(sa, salen, node, nodelen, serv, servlen, flags) {
  sa >>>= 0;
  node >>>= 0;
  serv >>>= 0;
  var info = readSockaddr(sa, salen);
  if (info.errno) {
    return -6;
  }
  var port = info.port;
  var addr = info.addr;
  var overflowed = false;
  if (node && nodelen) {
    var lookup;
    if (flags & 1 || !(lookup = DNS.lookup_addr(addr))) {
      if (flags & 8) {
        return -2;
      }
    } else {
      addr = lookup;
    }
    var numBytesWrittenExclNull = stringToUTF8(addr, node, nodelen);
    if (numBytesWrittenExclNull + 1 >= nodelen) {
      overflowed = true;
    }
  }
  if (serv && servlen) {
    port = '' + port;
    var numBytesWrittenExclNull = stringToUTF8(port, serv, servlen);
    if (numBytesWrittenExclNull + 1 >= servlen) {
      overflowed = true;
    }
  }
  if (overflowed) {
    return -12;
  }
  return 0;
}
function _random_get(buffer, size) {
  buffer >>>= 0;
  size >>>= 0;
  try {
    randomFill(
      GROWABLE_HEAP_U8().subarray(buffer >>> 0, (buffer + size) >>> 0)
    );
    return 0;
  } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
}
var stringToUTF8OnStack = (str) => {
  var size = lengthBytesUTF8(str) + 1;
  var ret = stackAlloc(size);
  stringToUTF8(str, ret, size);
  return ret;
};
var getCFunc = (ident) => {
  var func = Module['_' + ident];
  assert(
    func,
    'Cannot call unknown function ' + ident + ', make sure it is exported'
  );
  return func;
};
var writeArrayToMemory = (array, buffer) => {
  assert(
    array.length >= 0,
    'writeArrayToMemory array must have a length (should be an array or typed array)'
  );
  GROWABLE_HEAP_I8().set(array, buffer >>> 0);
};
var ccall = (ident, returnType, argTypes, args, opts) => {
  var toC = {
    string: (str) => {
      var ret = 0;
      if (str !== null && str !== undefined && str !== 0) {
        ret = stringToUTF8OnStack(str);
      }
      return ret;
    },
    array: (arr) => {
      var ret = stackAlloc(arr.length);
      writeArrayToMemory(arr, ret);
      return ret;
    },
  };
  function convertReturnValue(ret) {
    if (returnType === 'string') {
      return UTF8ToString(ret);
    }
    if (returnType === 'boolean') return Boolean(ret);
    return ret;
  }
  var func = getCFunc(ident);
  var cArgs = [];
  var stack = 0;
  assert(returnType !== 'array', 'Return type should not be "array".');
  if (args) {
    for (var i = 0; i < args.length; i++) {
      var converter = toC[argTypes[i]];
      if (converter) {
        if (stack === 0) stack = stackSave();
        cArgs[i] = converter(args[i]);
      } else {
        cArgs[i] = args[i];
      }
    }
  }
  var ret = func(...cArgs);
  function onDone(ret) {
    if (stack !== 0) stackRestore(stack);
    return convertReturnValue(ret);
  }
  ret = onDone(ret);
  return ret;
};
var cwrap =
  (ident, returnType, argTypes, opts) =>
  (...args) =>
    ccall(ident, returnType, argTypes, args, opts);
var FS_createPath = FS.createPath;
var FS_unlink = (path) => FS.unlink(path);
var FS_createLazyFile = FS.createLazyFile;
var FS_createDevice = FS.createDevice;
var incrementExceptionRefcount = (ex) => {
  var ptr = getCppExceptionThrownObjectFromWebAssemblyException(ex);
  ___cxa_increment_exception_refcount(ptr);
};
Module['incrementExceptionRefcount'] = incrementExceptionRefcount;
var decrementExceptionRefcount = (ex) => {
  var ptr = getCppExceptionThrownObjectFromWebAssemblyException(ex);
  ___cxa_decrement_exception_refcount(ptr);
};
Module['decrementExceptionRefcount'] = decrementExceptionRefcount;
PThread.init();
FS.createPreloadedFile = FS_createPreloadedFile;
FS.staticInit();
Module['FS_createPath'] = FS.createPath;
Module['FS_createDataFile'] = FS.createDataFile;
Module['FS_createPreloadedFile'] = FS.createPreloadedFile;
Module['FS_unlink'] = FS.unlink;
Module['FS_createLazyFile'] = FS.createLazyFile;
Module['FS_createDevice'] = FS.createDevice;
BindingError = Module['BindingError'] = class BindingError extends Error {
  constructor(message) {
    super(message);
    this.name = 'BindingError';
  }
};
init_emval();
PureVirtualError = Module['PureVirtualError'] = extendError(
  Error,
  'PureVirtualError'
);
embind_init_charCodes();
InternalError = Module['InternalError'] = class InternalError extends Error {
  constructor(message) {
    super(message);
    this.name = 'InternalError';
  }
};
init_ClassHandle();
init_RegisteredPointer();
UnboundTypeError = Module['UnboundTypeError'] = extendError(
  Error,
  'UnboundTypeError'
);
var proxiedFunctionTable = [
  _proc_exit,
  exitOnMainThread,
  pthreadCreateProxied,
  ___syscall_accept4,
  ___syscall_bind,
  ___syscall_chdir,
  ___syscall_chmod,
  ___syscall_connect,
  ___syscall_dup,
  ___syscall_dup3,
  ___syscall_faccessat,
  ___syscall_fchmodat2,
  ___syscall_fchownat,
  ___syscall_fcntl64,
  ___syscall_fstat64,
  ___syscall_ftruncate64,
  ___syscall_getcwd,
  ___syscall_getdents64,
  ___syscall_getpeername,
  ___syscall_getsockname,
  ___syscall_getsockopt,
  ___syscall_ioctl,
  ___syscall_listen,
  ___syscall_lstat64,
  ___syscall_mkdirat,
  ___syscall_newfstatat,
  ___syscall_openat,
  ___syscall_pipe,
  ___syscall_poll,
  ___syscall_readlinkat,
  ___syscall_recvfrom,
  ___syscall_renameat,
  ___syscall_rmdir,
  ___syscall_sendto,
  ___syscall_socket,
  ___syscall_stat64,
  ___syscall_symlinkat,
  ___syscall_unlinkat,
  ___syscall_utimensat,
  __mmap_js,
  __munmap_js,
  _environ_get,
  _environ_sizes_get,
  _fd_close,
  _fd_fdstat_get,
  _fd_pread,
  _fd_pwrite,
  _fd_read,
  _fd_seek,
  _fd_sync,
  _fd_write,
  _getaddrinfo,
];
function checkIncomingModuleAPI() {
  ignoredModuleProp('fetchSettings');
}
var wasmImports;
function assignWasmImports() {
  wasmImports = {
    __assert_fail: ___assert_fail,
    __call_sighandler: ___call_sighandler,
    __pthread_create_js: ___pthread_create_js,
    __syscall_accept4: ___syscall_accept4,
    __syscall_bind: ___syscall_bind,
    __syscall_chdir: ___syscall_chdir,
    __syscall_chmod: ___syscall_chmod,
    __syscall_connect: ___syscall_connect,
    __syscall_dup: ___syscall_dup,
    __syscall_dup3: ___syscall_dup3,
    __syscall_faccessat: ___syscall_faccessat,
    __syscall_fchmodat2: ___syscall_fchmodat2,
    __syscall_fchownat: ___syscall_fchownat,
    __syscall_fcntl64: ___syscall_fcntl64,
    __syscall_fstat64: ___syscall_fstat64,
    __syscall_ftruncate64: ___syscall_ftruncate64,
    __syscall_getcwd: ___syscall_getcwd,
    __syscall_getdents64: ___syscall_getdents64,
    __syscall_getpeername: ___syscall_getpeername,
    __syscall_getsockname: ___syscall_getsockname,
    __syscall_getsockopt: ___syscall_getsockopt,
    __syscall_ioctl: ___syscall_ioctl,
    __syscall_listen: ___syscall_listen,
    __syscall_lstat64: ___syscall_lstat64,
    __syscall_mkdirat: ___syscall_mkdirat,
    __syscall_newfstatat: ___syscall_newfstatat,
    __syscall_openat: ___syscall_openat,
    __syscall_pipe: ___syscall_pipe,
    __syscall_poll: ___syscall_poll,
    __syscall_readlinkat: ___syscall_readlinkat,
    __syscall_recvfrom: ___syscall_recvfrom,
    __syscall_renameat: ___syscall_renameat,
    __syscall_rmdir: ___syscall_rmdir,
    __syscall_sendto: ___syscall_sendto,
    __syscall_socket: ___syscall_socket,
    __syscall_stat64: ___syscall_stat64,
    __syscall_symlinkat: ___syscall_symlinkat,
    __syscall_unlinkat: ___syscall_unlinkat,
    __syscall_utimensat: ___syscall_utimensat,
    __throw_exception_with_stack_trace: ___throw_exception_with_stack_trace,
    _abort_js: __abort_js,
    _embind_create_inheriting_constructor:
      __embind_create_inheriting_constructor,
    _embind_finalize_value_object: __embind_finalize_value_object,
    _embind_register_bigint: __embind_register_bigint,
    _embind_register_bool: __embind_register_bool,
    _embind_register_class: __embind_register_class,
    _embind_register_class_class_function:
      __embind_register_class_class_function,
    _embind_register_class_constructor: __embind_register_class_constructor,
    _embind_register_class_function: __embind_register_class_function,
    _embind_register_class_property: __embind_register_class_property,
    _embind_register_emval: __embind_register_emval,
    _embind_register_enum: __embind_register_enum,
    _embind_register_enum_value: __embind_register_enum_value,
    _embind_register_float: __embind_register_float,
    _embind_register_function: __embind_register_function,
    _embind_register_integer: __embind_register_integer,
    _embind_register_memory_view: __embind_register_memory_view,
    _embind_register_smart_ptr: __embind_register_smart_ptr,
    _embind_register_std_string: __embind_register_std_string,
    _embind_register_std_wstring: __embind_register_std_wstring,
    _embind_register_value_object: __embind_register_value_object,
    _embind_register_value_object_field: __embind_register_value_object_field,
    _embind_register_void: __embind_register_void,
    _emscripten_init_main_thread_js: __emscripten_init_main_thread_js,
    _emscripten_notify_mailbox_postmessage:
      __emscripten_notify_mailbox_postmessage,
    _emscripten_receive_on_main_thread_js:
      __emscripten_receive_on_main_thread_js,
    _emscripten_runtime_keepalive_clear: __emscripten_runtime_keepalive_clear,
    _emscripten_thread_cleanup: __emscripten_thread_cleanup,
    _emscripten_thread_mailbox_await: __emscripten_thread_mailbox_await,
    _emscripten_thread_set_strongref: __emscripten_thread_set_strongref,
    _emval_as: __emval_as,
    _emval_as_int64: __emval_as_int64,
    _emval_as_uint64: __emval_as_uint64,
    _emval_call_method: __emval_call_method,
    _emval_decref: __emval_decref,
    _emval_get_method_caller: __emval_get_method_caller,
    _emval_get_property: __emval_get_property,
    _emval_new_cstring: __emval_new_cstring,
    _emval_run_destructors: __emval_run_destructors,
    _emval_take_value: __emval_take_value,
    _gmtime_js: __gmtime_js,
    _localtime_js: __localtime_js,
    _mktime_js: __mktime_js,
    _mmap_js: __mmap_js,
    _munmap_js: __munmap_js,
    _timegm_js: __timegm_js,
    _tzset_js: __tzset_js,
    clock_time_get: _clock_time_get,
    emscripten_asm_const_int: _emscripten_asm_const_int,
    emscripten_check_blocking_allowed: _emscripten_check_blocking_allowed,
    emscripten_date_now: _emscripten_date_now,
    emscripten_err: _emscripten_err,
    emscripten_exit_with_live_runtime: _emscripten_exit_with_live_runtime,
    emscripten_get_heap_max: _emscripten_get_heap_max,
    emscripten_get_now: _emscripten_get_now,
    emscripten_num_logical_cores: _emscripten_num_logical_cores,
    emscripten_resize_heap: _emscripten_resize_heap,
    emscripten_runtime_keepalive_check: _emscripten_runtime_keepalive_check,
    emscripten_unwind_to_js_event_loop: _emscripten_unwind_to_js_event_loop,
    environ_get: _environ_get,
    environ_sizes_get: _environ_sizes_get,
    exit: _exit,
    fd_close: _fd_close,
    fd_fdstat_get: _fd_fdstat_get,
    fd_pread: _fd_pread,
    fd_pwrite: _fd_pwrite,
    fd_read: _fd_read,
    fd_seek: _fd_seek,
    fd_sync: _fd_sync,
    fd_write: _fd_write,
    getaddrinfo: _getaddrinfo,
    getnameinfo: _getnameinfo,
    jsRegisterChar,
    jsRegisterString,
    memory: wasmMemory,
    proc_exit: _proc_exit,
    random_get: _random_get,
  };
}
var wasmExports;
createWasm();
var ___wasm_call_ctors = createExportWrapper('__wasm_call_ctors', 0);
var ___getTypeName = createExportWrapper('__getTypeName', 1);
var __embind_initialize_bindings = createExportWrapper(
  '_embind_initialize_bindings',
  0
);
var _malloc = (Module['_malloc'] = createExportWrapper('malloc', 1));
var _pthread_self = () => (_pthread_self = wasmExports['pthread_self'])();
var _main = (Module['_main'] = createExportWrapper('__main_argc_argv', 2));
var _fflush = createExportWrapper('fflush', 1);
var _free = (Module['_free'] = createExportWrapper('free', 1));
var _htonl = createExportWrapper('htonl', 1);
var _htons = createExportWrapper('htons', 1);
var _ntohs = createExportWrapper('ntohs', 1);
var _strerror = createExportWrapper('strerror', 1);
var _libreofficekit_hook_2 = (Module['_libreofficekit_hook_2'] =
  createExportWrapper('libreofficekit_hook_2', 2));
var _libreofficekit_hook = (Module['_libreofficekit_hook'] =
  createExportWrapper('libreofficekit_hook', 1));
var _lok_preinit = (Module['_lok_preinit'] = createExportWrapper(
  'lok_preinit',
  2
));
var _lok_preinit_2 = (Module['_lok_preinit_2'] = createExportWrapper(
  'lok_preinit_2',
  3
));
var _lok_documentLoad = (Module['_lok_documentLoad'] = createExportWrapper(
  'lok_documentLoad',
  2
));
var _lok_documentLoadWithOptions = (Module['_lok_documentLoadWithOptions'] =
  createExportWrapper('lok_documentLoadWithOptions', 3));
var _lok_documentSaveAs = (Module['_lok_documentSaveAs'] = createExportWrapper(
  'lok_documentSaveAs',
  4
));
var _lok_documentDestroy = (Module['_lok_documentDestroy'] =
  createExportWrapper('lok_documentDestroy', 1));
var _lok_getError = (Module['_lok_getError'] = createExportWrapper(
  'lok_getError',
  1
));
var _lok_destroy = (Module['_lok_destroy'] = createExportWrapper(
  'lok_destroy',
  1
));
var _lok_documentGetParts = (Module['_lok_documentGetParts'] =
  createExportWrapper('lok_documentGetParts', 1));
var _lok_documentGetPart = (Module['_lok_documentGetPart'] =
  createExportWrapper('lok_documentGetPart', 1));
var _lok_documentSetPart = (Module['_lok_documentSetPart'] =
  createExportWrapper('lok_documentSetPart', 2));
var _lok_documentGetDocumentType = (Module['_lok_documentGetDocumentType'] =
  createExportWrapper('lok_documentGetDocumentType', 1));
var _lok_documentGetDocumentSize = (Module['_lok_documentGetDocumentSize'] =
  createExportWrapper('lok_documentGetDocumentSize', 3));
var _lok_documentInitializeForRendering = (Module[
  '_lok_documentInitializeForRendering'
] = createExportWrapper('lok_documentInitializeForRendering', 2));
var _lok_documentPaintTile = (Module['_lok_documentPaintTile'] =
  createExportWrapper('lok_documentPaintTile', 8));
var _lok_documentGetTileMode = (Module['_lok_documentGetTileMode'] =
  createExportWrapper('lok_documentGetTileMode', 1));
var _lok_documentGetTextSelection = (Module['_lok_documentGetTextSelection'] =
  createExportWrapper('lok_documentGetTextSelection', 3));
var _lok_documentSetTextSelection = (Module['_lok_documentSetTextSelection'] =
  createExportWrapper('lok_documentSetTextSelection', 4));
var _lok_documentGetSelectionType = (Module['_lok_documentGetSelectionType'] =
  createExportWrapper('lok_documentGetSelectionType', 1));
var _lok_documentResetSelection = (Module['_lok_documentResetSelection'] =
  createExportWrapper('lok_documentResetSelection', 1));
var _lok_documentPostMouseEvent = (Module['_lok_documentPostMouseEvent'] =
  createExportWrapper('lok_documentPostMouseEvent', 7));
var _lok_documentPostKeyEvent = (Module['_lok_documentPostKeyEvent'] =
  createExportWrapper('lok_documentPostKeyEvent', 4));
var _lok_documentPostUnoCommand = (Module['_lok_documentPostUnoCommand'] =
  createExportWrapper('lok_documentPostUnoCommand', 4));
var _lok_documentGetCommandValues = (Module['_lok_documentGetCommandValues'] =
  createExportWrapper('lok_documentGetCommandValues', 2));
var _lok_documentGetPartPageRectangles = (Module[
  '_lok_documentGetPartPageRectangles'
] = createExportWrapper('lok_documentGetPartPageRectangles', 1));
var _lok_documentGetPartInfo = (Module['_lok_documentGetPartInfo'] =
  createExportWrapper('lok_documentGetPartInfo', 2));
var _lok_documentGetPartName = (Module['_lok_documentGetPartName'] =
  createExportWrapper('lok_documentGetPartName', 2));
var _lok_documentPaste = (Module['_lok_documentPaste'] = createExportWrapper(
  'lok_documentPaste',
  4
));
var _lok_documentSetClientZoom = (Module['_lok_documentSetClientZoom'] =
  createExportWrapper('lok_documentSetClientZoom', 5));
var _lok_documentSetClientVisibleArea = (Module[
  '_lok_documentSetClientVisibleArea'
] = createExportWrapper('lok_documentSetClientVisibleArea', 5));
var _lok_documentGetA11yFocusedParagraph = (Module[
  '_lok_documentGetA11yFocusedParagraph'
] = createExportWrapper('lok_documentGetA11yFocusedParagraph', 1));
var _lok_documentGetA11yCaretPosition = (Module[
  '_lok_documentGetA11yCaretPosition'
] = createExportWrapper('lok_documentGetA11yCaretPosition', 1));
var _lok_documentSetAccessibilityState = (Module[
  '_lok_documentSetAccessibilityState'
] = createExportWrapper('lok_documentSetAccessibilityState', 3));
var _lok_documentGetDataArea = (Module['_lok_documentGetDataArea'] =
  createExportWrapper('lok_documentGetDataArea', 4));
var _lok_documentGetEditMode = (Module['_lok_documentGetEditMode'] =
  createExportWrapper('lok_documentGetEditMode', 1));
var _lok_documentSetEditMode = (Module['_lok_documentSetEditMode'] =
  createExportWrapper('lok_documentSetEditMode', 2));
var _lok_documentCreateView = (Module['_lok_documentCreateView'] =
  createExportWrapper('lok_documentCreateView', 1));
var _lok_documentCreateViewWithOptions = (Module[
  '_lok_documentCreateViewWithOptions'
] = createExportWrapper('lok_documentCreateViewWithOptions', 2));
var _lok_documentDestroyView = (Module['_lok_documentDestroyView'] =
  createExportWrapper('lok_documentDestroyView', 2));
var _lok_documentSetView = (Module['_lok_documentSetView'] =
  createExportWrapper('lok_documentSetView', 2));
var _lok_documentGetView = (Module['_lok_documentGetView'] =
  createExportWrapper('lok_documentGetView', 1));
var _lok_documentGetViewsCount = (Module['_lok_documentGetViewsCount'] =
  createExportWrapper('lok_documentGetViewsCount', 1));
var _lok_enableSyncEvents = (Module['_lok_enableSyncEvents'] =
  createExportWrapper('lok_enableSyncEvents', 0));
var _lok_disableSyncEvents = (Module['_lok_disableSyncEvents'] =
  createExportWrapper('lok_disableSyncEvents', 0));
var _lok_runLoop = (Module['_lok_runLoop'] = createExportWrapper(
  'lok_runLoop',
  4
));
var _lok_documentRegisterCallback = (Module['_lok_documentRegisterCallback'] =
  createExportWrapper('lok_documentRegisterCallback', 1));
var _lok_documentUnregisterCallback = (Module[
  '_lok_documentUnregisterCallback'
] = createExportWrapper('lok_documentUnregisterCallback', 1));
var _lok_hasCallbackEvents = (Module['_lok_hasCallbackEvents'] =
  createExportWrapper('lok_hasCallbackEvents', 0));
var _lok_getCallbackEventCount = (Module['_lok_getCallbackEventCount'] =
  createExportWrapper('lok_getCallbackEventCount', 0));
var _lok_pollCallback = (Module['_lok_pollCallback'] = createExportWrapper(
  'lok_pollCallback',
  3
));
var _lok_clearCallbackQueue = (Module['_lok_clearCallbackQueue'] =
  createExportWrapper('lok_clearCallbackQueue', 0));
var _lok_flushCallbacks = (Module['_lok_flushCallbacks'] = createExportWrapper(
  'lok_flushCallbacks',
  1
));
var __emscripten_tls_init = createExportWrapper('_emscripten_tls_init', 0);
var _emscripten_builtin_memalign = createExportWrapper(
  'emscripten_builtin_memalign',
  2
);
var __emscripten_proxy_main = (Module['__emscripten_proxy_main'] =
  createExportWrapper('_emscripten_proxy_main', 2));
var _emscripten_stack_get_base = () =>
  (_emscripten_stack_get_base = wasmExports['emscripten_stack_get_base'])();
var _emscripten_stack_get_end = () =>
  (_emscripten_stack_get_end = wasmExports['emscripten_stack_get_end'])();
var __emscripten_thread_init = createExportWrapper(
  '_emscripten_thread_init',
  6
);
var __emscripten_thread_crashed = createExportWrapper(
  '_emscripten_thread_crashed',
  0
);
var __emscripten_run_on_main_thread_js = createExportWrapper(
  '_emscripten_run_on_main_thread_js',
  5
);
var __emscripten_thread_free_data = createExportWrapper(
  '_emscripten_thread_free_data',
  1
);
var __emscripten_thread_exit = createExportWrapper(
  '_emscripten_thread_exit',
  1
);
var __emscripten_check_mailbox = createExportWrapper(
  '_emscripten_check_mailbox',
  0
);
var ___trap = () => (___trap = wasmExports['__trap'])();
var _emscripten_stack_init = () =>
  (_emscripten_stack_init = wasmExports['emscripten_stack_init'])();
var _emscripten_stack_set_limits = (a0, a1) =>
  (_emscripten_stack_set_limits = wasmExports['emscripten_stack_set_limits'])(
    a0,
    a1
  );
var _emscripten_stack_get_free = () =>
  (_emscripten_stack_get_free = wasmExports['emscripten_stack_get_free'])();
var __emscripten_stack_restore = (a0) =>
  (__emscripten_stack_restore = wasmExports['_emscripten_stack_restore'])(a0);
var __emscripten_stack_alloc = (a0) =>
  (__emscripten_stack_alloc = wasmExports['_emscripten_stack_alloc'])(a0);
var _emscripten_stack_get_current = () =>
  (_emscripten_stack_get_current =
    wasmExports['emscripten_stack_get_current'])();
var ___cxa_decrement_exception_refcount = createExportWrapper(
  '__cxa_decrement_exception_refcount',
  1
);
var ___cxa_increment_exception_refcount = createExportWrapper(
  '__cxa_increment_exception_refcount',
  1
);
var ___thrown_object_from_unwind_exception = createExportWrapper(
  '__thrown_object_from_unwind_exception',
  1
);
var ___get_exception_message = createExportWrapper(
  '__get_exception_message',
  3
);
function applySignatureConversions(wasmExports) {
  wasmExports = Object.assign({}, wasmExports);
  var makeWrapper_pp = (f) => (a0) => f(a0) >>> 0;
  var makeWrapper_p = (f) => () => f() >>> 0;
  var makeWrapper_p_ = (f) => (a0) => f(a0) >>> 0;
  var makeWrapper_ppp = (f) => (a0, a1) => f(a0, a1) >>> 0;
  wasmExports['__getTypeName'] = makeWrapper_pp(wasmExports['__getTypeName']);
  wasmExports['malloc'] = makeWrapper_pp(wasmExports['malloc']);
  wasmExports['pthread_self'] = makeWrapper_p(wasmExports['pthread_self']);
  wasmExports['strerror'] = makeWrapper_p_(wasmExports['strerror']);
  wasmExports['emscripten_builtin_memalign'] = makeWrapper_ppp(
    wasmExports['emscripten_builtin_memalign']
  );
  wasmExports['emscripten_stack_get_base'] = makeWrapper_p(
    wasmExports['emscripten_stack_get_base']
  );
  wasmExports['emscripten_stack_get_end'] = makeWrapper_p(
    wasmExports['emscripten_stack_get_end']
  );
  wasmExports['_emscripten_stack_alloc'] = makeWrapper_pp(
    wasmExports['_emscripten_stack_alloc']
  );
  wasmExports['emscripten_stack_get_current'] = makeWrapper_p(
    wasmExports['emscripten_stack_get_current']
  );
  return wasmExports;
}
Module['addOnPreMain'] = addOnPreMain;
Module['addOnPostRun'] = addOnPostRun;
Module['addRunDependency'] = addRunDependency;
Module['removeRunDependency'] = removeRunDependency;
Module['ENV'] = ENV;
Module['wasmTable'] = wasmTable;
Module['ccall'] = ccall;
Module['cwrap'] = cwrap;
Module['UTF8ToString'] = UTF8ToString;
Module['UTF16ToString'] = UTF16ToString;
Module['stringToUTF16'] = stringToUTF16;
Module['FS_createPreloadedFile'] = FS_createPreloadedFile;
Module['FS_unlink'] = FS_unlink;
Module['FS_createPath'] = FS_createPath;
Module['FS_createDevice'] = FS_createDevice;
Module['FS'] = FS;
Module['FS_createDataFile'] = FS_createDataFile;
Module['FS_createLazyFile'] = FS_createLazyFile;
Module['throwBindingError'] = throwBindingError;
Module['registerType'] = registerType;
var missingLibrarySymbols = [
  'writeI53ToI64',
  'writeI53ToI64Clamped',
  'writeI53ToI64Signaling',
  'writeI53ToU64Clamped',
  'writeI53ToU64Signaling',
  'readI53FromU64',
  'convertI32PairToI53',
  'convertI32PairToI53Checked',
  'convertU32PairToI53',
  'getTempRet0',
  'setTempRet0',
  'emscriptenLog',
  'runMainThreadEmAsm',
  'listenOnce',
  'autoResumeAudioContext',
  'asmjsMangle',
  'HandleAllocator',
  'getNativeTypeSize',
  'STACK_SIZE',
  'STACK_ALIGN',
  'POINTER_SIZE',
  'ASSERTIONS',
  'uleb128Encode',
  'sigToWasmTypes',
  'generateFuncType',
  'convertJsFunctionToWasm',
  'getEmptyTableSlot',
  'updateTableMap',
  'getFunctionAddress',
  'addFunction',
  'removeFunction',
  'reallyNegative',
  'unSign',
  'strLen',
  'reSign',
  'formatString',
  'intArrayToString',
  'AsciiToString',
  'stringToNewUTF8',
  'registerKeyEventCallback',
  'maybeCStringToJsString',
  'findEventTarget',
  'getBoundingClientRect',
  'fillMouseEventData',
  'registerMouseEventCallback',
  'registerWheelEventCallback',
  'registerUiEventCallback',
  'registerFocusEventCallback',
  'fillDeviceOrientationEventData',
  'registerDeviceOrientationEventCallback',
  'fillDeviceMotionEventData',
  'registerDeviceMotionEventCallback',
  'screenOrientation',
  'fillOrientationChangeEventData',
  'registerOrientationChangeEventCallback',
  'fillFullscreenChangeEventData',
  'registerFullscreenChangeEventCallback',
  'JSEvents_requestFullscreen',
  'JSEvents_resizeCanvasForFullscreen',
  'registerRestoreOldStyle',
  'hideEverythingExceptGivenElement',
  'restoreHiddenElements',
  'setLetterbox',
  'softFullscreenResizeWebGLRenderTarget',
  'doRequestFullscreen',
  'fillPointerlockChangeEventData',
  'registerPointerlockChangeEventCallback',
  'registerPointerlockErrorEventCallback',
  'requestPointerLock',
  'fillVisibilityChangeEventData',
  'registerVisibilityChangeEventCallback',
  'registerTouchEventCallback',
  'fillGamepadEventData',
  'registerGamepadEventCallback',
  'registerBeforeUnloadEventCallback',
  'fillBatteryEventData',
  'battery',
  'registerBatteryEventCallback',
  'setCanvasElementSizeCallingThread',
  'setCanvasElementSizeMainThread',
  'setCanvasElementSize',
  'getCanvasSizeCallingThread',
  'getCanvasSizeMainThread',
  'getCanvasElementSize',
  'jsStackTrace',
  'getCallstack',
  'convertPCtoSourceLocation',
  'wasiRightsToMuslOFlags',
  'wasiOFlagsToMuslOFlags',
  'safeSetTimeout',
  'setImmediateWrapped',
  'safeRequestAnimationFrame',
  'clearImmediateWrapped',
  'polyfillSetImmediate',
  'registerPostMainLoop',
  'registerPreMainLoop',
  'getPromise',
  'makePromise',
  'idsToPromises',
  'makePromiseCallback',
  'Browser_asyncPrepareDataCounter',
  'arraySum',
  'addDays',
  'FS_mkdirTree',
  '_setNetworkCallback',
  'heapObjectForWebGLType',
  'toTypedArrayIndex',
  'webgl_enable_ANGLE_instanced_arrays',
  'webgl_enable_OES_vertex_array_object',
  'webgl_enable_WEBGL_draw_buffers',
  'webgl_enable_WEBGL_multi_draw',
  'webgl_enable_EXT_polygon_offset_clamp',
  'webgl_enable_EXT_clip_control',
  'webgl_enable_WEBGL_polygon_mode',
  'emscriptenWebGLGet',
  'computeUnpackAlignedImageSize',
  'colorChannelsInGlTextureFormat',
  'emscriptenWebGLGetTexPixelData',
  'emscriptenWebGLGetUniform',
  'webglGetUniformLocation',
  'webglPrepareUniformLocationsBeforeFirstUse',
  'webglGetLeftBracePos',
  'emscriptenWebGLGetVertexAttrib',
  '__glGetActiveAttribOrUniform',
  'writeGLArray',
  'emscripten_webgl_destroy_context_before_on_calling_thread',
  'registerWebGlEventCallback',
  'runAndAbortIfError',
  'ALLOC_NORMAL',
  'ALLOC_STACK',
  'allocate',
  'writeStringToMemory',
  'writeAsciiToMemory',
  'setErrNo',
  'demangle',
  'stackTrace',
  'getFunctionArgsName',
  'createJsInvokerSignature',
  'getInheritedInstanceCount',
  'getLiveInheritedInstances',
  'setDelayFunction',
  'emval_get_global',
  'fetchDeleteCachedData',
  'fetchLoadCachedData',
  'fetchCacheData',
  'fetchXHR',
];
missingLibrarySymbols.forEach(missingLibrarySymbol);
var unexportedSymbols = [
  'run',
  'addOnPreRun',
  'addOnInit',
  'addOnExit',
  'out',
  'err',
  'callMain',
  'abort',
  'wasmMemory',
  'wasmExports',
  'GROWABLE_HEAP_I8',
  'GROWABLE_HEAP_U8',
  'GROWABLE_HEAP_I16',
  'GROWABLE_HEAP_U16',
  'GROWABLE_HEAP_I32',
  'GROWABLE_HEAP_U32',
  'GROWABLE_HEAP_F32',
  'GROWABLE_HEAP_F64',
  'writeStackCookie',
  'checkStackCookie',
  'readI53FromI64',
  'INT53_MAX',
  'INT53_MIN',
  'bigintToI53Checked',
  'stackSave',
  'stackRestore',
  'stackAlloc',
  'ptrToString',
  'zeroMemory',
  'exitJS',
  'getHeapMax',
  'growMemory',
  'ERRNO_CODES',
  'strError',
  'inetPton4',
  'inetNtop4',
  'inetPton6',
  'inetNtop6',
  'readSockaddr',
  'writeSockaddr',
  'DNS',
  'Protocols',
  'Sockets',
  'timers',
  'warnOnce',
  'readEmAsmArgsArray',
  'readEmAsmArgs',
  'runEmAsmFunction',
  'jstoi_q',
  'jstoi_s',
  'getExecutableName',
  'getDynCaller',
  'dynCall',
  'handleException',
  'keepRuntimeAlive',
  'runtimeKeepalivePush',
  'runtimeKeepalivePop',
  'callUserCallback',
  'maybeExit',
  'asyncLoad',
  'alignMemory',
  'mmapAlloc',
  'noExitRuntime',
  'getCFunc',
  'freeTableIndexes',
  'functionsInTableMap',
  'setValue',
  'getValue',
  'PATH',
  'PATH_FS',
  'UTF8Decoder',
  'UTF8ArrayToString',
  'stringToUTF8Array',
  'stringToUTF8',
  'lengthBytesUTF8',
  'intArrayFromString',
  'stringToAscii',
  'UTF16Decoder',
  'lengthBytesUTF16',
  'UTF32ToString',
  'stringToUTF32',
  'lengthBytesUTF32',
  'stringToUTF8OnStack',
  'writeArrayToMemory',
  'JSEvents',
  'specialHTMLTargets',
  'findCanvasEventTarget',
  'currentFullscreenStrategy',
  'restoreOldWindowedStyle',
  'UNWIND_CACHE',
  'ExitStatus',
  'getEnvStrings',
  'checkWasiClock',
  'doReadv',
  'doWritev',
  'initRandomFill',
  'randomFill',
  'promiseMap',
  'getExceptionMessageCommon',
  'getCppExceptionTag',
  'getCppExceptionThrownObjectFromWebAssemblyException',
  'incrementExceptionRefcount',
  'decrementExceptionRefcount',
  'getExceptionMessage',
  'Browser',
  'getPreloadedImageData__data',
  'wget',
  'MONTH_DAYS_REGULAR',
  'MONTH_DAYS_LEAP',
  'MONTH_DAYS_REGULAR_CUMULATIVE',
  'MONTH_DAYS_LEAP_CUMULATIVE',
  'isLeapYear',
  'ydayFromDate',
  'SYSCALLS',
  'getSocketFromFD',
  'getSocketAddress',
  'preloadPlugins',
  'FS_modeStringToFlags',
  'FS_getMode',
  'FS_stdin_getChar_buffer',
  'FS_stdin_getChar',
  'FS_readFile',
  'MEMFS',
  'TTY',
  'PIPEFS',
  'SOCKFS',
  'tempFixedLengthArray',
  'miniTempWebGLFloatBuffers',
  'miniTempWebGLIntBuffers',
  'GL',
  'AL',
  'GLUT',
  'EGL',
  'GLEW',
  'IDBStore',
  'SDL',
  'SDL_gfx',
  'allocateUTF8',
  'allocateUTF8OnStack',
  'print',
  'printErr',
  'PThread',
  'terminateWorker',
  'cleanupThread',
  'registerTLSInit',
  'spawnThread',
  'exitOnMainThread',
  'proxyToMainThread',
  'proxiedJSCallArgs',
  'invokeEntryPoint',
  'checkMailbox',
  'InternalError',
  'BindingError',
  'throwInternalError',
  'registeredTypes',
  'awaitingDependencies',
  'typeDependencies',
  'tupleRegistrations',
  'structRegistrations',
  'sharedRegisterType',
  'whenDependentTypesAreResolved',
  'embind_charCodes',
  'embind_init_charCodes',
  'readLatin1String',
  'getTypeName',
  'getFunctionName',
  'heap32VectorToArray',
  'requireRegisteredType',
  'usesDestructorStack',
  'checkArgCount',
  'getRequiredArgCount',
  'createJsInvoker',
  'UnboundTypeError',
  'PureVirtualError',
  'GenericWireTypeSize',
  'EmValType',
  'EmValOptionalType',
  'throwUnboundTypeError',
  'ensureOverloadTable',
  'exposePublicSymbol',
  'replacePublicSymbol',
  'extendError',
  'createNamedFunction',
  'embindRepr',
  'registeredInstances',
  'getBasestPointer',
  'registerInheritedInstance',
  'unregisterInheritedInstance',
  'getInheritedInstance',
  'registeredPointers',
  'integerReadValueFromPointer',
  'enumReadValueFromPointer',
  'floatReadValueFromPointer',
  'readPointer',
  'runDestructors',
  'newFunc',
  'craftInvokerFunction',
  'embind__requireFunction',
  'genericPointerToWireType',
  'constNoSmartPtrRawPointerToWireType',
  'nonConstNoSmartPtrRawPointerToWireType',
  'init_RegisteredPointer',
  'RegisteredPointer',
  'RegisteredPointer_fromWireType',
  'runDestructor',
  'releaseClassHandle',
  'finalizationRegistry',
  'detachFinalizer_deps',
  'detachFinalizer',
  'attachFinalizer',
  'makeClassHandle',
  'init_ClassHandle',
  'ClassHandle',
  'throwInstanceAlreadyDeleted',
  'deletionQueue',
  'flushPendingDeletes',
  'delayFunction',
  'RegisteredClass',
  'shallowCopyInternalPointer',
  'downcastPointer',
  'upcastPointer',
  'validateThis',
  'char_0',
  'char_9',
  'makeLegalFunctionName',
  'emval_freelist',
  'emval_handles',
  'emval_symbols',
  'init_emval',
  'count_emval_handles',
  'getStringOrSymbol',
  'Emval',
  'emval_returnValue',
  'emval_lookupTypes',
  'emval_methodCallers',
  'emval_addMethodCaller',
  'reflectConstruct',
  'Fetch',
];
unexportedSymbols.forEach(unexportedRuntimeSymbol);
var calledRun;
dependenciesFulfilled = function runCaller() {
  if (!calledRun) run();
  if (!calledRun) dependenciesFulfilled = runCaller;
};
function callMain(args = []) {
  assert(
    runDependencies == 0,
    'cannot call main when async dependencies remain! (listen on Module["onRuntimeInitialized"])'
  );
  assert(
    __ATPRERUN__.length == 0,
    'cannot call main when preRun functions remain to be called'
  );
  var entryFunction = __emscripten_proxy_main;
  runtimeKeepalivePush();
  args.unshift(thisProgram);
  var argc = args.length;
  var argv = stackAlloc((argc + 1) * 4);
  var argv_ptr = argv;
  args.forEach((arg) => {
    GROWABLE_HEAP_U32()[(argv_ptr >>> 2) >>> 0] = stringToUTF8OnStack(arg);
    argv_ptr += 4;
  });
  GROWABLE_HEAP_U32()[(argv_ptr >>> 2) >>> 0] = 0;
  try {
    var ret = entryFunction(argc, argv);
    exitJS(ret, true);
    return ret;
  } catch (e) {
    return handleException(e);
  }
}
function stackCheckInit() {
  assert(!ENVIRONMENT_IS_PTHREAD);
  _emscripten_stack_init();
  writeStackCookie();
}
function run(args = arguments_) {
  if (runDependencies > 0) {
    return;
  }
  if (ENVIRONMENT_IS_PTHREAD) {
    initRuntime();
    return;
  }
  stackCheckInit();
  preRun();
  if (runDependencies > 0) {
    return;
  }
  function doRun() {
    if (calledRun) return;
    calledRun = true;
    Module['calledRun'] = true;
    if (ABORT) return;
    initRuntime();
    preMain();
    Module['onRuntimeInitialized']?.();
    if (shouldRunNow) callMain(args);
    postRun();
  }
  if (Module['setStatus']) {
    Module['setStatus']('Running...');
    setTimeout(() => {
      setTimeout(() => Module['setStatus'](''), 1);
      doRun();
    }, 1);
  } else {
    doRun();
  }
  checkStackCookie();
}
function checkUnflushedContent() {
  var oldOut = out;
  var oldErr = err;
  var has = false;
  out = err = (x) => {
    has = true;
  };
  try {
    _fflush(0);
    ['stdout', 'stderr'].forEach((name) => {
      var info = FS.analyzePath('/dev/' + name);
      if (!info) return;
      var stream = info.object;
      var rdev = stream.rdev;
      var tty = TTY.ttys[rdev];
      if (tty?.output?.length) {
        has = true;
      }
    });
  } catch (e) {}
  out = oldOut;
  err = oldErr;
  if (has) {
    warnOnce(
      'stdio streams had content in them that was not flushed. you should set EXIT_RUNTIME to 1 (see the Emscripten FAQ), or make sure to emit a newline when you printf etc.'
    );
  }
}
if (Module['preInit']) {
  if (typeof Module['preInit'] == 'function')
    Module['preInit'] = [Module['preInit']];
  while (Module['preInit'].length > 0) {
    Module['preInit'].pop()();
  }
}
var shouldRunNow = true;
if (Module['noInitialRun']) shouldRunNow = false;
run();
