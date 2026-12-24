import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, initializeFirestore, Timestamp } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyB5YtYhvmcA4IBQ_g14X9nqPtwWSpWMt6Q',
  authDomain: 'pharmamate-d15f0.firebaseapp.com',
  projectId: 'pharmamate-d15f0',
  storageBucket: 'pharmamate-d15f0.firebasestorage.app',
  messagingSenderId: '742682181298',
  appId: '1:742682181298:web:d93517899068ec5c4f93ab',
  measurementId: 'G-H98CEKQDL1',
};

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(app, {
  experimentalAutoDetectLongPolling: true,
});
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error(
        'Please check your Firebase configuration (confirm Firestore Database is created in project pharmamate-d15f0).',
      );
    }
  }
}

void testConnection();

export interface AppTimestamp {
  toMillis(): number;
  toDate(): Date;
  toISOString(): string;
}

export function toAppTimestamp(
  value?: Timestamp | string | number | Date | { seconds?: number; toDate?: () => Date } | null,
): AppTimestamp {
  let date: Date;
  if (value instanceof Timestamp) {
    date = value.toDate();
  } else if (value instanceof Date) {
    date = value;
  } else if (value && typeof value === 'object' && typeof value.toDate === 'function') {
    date = value.toDate();
  } else if (value && typeof value === 'object' && typeof value.seconds === 'number') {
    date = new Date(value.seconds * 1000);
  } else if (typeof value === 'string' || typeof value === 'number') {
    date = new Date(value);
  } else {
    date = new Date();
  }
  const safeMs = Number.isNaN(date.getTime()) ? Date.now() : date.getTime();
  const safeDate = new Date(safeMs);
  return {
    toMillis: () => safeMs,
    toDate: () => safeDate,
    toISOString: () => safeDate.toISOString(),
  };
}
