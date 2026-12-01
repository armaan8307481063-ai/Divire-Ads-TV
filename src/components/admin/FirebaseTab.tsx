import React, { useState } from 'react';
import {
  Flame,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  LogIn,
  LogOut,
  ShieldCheck,
  Database,
  ExternalLink,
  Activity,
} from 'lucide-react';
import { useFirebase } from '../../context/FirebaseContext.js';
import {
  firebaseProjectInfo,
  saveInquiryToFirestore,
  fetchInquiriesFromFirestore,
} from '../../lib/firebase.js';
import type { ContactInquiry } from '../../types.js';

interface FirebaseTabProps {
  inquiries: ContactInquiry[];
  onRefresh: () => void;
}

export const FirebaseTab: React.FC<FirebaseTabProps> = ({ inquiries, onRefresh }) => {
  const {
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
  } = useFirebase();

  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [firestoreCount, setFirestoreCount] = useState<number | null>(null);

  const handleTest = async () => {
    setTesting(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const ok = await retestConnection();
      if (isAdminVerified) {
        const docs = await fetchInquiriesFromFirestore();
        setFirestoreCount(docs.length);
        setStatusMessage(
          `Connected to Firebase project "${firebaseProjectInfo.projectId}". Found ${docs.length} inquiry record(s) in Firestore.`
        );
      } else if (ok) {
        setStatusMessage(
          `Connected to Firebase project "${firebaseProjectInfo.projectId}". Sign in with Google to authorize admin Firestore read/sync.`
        );
      } else {
        setErrorMessage('Firestore reported offline. Check network or Firebase configuration.');
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to test Firestore connection.');
    } finally {
      setTesting(false);
    }
  };

  const handleSyncToFirestore = async () => {
    setSyncing(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      let synced = 0;
      for (const inq of inquiries) {
        await saveInquiryToFirestore({
          id: inq.id,
          name: inq.name,
          brandName: inq.brandName,
          email: inq.email,
          phone: inq.phone,
          services: inq.services,
          message: inq.message,
        });
        synced += 1;
      }
      setStatusMessage(`Synced ${synced} inquiry record(s) into Firestore (${firebaseProjectInfo.projectId}).`);
      onRefresh();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to sync inquiries to Firestore.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Main Connection Card */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center font-bold">
              <Flame className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-neutral-900 dark:text-white">
                  Firebase Cloud Integration
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  {firestoreConnected === false ? 'Offline' : 'Connected'}
                </span>
              </div>
              <p className="text-xs text-neutral-500 mt-0.5 font-mono">
                Project ID: {firebaseProjectInfo.projectId}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 text-xs font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-700 transition-colors cursor-pointer"
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Test Connection</span>
            </button>

            <button
              type="button"
              onClick={handleSyncToFirestore}
              disabled={syncing || inquiries.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#28651B] hover:bg-[#1C4813] disabled:opacity-60 text-white text-xs font-semibold transition-all shadow-2xs cursor-pointer"
            >
              {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5 text-[#D9A51B]" />}
              <span>Sync Inquiries to Firestore</span>
            </button>
          </div>
        </div>

        {/* Status / Error Alerts */}
        {statusMessage && (
          <div className="mt-4 p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {(errorMessage || authError) && (
          <div className="mt-4 p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-800 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="break-all">{errorMessage || authError}</span>
          </div>
        )}

        {/* Project Details Grid */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
            <span className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider block">
              Auth Domain
            </span>
            <span className="font-mono text-neutral-900 dark:text-neutral-100 mt-1 block truncate">
              {firebaseProjectInfo.authDomain}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
            <span className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider block">
              Storage Bucket
            </span>
            <span className="font-mono text-neutral-900 dark:text-neutral-100 mt-1 block truncate">
              {firebaseProjectInfo.storageBucket}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
            <span className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider block">
              Firestore Database ID
            </span>
            <span className="font-mono text-neutral-900 dark:text-neutral-100 mt-1 block truncate">
              {firebaseProjectInfo.firestoreDatabaseId}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
            <span className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider block">
              Google Analytics
            </span>
            <span className="font-mono text-neutral-900 dark:text-neutral-100 mt-1 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-600" />
              {firebaseProjectInfo.measurementId} ({analyticsReady ? 'Active' : 'Initialized'})
            </span>
          </div>
        </div>
      </div>

      {/* Firebase Google Admin Authentication Card */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#28651B]/10 text-[#28651B] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                Firebase Admin Authentication (Google Sign-In)
              </h3>
              <p className="text-xs text-neutral-500 mt-1">
                Sign in with your verified Google account to read, update, and stream live customer enquiries from Firestore.
              </p>
            </div>
          </div>

          <div>
            {!authReady ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Checking session...
              </span>
            ) : user ? (
              <button
                type="button"
                onClick={signOutFirebase}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 text-xs font-semibold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out Firebase</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={signingIn}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D9A51B] hover:bg-[#C49214] text-[#1C4813] text-xs font-bold shadow-xs cursor-pointer"
              >
                {signingIn ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>

        {user && (
          <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-neutral-900 dark:text-white block">
                Signed in as: {user.email}
              </span>
              <span className="text-neutral-500">
                {isAdminVerified
                  ? 'Verified Administrator — Real-time Firestore sync enabled.'
                  : 'Signed in, but this email is not in the Firestore admin allowlist.'}
                {firestoreCount !== null ? ` (${firestoreCount} docs in Firestore)` : ''}
              </span>
            </div>
            <a
              href={`https://console.firebase.google.com/project/${firebaseProjectInfo.projectId}/firestore`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[#28651B] hover:underline font-semibold whitespace-nowrap"
            >
              <span>Open Firebase Console</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
