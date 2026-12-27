import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  User,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const ADMIN_EMAILS = [
  'marcohigelav@gmail.com',
  'contato@higlavoficial.com',
] as const;
export const ADMIN_EMAIL = ADMIN_EMAILS[0];

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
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
  path: string | null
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

export function formatUserFriendlyError(err: unknown, fallback = 'Não foi possível salvar. Tente novamente.'): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  let detail = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string; path?: string | null };
    if (parsed && typeof parsed.error === 'string') {
      detail = parsed.error;
      const lowerDetail = detail.toLowerCase();
      if (lowerDetail.includes('permission') || lowerDetail.includes('missing or insufficient')) {
        if (parsed.path?.startsWith('clients/')) {
          return 'Este telefone já está cadastrado ou você não tem permissão para salvar este cliente.';
        }
        if (parsed.path?.startsWith('settings/')) {
          return 'Sem permissão ou dados inválidos ao salvar as configurações. Confira se o WhatsApp tem pelo menos 8 dígitos e se você está logado como administrador verificado.';
        }
        if (parsed.path?.startsWith('admins/')) {
          return 'Confira se o telefone tem entre 8 e 15 dígitos e se você está logado como administrador.';
        }
        return 'Permissão negada ou dados inválidos. Verifique se está logado na conta correta.';
      }
      if (lowerDetail.includes('not-found') || lowerDetail.includes('no document to update')) {
        return 'Registro não encontrado no banco de dados. Recarregue a página e tente novamente.';
      }
      if (lowerDetail.includes('unavailable') || lowerDetail.includes('offline') || lowerDetail.includes('network')) {
        return 'Sem conexão com o servidor. Verifique sua internet e tente novamente.';
      }
      if (lowerDetail.includes('invalid argument') || lowerDetail.includes('too large')) {
        return 'Algum campo ou imagem ultrapassou o tamanho permitido.';
      }
    }
  } catch {
    // Plain error message (e.g. validation error thrown directly)
    if (raw && !raw.includes('{') && raw.length <= 220) {
      return raw;
    }
  }
  const lower = detail.toLowerCase();
  if (lower.includes('offline') || lower.includes('network') || lower.includes('unavailable')) {
    return 'Sem conexão com o servidor. Verifique sua internet e tente novamente.';
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'Permissão negada pelo banco de dados. Confira se você está logado como administrador.';
  }
  if (lower.includes('already-exists')) {
    return 'Este registro já existe no sistema.';
  }
  return fallback;
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function isListedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (ADMIN_EMAILS as readonly string[]).includes(normalized);
}

export function isAdminEmail(email?: string | null, emailVerified?: boolean): boolean {
  return Boolean(emailVerified && isListedAdminEmail(email));
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmail(email: string, password: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  try {
    await sendEmailVerification(cred.user);
  } catch {
    // Non-blocking: verification email can be resent later
  }
  return cred;
}

export async function sendVerificationEmail(user: User) {
  return sendEmailVerification(user);
}

export async function sendPasswordReset(email: string) {
  return sendPasswordResetEmail(auth, email.trim());
}

export async function logoutFirebase() {
  return signOut(auth);
}
