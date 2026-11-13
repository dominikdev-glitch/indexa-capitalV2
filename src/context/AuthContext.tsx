import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  collection,
  query,
  where,
  orderBy,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider, testConnection } from '../firebase/config.ts';
import { handleFirestoreError, OperationType } from '../firebase/errors.ts';
import {
  UserProfile,
  Wallet,
  NotificationItem,
  KYCStatus,
} from '../types/index.ts';
import {
  initializeDefaultPlans,
  getOrCreateWallet,
  syncUserReferralAttribution,
} from '../services/financialEngine.ts';
import {
  clearPendingReferralCode,
  extractReferralCodeFromUrl,
  getPendingReferralCode,
  savePendingReferralCode,
} from '../utils/referral.ts';

interface AuthContextType {
  firebaseUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  wallet: Wallet | null;
  notifications: NotificationItem[];
  unreadCount: number;
  loading: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (params: {
    fullName: string;
    email: string;
    password: string;
    referralCode?: string;
  }) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  submitKYC: (details: { fullName: string; investorTier: 'standard' | 'qualified' | 'institutional'; companyName?: string }) => Promise<void>;
  markNotificationAsRead: (id: string) => Promise<void>;
  refreshWallet: () => Promise<void>;
  updateAvatar: (avatarId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const PENDING_SIGNUP_NAME_KEY = 'indexa_pending_signup_name';

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been suspended. Contact Indexa Capital compliance.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a moment or reset your password.';
    case 'auth/popup-closed-by-user':
      return 'Authentication window was closed before completion.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Allow popups for this site and try again.';
    case 'auth/cancelled-popup-request':
      return 'Sign-in request was superseded. Please try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is currently disabled on this project. Enable Email/Password authentication in project settings.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to the authentication gateway. Check your connection and try again.';
    default:
      if (error instanceof Error && error.message) {
        return error.message.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?$/i, '');
      }
      return 'Authentication failed. Please try again.';
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [hasAdminDoc, setHasAdminDoc] = useState(false);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Verify Firestore connectivity on boot
  useEffect(() => {
    testConnection().catch(() => {});
  }, []);

