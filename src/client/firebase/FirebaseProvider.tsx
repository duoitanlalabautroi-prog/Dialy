import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './firebase.ts';

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  role: 'teacher' | 'admin';
}

interface FirebaseContextValue {
  user: User | null;
  profile: CloudUserProfile | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  connectionOk: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

const BOOTSTRAPPED_ADMIN_EMAIL = 'duoitanlalabautroi@gmail.com';

async function syncUserProfileDoc(user: User): Promise<CloudUserProfile | null> {
  if (!user.emailVerified || !user.email) {
    return null;
  }
  const safeUid = user.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);
  const displayName = (user.displayName || user.email.split('@')[0] || 'Giáo viên').slice(0, 100);
  const email = user.email.slice(0, 160);
  const photoURL = user.photoURL ? user.photoURL.slice(0, 500) : '';
  const assignedRole: 'teacher' | 'admin' =
    email === BOOTSTRAPPED_ADMIN_EMAIL ? 'admin' : 'teacher';

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (!snap.exists()) {
    const payload: Record<string, unknown> = {
      uid: safeUid,
      displayName,
      email,
      role: assignedRole,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (photoURL) payload.photoURL = photoURL;
    try {
      await setDoc(ref, payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
    return {
      uid: safeUid,
      displayName,
      email,
      ...(photoURL ? { photoURL } : {}),
      role: assignedRole,
    };
  }

  const existing = snap.data();
  const nextProfile: CloudUserProfile = {
    uid: safeUid,
    displayName: typeof existing.displayName === 'string' ? existing.displayName : displayName,
    email: typeof existing.email === 'string' ? existing.email : email,
    photoURL: typeof existing.photoURL === 'string' ? existing.photoURL : photoURL || undefined,
    role: existing.role === 'admin' ? 'admin' : 'teacher',
  };

  if (existing.displayName !== displayName || (photoURL && existing.photoURL !== photoURL)) {
    const patch: Record<string, unknown> = {
      displayName,
      updatedAt: serverTimestamp(),
    };
    if (photoURL) patch.photoURL = photoURL;
    try {
      await updateDoc(ref, patch);
      nextProfile.displayName = displayName;
      if (photoURL) nextProfile.photoURL = photoURL;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  return nextProfile;
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<CloudUserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [connectionOk, setConnectionOk] = useState(true);

  useEffect(() => {
    void testConnection().then((ok) => setConnectionOk(ok));
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setAuthReady(true);
        return;
      }
      void syncUserProfileDoc(nextUser)
        .then((prof) => {
          setProfile(prof);
        })
        .catch((err) => {
          setAuthError(err instanceof Error ? err.message : 'Không thể đồng bộ hồ sơ Cloud.');
        })
        .finally(() => {
          setAuthReady(true);
        });
    });
    return unsub;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Bạn đã đóng cửa sổ đăng nhập Google.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Trình duyệt đang chặn cửa sổ popup đăng nhập.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Đăng nhập Google thất bại.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setProfile(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Đăng xuất thất bại.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        profile,
        authReady,
        authBusy,
        authError,
        connectionOk,
        signInWithGoogle,
        signOutUser,
        clearAuthError,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used within FirebaseProvider');
  }
  return ctx;
}
