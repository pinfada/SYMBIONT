/**
 * Global test setup
 * Mocks for browser APIs and global objects
 */

import '@testing-library/jest-dom';
import { TextEncoder, TextDecoder } from 'util';

// Polyfill for TextEncoder/TextDecoder
global.TextEncoder = TextEncoder;
global.TextDecoder = TextDecoder as any;

// Mock chrome API
global.chrome = {
  runtime: {
    sendMessage: jest.fn(),
    onMessage: {
      addListener: jest.fn(),
      removeListener: jest.fn()
    },
    getManifest: jest.fn(() => ({ version: '1.0.0' })),
    id: 'test-extension-id'
  },
  storage: {
    local: {
      get: jest.fn(),
      set: jest.fn(),
      remove: jest.fn(),
      clear: jest.fn()
    },
    sync: {
      get: jest.fn(),
      set: jest.fn(),
      remove: jest.fn(),
      clear: jest.fn()
    },
    onChanged: {
      addListener: jest.fn(),
      removeListener: jest.fn(),
      hasListener: jest.fn(() => false)
    }
  },
  tabs: {
    query: jest.fn(),
    sendMessage: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn()
  }
} as any;

// Mock IndexedDB
class MockIDBRequest {
  result: any = null;
  error: any = null;
  onsuccess: ((e: any) => void) | null = null;
  onerror: ((e: any) => void) | null = null;

  constructor(result?: any) {
    this.result = result;
    // Simulate async success
    setTimeout(() => {
      if (this.onsuccess) {
        this.onsuccess({ target: { result: this.result } });
      }
    }, 0);
  }
}

class MockIDBObjectStore {
  add = jest.fn(() => new MockIDBRequest());
  put = jest.fn(() => new MockIDBRequest());
  get = jest.fn(() => new MockIDBRequest());
  delete = jest.fn(() => new MockIDBRequest());
  clear = jest.fn(() => new MockIDBRequest());
  openCursor = jest.fn(() => new MockIDBRequest(null));
  createIndex = jest.fn();
  index = jest.fn(() => this);
  count = jest.fn(() => new MockIDBRequest(0));
}

class MockIDBTransaction {
  objectStore = jest.fn(() => new MockIDBObjectStore());
  oncomplete: (() => void) | null = null;
  onerror: ((e: any) => void) | null = null;

  constructor() {
    // Simulate async complete
    setTimeout(() => {
      if (this.oncomplete) {
        this.oncomplete();
      }
    }, 0);
  }
}

class MockIDBDatabase {
  objectStoreNames = { contains: jest.fn(() => false), length: 0 };
  createObjectStore = jest.fn(() => new MockIDBObjectStore());
  deleteObjectStore = jest.fn();
  transaction = jest.fn(() => new MockIDBTransaction());
  close = jest.fn();
}

// Fonctions SIMPLES (pas jest.fn) : survivent à resetMocks, qui sinon efface
// l'implémentation et fait renvoyer undefined à indexedDB.open (→ erreur
// « Cannot set onerror of undefined »).
global.indexedDB = {
  open: (_name: string, _version?: number) => {
    const db = new MockIDBDatabase();
    const request = new MockIDBRequest(db);
    (request as any).onupgradeneeded = null;
    (request as any).onsuccess = null;
    (request as any).onerror = null;

    // Séquence réaliste : upgrade (création des object stores) puis success.
    setTimeout(() => {
      if ((request as any).onupgradeneeded) {
        (request as any).onupgradeneeded({ target: { result: db } });
      }
      if ((request as any).onsuccess) {
        (request as any).onsuccess({ target: { result: db } });
      }
    }, 0);

    return request;
  },
  deleteDatabase: (_name: string) => {
    const request = new MockIDBRequest();
    (request as any).onsuccess = null;
    (request as any).onerror = null;

    setTimeout(() => {
      if ((request as any).onsuccess) {
        (request as any).onsuccess({ target: { result: undefined } });
      }
    }, 0);

    return request;
  }
} as any;

