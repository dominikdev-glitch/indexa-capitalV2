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
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import { getAnalytics, isSupported } from 'firebase/analytics';
import firebaseConfig from '../../firebase-applet-config.json';

export const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

/* Connect to Firestore with persistent IndexedDB device cache so state survives offline/restarts */
let dbInstance: Firestore;
const customDbId =
  firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
    ? firebaseConfig.firestoreDatabaseId
    : undefined;

try {
  dbInstance = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    },
    customDbId
  );
} catch {
  dbInstance = customDbId ? getFirestore(app, customDbId) : getFirestore(app);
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

// Request persistent browser/PWA storage permission silently so OS never evicts IndexedDB session tokens
if (typeof window !== 'undefined') {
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
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore offline connection detected:', error.message);
    }
    return false;
  }
}
