import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  googleProvider,
  testConnection,
  analyticsPromise,
  isVerifiedAdminEmail,
} from '../lib/firebase.js';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdminVerified: boolean;
  firestoreConnected: boolean | null;
  analyticsReady: boolean;
  authError: string | null;
  signingIn: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signOutFirebase: () => Promise<void>;
  retestConnection: () => Promise<boolean>;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  authReady: false,
  isAdminVerified: false,
  firestoreConnected: null,
  analyticsReady: false,
  authError: null,
  signingIn: false,
  signInWithGoogle: async () => null,
  signOutFirebase: async () => {},
  retestConnection: async () => false,
});

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [firestoreConnected, setFirestoreConnected] = useState<boolean | null>(null);
  const [analyticsReady, setAnalyticsReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const retestConnection = useCallback(async () => {
    const ok = await testConnection();
    setFirestoreConnected(ok);
    return ok;
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });

    void retestConnection();
    void analyticsPromise.then((inst) => {
      setAnalyticsReady(Boolean(inst));
    });

    return () => unsubscribe();
  }, [retestConnection]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Firebase Google sign-in failed.';
      setAuthError(msg);
      console.error('Firebase Google sign-in error:', err);
      return null;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutFirebase = useCallback(async () => {
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Firebase sign-out error:', err);
    }
  }, []);

  const isAdminVerified = Boolean(
    user && isVerifiedAdminEmail(user.email, user.emailVerified)
  );

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        isAdminVerified,
        firestoreConnected,
        analyticsReady,
        authError,
        signingIn,
        signInWithGoogle,
        signOutFirebase,
        retestConnection,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export const useFirebase = () => useContext(FirebaseContext);