// Mock WebGL
class MockWebGLRenderingContext {
  canvas = { width: 800, height: 600 };
  createShader = jest.fn(() => ({}));
  shaderSource = jest.fn();
  compileShader = jest.fn();
  getShaderParameter = jest.fn(() => true);
  createProgram = jest.fn(() => ({}));
  attachShader = jest.fn();
  linkProgram = jest.fn();
  getProgramParameter = jest.fn(() => true);
  useProgram = jest.fn();
  getAttribLocation = jest.fn(() => 0);
  getUniformLocation = jest.fn(() => 0);
  enableVertexAttribArray = jest.fn();
  createBuffer = jest.fn(() => ({}));
  bindBuffer = jest.fn();
  bufferData = jest.fn();
  vertexAttribPointer = jest.fn();
  uniform1f = jest.fn();
  uniform2f = jest.fn();
  uniform3f = jest.fn();
  uniform4f = jest.fn();
  uniformMatrix4fv = jest.fn();
  viewport = jest.fn();
  clearColor = jest.fn();
  clear = jest.fn();
  enable = jest.fn();
  disable = jest.fn();
  blendFunc = jest.fn();
  drawArrays = jest.fn();
  drawElements = jest.fn();
  createTexture = jest.fn(() => ({}));
  bindTexture = jest.fn();
  texImage2D = jest.fn();
  texParameteri = jest.fn();
  deleteShader = jest.fn();
  deleteProgram = jest.fn();
  deleteBuffer = jest.fn();
  deleteTexture = jest.fn();
  getError = jest.fn(() => 0);
  // Constantes de chaînes d'info (VENDOR/RENDERER/VERSION/GLSL)
  VENDOR = 0x1F00;
  RENDERER = 0x1F01;
  VERSION = 0x1F02;
  SHADING_LANGUAGE_VERSION = 0x8B8C;
  // Méthodes en fonctions simples (survivent à resetMocks, cf. getContext)
  getParameter = (p: number) => {
    // Ces paramètres renvoient une chaîne en WebGL ; les autres, un nombre.
    return [0x1F00, 0x1F01, 0x1F02, 0x8B8C].includes(p) ? 'Mock WebGL 1.0' : 4096;
  };
  getSupportedExtensions = () => [] as string[];
  isContextLost = () => false;
  getExtension = (name: string) => {
    if (name === 'WEBGL_lose_context') {
      return { loseContext: () => undefined, restoreContext: () => undefined };
    }
    return null;
  };
  // VAO (WebGL2)
  createVertexArray = () => ({});
  deleteVertexArray = () => undefined;
  bindVertexArray = () => undefined;
  activeTexture = () => undefined;
  generateMipmap = () => undefined;
  pixelStorei = () => undefined;
  scissor = () => undefined;
  ARRAY_BUFFER = 0x8892;
  ELEMENT_ARRAY_BUFFER = 0x8893;
  STATIC_DRAW = 0x88E4;
  FLOAT = 0x1406;
  VERTEX_SHADER = 0x8B31;
  FRAGMENT_SHADER = 0x8B30;
  COMPILE_STATUS = 0x8B81;
  LINK_STATUS = 0x8B82;
  COLOR_BUFFER_BIT = 0x00004000;
  DEPTH_BUFFER_BIT = 0x00000100;
  BLEND = 0x0BE2;
  SRC_ALPHA = 0x0302;
  ONE_MINUS_SRC_ALPHA = 0x0303;
  TRIANGLES = 0x0004;
  TEXTURE_2D = 0x0DE1;
  TEXTURE0 = 0x84C0;
  RGBA = 0x1908;
  UNSIGNED_BYTE = 0x1401;
  TEXTURE_WRAP_S = 0x2802;
  TEXTURE_WRAP_T = 0x2803;
  TEXTURE_MIN_FILTER = 0x2801;
  TEXTURE_MAG_FILTER = 0x2800;
  CLAMP_TO_EDGE = 0x812F;
  LINEAR = 0x2601;
  NO_ERROR = 0;
}