  // Sync Firebase Auth State & bootstrap Firestore user/wallet
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);

      if (user) {
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const userSnap = await getDoc(userDocRef);
          const pendingName = localStorage.getItem(PENDING_SIGNUP_NAME_KEY);
          const pendingReferralCode = getPendingReferralCode() || extractReferralCodeFromUrl();

          let profile: UserProfile;
          if (!userSnap.exists()) {
            const resolvedName =
              user.displayName?.trim() ||
              pendingName?.trim() ||
              user.email?.split('@')[0] ||
              'Investor';

            const attribution = await syncUserReferralAttribution({
              userId: user.uid,
              fullName: resolvedName,
              email: user.email || '',
              existingProfile: null,
              pendingReferralCode,
            });

            profile = {
              uid: user.uid,
              fullName: resolvedName,
              email: user.email || '',
              role: 'investor',
              isAdmin: false,
              accountStatus: 'active',
              kycStatus: 'verified',
              createdAt: new Date().toISOString(),
              investorTier: 'standard',
              referralCode: attribution.myCode,
              ...(attribution.referredByCode ? { referredByCode: attribution.referredByCode } : {}),
              ...(attribution.referredByUid ? { referredByUid: attribution.referredByUid } : {}),
              ...(attribution.referredTier2Uid ? { referredTier2Uid: attribution.referredTier2Uid } : {}),
              ...(attribution.referredTier3Uid ? { referredTier3Uid: attribution.referredTier3Uid } : {}),
            };

            try {
              await setDoc(userDocRef, profile);
            } catch (writeErr) {
              handleFirestoreError(writeErr, OperationType.CREATE, `users/${user.uid}`);
            }

            clearPendingReferralCode();
          } else {
            profile = userSnap.data() as UserProfile;
            const attribution = await syncUserReferralAttribution({
              userId: user.uid,
              fullName: profile.fullName,
              email: profile.email || user.email || '',
              existingProfile: profile,
              pendingReferralCode: !profile.referredByUid ? pendingReferralCode : null,
            });

            if (!profile.referralCode) {
              profile = { ...profile, referralCode: attribution.myCode };
            }
            if (attribution.referredByUid && !profile.referredByUid) {
              profile = {
                ...profile,
                referredByCode: attribution.referredByCode,
                referredByUid: attribution.referredByUid,
                referredTier2Uid: attribution.referredTier2Uid,
                referredTier3Uid: attribution.referredTier3Uid,
              };
            }
            clearPendingReferralCode();
          }

          if (pendingName) {
            localStorage.removeItem(PENDING_SIGNUP_NAME_KEY);
          }

          const cachedAvatar = localStorage.getItem('user_avatar') || 'avatar_1';
          if (!profile.avatar) {
            profile.avatar = cachedAvatar;
          }

          setUserProfile(profile);

          const userWallet = await getOrCreateWallet(user.uid);
          setWallet(userWallet);
        } catch (error) {
          console.error('Error initializing authenticated user profile:', error);
        }
      } else {
        setUserProfile(null);
        setHasAdminDoc(false);
        setWallet(null);
        setNotifications([]);
      }

      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Listen to User Profile & Admin record in real-time so Firestore `isAdmin` toggles apply immediately
  useEffect(() => {
    const currentUid = firebaseUser?.uid;
    if (!currentUid) return;

    const unsubUser = onSnapshot(
      doc(db, 'users', currentUid),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as UserProfile;
          const cachedAvatar = localStorage.getItem('user_avatar') || 'avatar_1';
          if (!data.avatar) {
            data.avatar = cachedAvatar;
          }
          setUserProfile(data);
        }
      },
      (error) => {
        console.warn('User profile snapshot notice:', error.message);
      }
    );

    const unsubAdmin = onSnapshot(
      doc(db, 'admins', currentUid),
      (docSnap) => {
        setHasAdminDoc(docSnap.exists());
      },
      () => {
        setHasAdminDoc(false);
      }
    );

    return () => {
      unsubUser();
      unsubAdmin();
    };
  }, [firebaseUser?.uid]);

  // Listen to Wallet live updates for authenticated user
  useEffect(() => {
    const currentUid = firebaseUser?.uid;
    if (!currentUid) return;

    const walletRef = doc(db, 'wallets', currentUid);
    const unsub = onSnapshot(
      walletRef,
      (docSnap) => {
        if (docSnap.exists()) {
          setWallet(docSnap.data() as Wallet);
        }
      },
      (error) => {
        console.warn('Wallet snapshot notice:', error.message);
      }
    );

    return () => unsub();
  }, [firebaseUser?.uid]);

  // Listen to User Notifications for authenticated user
  useEffect(() => {
    const currentUid = firebaseUser?.uid;
    if (!currentUid) return;

    const notifsRef = collection(db, 'notifications');
    const q = query(notifsRef, where('userId', '==', currentUid), orderBy('createdAt', 'desc'));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: NotificationItem[] = [];
        snap.forEach((d) => items.push(d.data() as NotificationItem));
        setNotifications(items);
      },
      (error) => {
        console.warn('Notifications snapshot notice:', error.message);
      }
    );

    return () => unsub();
  }, [firebaseUser?.uid]);

  const isAdmin = Boolean(
    userProfile?.isAdmin === true ||
      userProfile?.isadmin === true ||
      userProfile?.role === 'admin' ||
      hasAdminDoc
  );

  // Sync official plans automatically when an admin signs in
  useEffect(() => {
    if (firebaseUser && isAdmin) {
      initializeDefaultPlans().catch(() => {});
    }
  }, [firebaseUser, isAdmin]);

  const signInWithGoogle = async () => {
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(auth, googleProvider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const signUpWithEmail = async (params: {
    fullName: string;
    email: string;
    password: string;
    referralCode?: string;
  }) => {
    const trimmedName = params.fullName.trim();
    if (trimmedName) {
      localStorage.setItem(PENDING_SIGNUP_NAME_KEY, trimmedName);
    }
    if (params.referralCode?.trim()) {
      savePendingReferralCode(params.referralCode);
    }

    const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
    if (trimmedName) {
      try {
        await updateProfile(cred.user, { displayName: trimmedName });
      } catch (profileErr) {
        console.warn('Display name update notice:', profileErr);
      }
    }
  };

  const sendPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const logout = async () => {
    await signOut(auth);
    setFirebaseUser(null);
    setUserProfile(null);
    setHasAdminDoc(false);
    setWallet(null);
    setNotifications([]);
  };

  const submitKYC = async (details: {
    fullName: string;
    investorTier: 'standard' | 'qualified' | 'institutional';
    companyName?: string;
  }) => {
    const currentUid = firebaseUser?.uid;
    if (!currentUid) return;

    const userDocRef = doc(db, 'users', currentUid);
    const updatedData = {
      fullName: details.fullName,
      investorTier: details.investorTier,
      companyName: details.companyName || '',
      kycStatus: 'pending' as KYCStatus,
      kycSubmittedAt: new Date().toISOString(),
    };

    try {
      await updateDoc(userDocRef, updatedData);
      setUserProfile((prev) => (prev ? { ...prev, ...updatedData } : null));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${currentUid}`);
    }
  };

  const markNotificationAsRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (e) {
      console.warn('Mark notification read:', e);
    }
  };

  const refreshWallet = async () => {
    const currentUid = firebaseUser?.uid;
    if (currentUid) {
      const w = await getOrCreateWallet(currentUid);
      setWallet(w);
    }
  };

  const updateAvatar = async (avatarId: string) => {
    try {
      localStorage.setItem('user_avatar', avatarId);
      setUserProfile((prev) => (prev ? { ...prev, avatar: avatarId } : null));

      const currentUid = firebaseUser?.uid;
      if (currentUid && auth.currentUser) {
        const userDocRef = doc(db, 'users', currentUid);
        await updateDoc(userDocRef, {
          avatar: avatarId,
          updatedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      console.warn('Failed to persist avatar to firestore:', err);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userProfile,
        wallet,
        notifications,
        unreadCount,
        loading,
        isAdmin,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        logout,
        submitKYC,
        markNotificationAsRead,
        refreshWallet,
        updateAvatar,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
