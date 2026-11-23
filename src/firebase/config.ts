import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  Auth,
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  setPersistence,
  GoogleAuthProvider,
} from 'firebase/auth';
import {
  Firestore,
  DocumentReference,
  DocumentSnapshot,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  doc,
  getDoc,
  getDocFromCache,
  getDocFromServer,
  enableNetwork,
} from 'firebase/firestore';
import { getAnalytics, isSupported } from 'firebase/analytics';
import firebaseConfig from '../../firebase-applet-config.json';

export const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

/* Connect to Firestore with persistent IndexedDB cache and forced HTTP long-polling so proxied/iframe networks never stall on WebChannel */
const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
let dbInstance: Firestore;

try {
  dbInstance = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
      experimentalForceLongPolling: true,
    },
    databaseId
  );
} catch {
  try {
    dbInstance = initializeFirestore(
      app,
      {
        localCache: memoryLocalCache(),
        experimentalForceLongPolling: true,
      },
      databaseId
    );
  } catch {
    dbInstance = getFirestore(app, databaseId);
  }
}

export const db = dbInstance;

/* Initialize Auth with multi-layer device persistence (IndexedDB -> localStorage) so users stay logged in indefinitely */
let authInstance: Auth;
try {
  authInstance = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  });
} catch {
  authInstance = getAuth(app);
  setPersistence(authInstance, indexedDBLocalPersistence)
    .catch(() => setPersistence(authInstance, browserLocalPersistence))
    .catch(() => {});
}

export const auth = authInstance;
export const googleProvider = new GoogleAuthProvider();

export function isFirestoreOfflineError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code || '') : '';
  const message =
    error instanceof Error
      ? error.message
      : 'message' in error
        ? String((error as { message?: unknown }).message || '')
        : '';
  return (
    code === 'unavailable' ||
    code === 'firestore/unavailable' ||
    /client is offline|could not reach cloud firestore backend|failed to get document because the client is offline/i.test(
      message
    )
  );
}

export async function getDocResilient<T>(
  ref: DocumentReference<T>,
  options: { retryOnOffline?: boolean } = {}
): Promise<{ snapshot: DocumentSnapshot<T> | null; offline: boolean; fromCache: boolean }> {
  const { retryOnOffline = true } = options;
  try {
    const snapshot = await getDoc(ref);
    return { snapshot, offline: false, fromCache: snapshot.metadata.fromCache };
  } catch (error) {
    if (!isFirestoreOfflineError(error)) {
      throw error;
    }

    try {
      const cached = await getDocFromCache(ref);
      return { snapshot: cached, offline: true, fromCache: true };
    } catch {
      // Not present in local IndexedDB cache yet
    }

    if (retryOnOffline && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      await enableNetwork(db).catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 900));
      try {
        const retried = await getDoc(ref);
        return { snapshot: retried, offline: false, fromCache: retried.metadata.fromCache };
      } catch (retryError) {
        if (!isFirestoreOfflineError(retryError)) {
          throw retryError;
        }
      }
    }

    return { snapshot: null, offline: true, fromCache: false };
  }
}

// Request persistent browser/PWA storage permission silently and re-enable Firestore network when connectivity returns
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    enableNetwork(db).catch(() => {});
  });

  if (navigator.storage && typeof navigator.storage.persist === 'function') {
    navigator.storage.persisted().then((alreadyPersisted) => {
      if (!alreadyPersisted) {
        navigator.storage.persist().catch(() => {});
      }
    }).catch(() => {});
  }

  isSupported().then((supported) => {
    if (supported) {
      getAnalytics(app);
    }
  }).catch(() => {});
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline connection detected:', error instanceof Error ? error.message : String(error));
    }
    return false;
  }
}