// Fonction SIMPLE (pas jest.fn) : `resetMocks: true` efface l'implémentation
// des jest.fn avant chaque test, ce qui faisait renvoyer `undefined` à
// getContext. Une fonction ordinaire survit au reset ; les tests qui ont
// besoin de l'espionner peuvent toujours utiliser jest.spyOn.
HTMLCanvasElement.prototype.getContext = function (contextType: string) {
  if (contextType === 'webgl' || contextType === 'webgl2' || contextType === 'experimental-webgl') {
    return new MockWebGLRenderingContext();
  }
  return null;
} as any;

// Crypto pour les tests. jsdom expose déjà `crypto` (getRandomValues) mais
// SANS SubtleCrypto ; et il l'expose en getter sans setter, donc un
// `global.crypto = {…}` est silencieusement ignoré. On greffe donc `subtle`
// (vrai WebCrypto de Node : SHA-256, etc.) sur l'objet crypto existant.
const nodeWebCrypto: Crypto | undefined = (() => {
  try { return (require('crypto').webcrypto) as Crypto; } catch { return undefined; }
})();
if (!global.crypto) {
  // Environnement sans crypto : mock minimal.
  (global as any).crypto = {
    getRandomValues: (array: Uint8Array | Uint32Array) => {
      for (let i = 0; i < array.length; i++) array[i] = Math.floor(Math.random() * 256);
      return array;
    },
    randomUUID: () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    }),
    subtle: nodeWebCrypto?.subtle,
  };
} else if (!(global.crypto as { subtle?: unknown }).subtle && nodeWebCrypto?.subtle) {
  try {
    Object.defineProperty(global.crypto, 'subtle', { value: nodeWebCrypto.subtle, configurable: true });
  } catch { /* propriété non configurable : on laisse tel quel */ }
}

// Mock performance API
global.performance = {
  now: jest.fn(() => Date.now()),
  mark: jest.fn(),
  measure: jest.fn(),
  getEntriesByType: jest.fn(() => []),
  getEntriesByName: jest.fn(() => []),
  clearMarks: jest.fn(),
  clearMeasures: jest.fn()
} as any;

// Mock fetch
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve({}),
    text: () => Promise.resolve(''),
    blob: () => Promise.resolve(new Blob()),
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
    headers: new Headers(),
    status: 200,
    statusText: 'OK'
  })
) as any;

// Mock localStorage
const localStorageMock = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  clear: jest.fn(),
  length: 0,
  key: jest.fn()
};
global.localStorage = localStorageMock as any;

// Mock sessionStorage
global.sessionStorage = localStorageMock as any;

// Mock requestAnimationFrame — fonction simple (survit à resetMocks, qui
// sinon efface l'implémentation et fait renvoyer undefined au lieu d'un id).
global.requestAnimationFrame = function (cb: FrameRequestCallback) {
  return setTimeout(() => cb(Date.now()), 16) as unknown as number;
} as any;

global.cancelAnimationFrame = function (id: number) {
  clearTimeout(id);
} as any;

// Mock IntersectionObserver
class MockIntersectionObserver {
  observe = jest.fn();
  unobserve = jest.fn();
  disconnect = jest.fn();

  constructor(callback: any, options?: any) {}
}
global.IntersectionObserver = MockIntersectionObserver as any;

// Mock MutationObserver
class MockMutationObserver {
  observe = jest.fn();
  disconnect = jest.fn();
  takeRecords = jest.fn(() => []);

  constructor(callback: any) {}
}
global.MutationObserver = MockMutationObserver as any;

// Mock ResizeObserver
class MockResizeObserver {
  observe = jest.fn();
  unobserve = jest.fn();
  disconnect = jest.fn();

  constructor(callback: any) {}
}
global.ResizeObserver = MockResizeObserver as any;

// Mock console methods to avoid noise in tests
const originalConsole = { ...console };
global.console = {
  ...console,
  log: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  info: jest.fn(),
  debug: jest.fn(),
  trace: jest.fn()
};

// Restore original console for debugging if needed
(global as any).originalConsole = originalConsole;