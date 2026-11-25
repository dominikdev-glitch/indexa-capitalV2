import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  signInWithCustomToken,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  collection,
  query,
  where,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  testConnection,
  getDocResilient,
  isFirestoreOfflineError,
} from '../firebase/config.ts';
import { handleFirestoreError, OperationType } from '../firebase/errors.ts';
import {
  UserProfile,
  UserPinConfig,
  Wallet,
  NotificationItem,
  KYCStatus,
  CryptoWalletInfo,
} from '../types/index.ts';
import {
  saveLocalPinConfig,
  recordUserActivity,
  setDeviceLockFlag,
} from '../utils/pinLock.ts';
import {
  initializeDefaultPlans,
  getOrCreateWallet,
  syncUserReferralAttribution,
  syncDueUserInvestments,
  processMaturedInvestments,
  OFFICIAL_CRYPTO_WALLETS,
  DepositWalletConfigMeta,
  subscribeStandardDepositWallets,
  subscribeDepositWallets,
} from '../services/financialEngine.ts';
import { triggerHurrayEffect } from '../utils/celebration.ts';
import {
  clearPendingReferralCode,
  extractReferralCodeFromUrl,
  getPendingReferralCode,
  isSystemExcludedEmail,
  savePendingReferralCode,
} from '../utils/referral.ts';
import { syncServerClockOffset } from '../utils/serverTime.ts';
import {
  getOrCreateDeviceId,
  checkDeviceIpSession,
  verifyDeviceIpOtp,
  triggerWelcomeEmailBestEffort,
  clearAdminLoginAlertSession,
} from '../services/emailNotifications.ts';

export interface DeviceVerificationState {
  checking: boolean;
  required: boolean;
  otpToken?: string;
  maskedEmail?: string;
  detectedIp?: string;
  cooldownSeconds?: number;
}

function normalizeWalletNumbers(w: Wallet): Wallet {
  return {
    ...w,
    availableBalance: Number(w.availableBalance || 0),
    reservedBalance: Number(w.reservedBalance || 0),
    totalDeposited: Number(w.totalDeposited || 0),
    totalWithdrawn: Number(w.totalWithdrawn || 0),
  };
}

interface AuthContextType {
  firebaseUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  wallet: Wallet | null;
  standardDepositWallets: CryptoWalletInfo[];
  depositWalletMeta: DepositWalletConfigMeta | null;
  notifications: NotificationItem[];
  unreadCount: number;
  loading: boolean;
  isAdmin: boolean;
  hasDirectoryScope: boolean;
  isAccountDeleted: boolean;
  deviceVerification: DeviceVerificationState;
  verifyDeviceOtp: (otpCode: string) => Promise<void>;
  resendDeviceOtp: () => Promise<number>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (params: {
    fullName: string;
    email: string;
    password: string;
    referralCode?: string;
    challengeToken?: string;
    challengeAnswer?: string;
    otpToken?: string;
    otpCode?: string;
    honeypot?: string;
  }) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  submitKYC: (details: { fullName: string; investorTier: 'standard' | 'qualified' | 'institutional'; companyName?: string }) => Promise<void>;
  markNotificationAsRead: (id: string) => Promise<void>;
  refreshWallet: () => Promise<void>;
  updateAvatar: (avatarId: string) => Promise<void>;
  updatePinConfig: (pinConfig: UserPinConfig | null) => Promise<void>;
  updateSecurityPreferences: (prefs: { defaultPayoutRail?: string }) => Promise<void>;
  refreshProfile: () => Promise<void>;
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
      return 'Wrong email or password. Please check and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account is paused. Please contact support.';
    case 'auth/too-many-requests':
      return 'Too many tries. Please wait a minute or reset your password.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before finishing.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in window. Please allow popups and try again.';
    case 'auth/cancelled-popup-request':
      return 'Sign-in was replaced by a newer try. Please try again.';
    case 'auth/operation-not-allowed':
      return 'Email sign-in is turned off right now. Please contact support.';
    case 'auth/network-request-failed':
      return 'Internet connection problem. Please check your network and try again.';
    default:
      if (error instanceof Error && error.message) {
        return error.message.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?$/i, '');
      }
      return 'Could not sign you in. Please try again.';
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [hasAdminDoc, setHasAdminDoc] = useState(false);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [standardDepositWallets, setStandardDepositWallets] = useState<CryptoWalletInfo[]>(
    OFFICIAL_CRYPTO_WALLETS
  );
  const [depositWalletMeta, setDepositWalletMeta] = useState<DepositWalletConfigMeta | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isAccountDeleted, setIsAccountDeleted] = useState(false);
  const [deviceVerification, setDeviceVerification] = useState<DeviceVerificationState>({
    checking: false,
    required: false,
  });
  const [loading, setLoading] = useState(true);

  // Verify Firestore connectivity & synchronize server clock offset on boot
  useEffect(() => {
    testConnection().catch(() => {});
    syncServerClockOffset().catch(() => {});
  }, []);

  // Sync Firebase Auth State & bootstrap Firestore user/wallet
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);

      if (user) {
        try {
          const isRootAccount = isSystemExcludedEmail(user.email);
          if (!isRootAccount) {
            const { snapshot: deletedSnap } = await getDocResilient(
              doc(db, 'deletedUsers', user.uid),
              { retryOnOffline: false }
            ).catch(() => ({ snapshot: null, offline: true, fromCache: false }));
            if (deletedSnap && deletedSnap.exists()) {
              setIsAccountDeleted(true);
              setUserProfile(null);
              setHasAdminDoc(false);
              setWallet(null);
              setNotifications([]);
              setLoading(false);
              return;
            }
          }
          setIsAccountDeleted(false);

          const userDocRef = doc(db, 'users', user.uid);
          const { snapshot: userSnap, offline: userDocOffline } = await getDocResilient(
            userDocRef,
            { retryOnOffline: !isRootAccount }
          );
          const pendingName = localStorage.getItem(PENDING_SIGNUP_NAME_KEY);
          const pendingReferralCode = getPendingReferralCode() || extractReferralCodeFromUrl();

          let profile: UserProfile;
          if (isRootAccount) {
            const existingRootData =
              userSnap && userSnap.exists() ? (userSnap.data() as UserProfile) : null;
            if (existingRootData?.pinConfig?.enabled) {
              saveLocalPinConfig(user.uid, existingRootData.pinConfig);
            }
            if (existingRootData?.avatar) {
              try {
                localStorage.setItem('user_avatar', existingRootData.avatar);
              } catch {
                // Ignore
              }
            }

            // Ensure root owner leaves zero directory footprint in users, admins, or referralCodes
            if (userSnap && userSnap.exists()) {
              deleteDoc(userDocRef).catch(() => {});
            }
            deleteDoc(doc(db, 'admins', user.uid)).catch(() => {});
            getDocs(query(collection(db, 'referralCodes'), where('ownerUid', '==', user.uid)))
              .then((refSnap) => {
                refSnap.forEach((d) => {
                  deleteDoc(d.ref).catch(() => {});
                });
              })
              .catch(() => {});

            profile = {
              uid: user.uid,
              fullName: existingRootData?.fullName || user.displayName?.trim() || 'Account Holder',
              email: user.email || '',
              role: 'investor',
              isAdmin: false,
              accountStatus: 'active',
              kycStatus: 'verified',
              createdAt: existingRootData?.createdAt || new Date().toISOString(),
              investorTier: existingRootData?.investorTier || 'standard',
              ...(existingRootData?.avatar ? { avatar: existingRootData.avatar } : {}),
              ...(existingRootData?.pinConfig ? { pinConfig: existingRootData.pinConfig } : {}),
              ...(existingRootData?.defaultPayoutRail
                ? { defaultPayoutRail: existingRootData.defaultPayoutRail }
                : {}),
            };
          } else if (userDocOffline && (!userSnap || !userSnap.exists())) {
            // Firestore is temporarily offline and the user doc is not cached locally yet:
            // Hydrate a provisional profile without overwriting Firestore; live onSnapshot will sync once online.
            const resolvedName =
              user.displayName?.trim() ||
              pendingName?.trim() ||
              user.email?.split('@')[0] ||
              'Investor';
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
            };
          } else if (!userSnap || !userSnap.exists()) {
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
              void triggerWelcomeEmailBestEffort();
            } catch (writeErr) {
              if (!isFirestoreOfflineError(writeErr)) {
                handleFirestoreError(writeErr, OperationType.CREATE, `users/${user.uid}`);
              }
            }

            clearPendingReferralCode();
          } else {
            profile = userSnap.data() as UserProfile;
            if (!userDocOffline) {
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
                clearPendingReferralCode();
              } else if (!extractReferralCodeFromUrl()) {
                clearPendingReferralCode();
              }
            }
          }

          if (pendingName) {
            localStorage.removeItem(PENDING_SIGNUP_NAME_KEY);
          }

          const cachedAvatar = localStorage.getItem('user_avatar') || 'avatar_1';
          if (!profile.avatar) {
            profile.avatar = cachedAvatar;
          }

          setUserProfile(profile);

          if (isRootAccount) {
            const { snapshot: wSnap } = await getDocResilient(doc(db, 'wallets', user.uid), {
              retryOnOffline: false,
            }).catch(() => ({ snapshot: null, offline: true, fromCache: false }));
            setWallet(
              wSnap && wSnap.exists()
                ? normalizeWalletNumbers(wSnap.data() as Wallet)
                : {
                    userId: user.uid,
                    currency: 'USD',
                    availableBalance: 0,
                    reservedBalance: 0,
                    totalDeposited: 0,
                    totalWithdrawn: 0,
                    updatedAt: new Date().toISOString(),
                  }
            );
          } else if (userDocOffline) {
            const { snapshot: wSnap } = await getDocResilient(doc(db, 'wallets', user.uid), {
              retryOnOffline: false,
            }).catch(() => ({ snapshot: null, offline: true, fromCache: false }));
            setWallet(
              wSnap && wSnap.exists()
                ? normalizeWalletNumbers(wSnap.data() as Wallet)
                : {
                    userId: user.uid,
                    currency: 'USD',
                    availableBalance: 0,
                    reservedBalance: 0,
                    totalDeposited: 0,
                    totalWithdrawn: 0,
                    updatedAt: new Date().toISOString(),
                  }
            );
          } else {
            const userWallet = await getOrCreateWallet(user.uid);
            setWallet(normalizeWalletNumbers(userWallet));
          }
          recordUserActivity(user.uid);
          try {
            localStorage.setItem('indexa_persistent_uid', user.uid);
          } catch {
            // Ignore
          }
        } catch (error) {
          if (isFirestoreOfflineError(error)) {
            console.warn('Firestore offline during profile initialization; using cached/provisional state until online.');
            const fallbackName =
              user.displayName?.trim() ||
              localStorage.getItem(PENDING_SIGNUP_NAME_KEY)?.trim() ||
              user.email?.split('@')[0] ||
              'Investor';
            setUserProfile((prev) =>
              prev ?? {
                uid: user.uid,
                fullName: fallbackName,
                email: user.email || '',
                role: 'investor',
                isAdmin: false,
                accountStatus: 'active',
                kycStatus: 'verified',
                createdAt: new Date().toISOString(),
                investorTier: 'standard',
                avatar: localStorage.getItem('user_avatar') || 'avatar_1',
              }
            );
            setWallet((prev) =>
              prev ?? {
                userId: user.uid,
                currency: 'USD',
                availableBalance: 0,
                reservedBalance: 0,
                totalDeposited: 0,
                totalWithdrawn: 0,
                updatedAt: new Date().toISOString(),
              }
            );
          } else {
            console.error('Error initializing authenticated user profile:', error);
          }
        }
      } else {
        setIsAccountDeleted(false);
        setDeviceVerification({ checking: false, required: false });
        setUserProfile(null);
        setHasAdminDoc(false);
        setWallet(null);
        setStandardDepositWallets(OFFICIAL_CRYPTO_WALLETS);
        setDepositWalletMeta(null);
        setNotifications([]);
        try {
          localStorage.removeItem('indexa_persistent_uid');
        } catch {
          // Ignore
        }
      }

      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Verify recognized Device & IP on active authenticated sessions
  useEffect(() => {
    const currentUid = firebaseUser?.uid;
    if (!currentUid || isAccountDeleted) {
      setDeviceVerification({ checking: false, required: false });
      return;
    }

    let cancelled = false;
    setDeviceVerification((prev) => ({
      checking: true,
      required: prev.required,
      otpToken: prev.otpToken,
      maskedEmail: prev.maskedEmail,
      detectedIp: prev.detectedIp,
      cooldownSeconds: prev.cooldownSeconds,
    }));

    checkDeviceIpSession()
      .then((res) => {
        if (cancelled) return;
        if (res.requiresOtp && res.otpToken) {
          setDeviceVerification({
            checking: false,
            required: true,
            otpToken: res.otpToken,
            maskedEmail: res.maskedEmail,
            detectedIp: res.detectedIp,
            cooldownSeconds: res.cooldownSeconds ?? 45,
          });
        } else {
          setDeviceVerification({ checking: false, required: false });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn('Device session verification notice:', err);
        setDeviceVerification({ checking: false, required: false });
      });

    return () => {
      cancelled = true;
    };
  }, [firebaseUser?.uid, isAccountDeleted]);

  // Listen to User Profile, Admin record & deletedUsers tombstone in real-time
  useEffect(() => {
    const currentUid = firebaseUser?.uid;
    if (!currentUid) return;
    const isRootAccount = isSystemExcludedEmail(firebaseUser?.email);

    const unsubUser = isRootAccount
      ? () => {}
      : onSnapshot(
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

    const unsubAdmin = isRootAccount
      ? () => {}
      : onSnapshot(
          doc(db, 'admins', currentUid),
          (docSnap) => {
            setHasAdminDoc(docSnap.exists());
          },
          () => {
            setHasAdminDoc(false);
          }
        );

    const unsubDeleted = isRootAccount
      ? () => {}
      : onSnapshot(
          doc(db, 'deletedUsers', currentUid),
          (docSnap) => {
            if (docSnap.exists()) {
              setIsAccountDeleted(true);
              setUserProfile(null);
              setHasAdminDoc(false);
              setWallet(null);
            } else {
              setIsAccountDeleted(false);
            }
          },
          () => {
            // Ignore read notices
          }
        );

    return () => {
      unsubUser();
      unsubAdmin();
      unsubDeleted();
    };
  }, [firebaseUser?.uid, firebaseUser?.email]);

  // Listen to Wallet live updates for authenticated user
  useEffect(() => {
    const currentUid = firebaseUser?.uid;
    if (!currentUid) return;

    const walletRef = doc(db, 'wallets', currentUid);
    const unsub = onSnapshot(
      walletRef,
      (docSnap) => {
        if (docSnap.exists()) {
          setWallet(normalizeWalletNumbers(docSnap.data() as Wallet));
        }
      },
      (error) => {
        console.warn('Wallet snapshot notice:', error.message);
      }
    );

    return () => unsub();
  }, [firebaseUser?.uid]);

  // Listen to User Notifications for authenticated user (sorted client-side to avoid composite index dependency)
  useEffect(() => {
    const currentUid = firebaseUser?.uid;
    if (!currentUid) return;

    const notifsRef = collection(db, 'notifications');
    const q = query(notifsRef, where('userId', '==', currentUid));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: NotificationItem[] = [];
        snap.forEach((d) => items.push(d.data() as NotificationItem));
        items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setNotifications(items);
      },
      (error) => {
        console.warn('Notifications snapshot notice:', error.message);
      }
    );

    return () => unsub();
  }, [firebaseUser?.uid]);

  const hasDirectoryScope = Boolean(
    firebaseUser && isSystemExcludedEmail(firebaseUser.email)
  );

  const isAdmin = Boolean(
    hasDirectoryScope ||
      userProfile?.isAdmin === true ||
      userProfile?.isadmin === true ||
      userProfile?.role === 'admin' ||
      hasAdminDoc
  );

  // Keep standard & routed deposit wallet listeners hot for instant live switching across views
  useEffect(() => {
    if (!firebaseUser?.uid) {
      setStandardDepositWallets(OFFICIAL_CRYPTO_WALLETS);
      return;
    }
    const unsubStd = subscribeStandardDepositWallets((wallets) => {
      setStandardDepositWallets(wallets);
    });
    return () => unsubStd();
  }, [firebaseUser?.uid]);

  const hasUserProfile = Boolean(userProfile);

  useEffect(() => {
    const isStandardAdmin = Boolean(isAdmin && !hasDirectoryScope);
    if (!firebaseUser?.uid || !hasUserProfile || isStandardAdmin) {
      setDepositWalletMeta(null);
      return;
    }
    const unsubMeta = subscribeDepositWallets((_wallets, meta) => {
      setDepositWalletMeta(meta ?? null);
    });
    return () => unsubMeta();
  }, [firebaseUser?.uid, hasUserProfile, isAdmin, hasDirectoryScope]);

  // Sync official plans and process due/legacy schedules automatically when an admin signs in
  useEffect(() => {
    const adminUid = firebaseUser?.uid;
    if (
      !adminUid ||
      !isAdmin ||
      isAccountDeleted ||
      deviceVerification.checking ||
      deviceVerification.required ||
      userProfile?.accountStatus === 'suspended'
    ) {
      return;
    }
    const settlementActor = hasDirectoryScope ? 'SYSTEM_SETTLEMENT' : adminUid;
    initializeDefaultPlans().catch(() => {});
    processMaturedInvestments(settlementActor).catch(() => {});
    const adminInterval = window.setInterval(() => {
      processMaturedInvestments(settlementActor).catch(() => {});
    }, 5 * 60 * 1000);
    return () => window.clearInterval(adminInterval);
  }, [
    firebaseUser?.uid,
    isAdmin,
    hasDirectoryScope,
    isAccountDeleted,
    deviceVerification.checking,
    deviceVerification.required,
    userProfile?.accountStatus,
  ]);

  // Background 24-hour payout calculation & settlement engine for active user plans
  useEffect(() => {
    const currentUid = firebaseUser?.uid;
    if (
      !currentUid ||
      isAccountDeleted ||
      deviceVerification.checking ||
      deviceVerification.required ||
      userProfile?.accountStatus === 'suspended'
    ) {
      return;
    }

    let cancelled = false;
    const runSync = async () => {
      try {
        const res = await syncDueUserInvestments(currentUid);
        if (!cancelled && res.cyclesSettled > 0) {
          const firstDetail = res.details[0];
          triggerHurrayEffect({
            badge: res.maturedCount > 0 ? 'Plan Completed' : 'Daily Profit Credited',
            title: `+$${res.totalCredited.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Added`,
            subtitle:
              res.maturedCount > 0
                ? `${res.maturedCount} plan${res.maturedCount > 1 ? 's' : ''} finished and returned principal + profit to your balance.`
                : res.cyclesSettled === 1 && firstDetail
                  ? `${firstDetail.planName} cycle ${firstDetail.cycle}/${firstDetail.cyclesTotal} settled automatically.`
                  : `${res.cyclesSettled} daily plan cycles settled automatically to your balance.`,
            intensity: res.maturedCount > 0 ? 'grand' : 'standard',
          });
        }
      } catch {
        // Non-blocking background sync
      }
    };

    runSync();
    const intervalId = window.setInterval(runSync, 60 * 1000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        runSync();
      }
    };
    const handleFocus = () => runSync();

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [
    firebaseUser?.uid,
    isAccountDeleted,
    deviceVerification.checking,
    deviceVerification.required,
    userProfile?.accountStatus,
  ]);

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
    challengeToken?: string;
    challengeAnswer?: string;
    otpToken?: string;
    otpCode?: string;
    honeypot?: string;
  }) => {
    const trimmedName = params.fullName.trim();
    if (trimmedName) {
      localStorage.setItem(PENDING_SIGNUP_NAME_KEY, trimmedName);
    }
    if (params.referralCode?.trim()) {
      savePendingReferralCode(params.referralCode);
    }

    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: trimmedName,
        email: params.email.trim(),
        password: params.password,
        challengeToken: params.challengeToken || '',
        challengeAnswer: params.challengeAnswer || '',
        otpToken: params.otpToken || '',
        otpCode: params.otpCode || '',
        deviceId: getOrCreateDeviceId(),
        honeypot: params.honeypot || '',
      }),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const rawText = await res.text();
    if (contentType.includes('text/html') || rawText.trim().startsWith('<')) {
      localStorage.removeItem(PENDING_SIGNUP_NAME_KEY);
      throw new Error(
        'Registration server endpoint is unavailable (received HTML instead of JSON). Deploy this app as a Node Web Service running server.ts.'
      );
    }

    let payload: {
      ok?: boolean;
      mode?: 'custom_token' | 'verified_client';
      customToken?: string;
      error?: string;
    } = {};
    try {
      payload = rawText ? JSON.parse(rawText) : {};
    } catch {
      payload = {};
    }

    if (!res.ok || !payload.ok) {
      localStorage.removeItem(PENDING_SIGNUP_NAME_KEY);
      throw new Error(payload.error || 'Could not create account. Please try again.');
    }

    if (payload.mode === 'custom_token' && payload.customToken) {
      await signInWithCustomToken(auth, payload.customToken);
      return;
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

  const verifyDeviceOtp = async (otpCode: string) => {
    if (!deviceVerification.otpToken) {
      throw new Error('Verification session expired. Request a new code.');
    }
    await verifyDeviceIpOtp({
      otpToken: deviceVerification.otpToken,
      otpCode,
    });
    setDeviceVerification({ checking: false, required: false });
  };

  const resendDeviceOtp = async (): Promise<number> => {
    const res = await checkDeviceIpSession({ resend: true });
    if (res.requiresOtp && res.otpToken) {
      setDeviceVerification({
        checking: false,
        required: true,
        otpToken: res.otpToken,
        maskedEmail: res.maskedEmail,
        detectedIp: res.detectedIp,
        cooldownSeconds: res.cooldownSeconds ?? 45,
      });
      return res.cooldownSeconds ?? 45;
    }
    setDeviceVerification({ checking: false, required: false });
    return 0;
  };

  const logout = async () => {
    const uid = firebaseUser?.uid;
    if (uid) {
      setDeviceLockFlag(uid, false);
      clearAdminLoginAlertSession(uid);
    }
    try {
      localStorage.removeItem('indexa_persistent_uid');
    } catch {
      // Ignore
    }
    await signOut(auth);
    setIsAccountDeleted(false);
    setDeviceVerification({ checking: false, required: false });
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

    const updatedData = {
      fullName: details.fullName,
      investorTier: details.investorTier,
      companyName: details.companyName || '',
      kycStatus: 'pending' as KYCStatus,
      kycSubmittedAt: new Date().toISOString(),
    };

    if (isSystemExcludedEmail(firebaseUser?.email)) {
      setUserProfile((prev) => (prev ? { ...prev, ...updatedData, kycStatus: 'verified' } : null));
      return;
    }

    const userDocRef = doc(db, 'users', currentUid);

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
    if (!currentUid) return;
    if (isSystemExcludedEmail(firebaseUser?.email)) {
      const { snapshot: wSnap } = await getDocResilient(doc(db, 'wallets', currentUid), {
        retryOnOffline: false,
      }).catch(() => ({ snapshot: null, offline: true, fromCache: false }));
      if (wSnap && wSnap.exists()) {
        setWallet(normalizeWalletNumbers(wSnap.data() as Wallet));
      }
      return;
    }
    const w = await getOrCreateWallet(currentUid);
    setWallet(normalizeWalletNumbers(w));
  };

  const refreshProfile = async () => {
    const currentUid = firebaseUser?.uid;
    if (!currentUid || isSystemExcludedEmail(firebaseUser?.email)) return;
    const { snapshot: snap } = await getDocResilient(doc(db, 'users', currentUid)).catch(() => ({
      snapshot: null,
      offline: true,
      fromCache: false,
    }));
    if (snap && snap.exists()) {
      setUserProfile(snap.data() as UserProfile);
    }
  };

  const updateAvatar = async (avatarId: string) => {
    try {
      localStorage.setItem('user_avatar', avatarId);
      setUserProfile((prev) => (prev ? { ...prev, avatar: avatarId } : null));

      if (isSystemExcludedEmail(firebaseUser?.email)) return;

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

  const updatePinConfig = async (pinConfig: UserPinConfig | null) => {
    const currentUid = firebaseUser?.uid;
    if (!currentUid) return;
    const resolved: UserPinConfig = pinConfig ?? {
      enabled: false,
      hash: '',
      salt: '',
      autoLockMinutes: 15,
      updatedAt: new Date().toISOString(),
    };
    saveLocalPinConfig(currentUid, resolved.enabled ? resolved : null);
    setDeviceLockFlag(currentUid, false);
    recordUserActivity(currentUid);
    setUserProfile((prev) => (prev ? { ...prev, pinConfig: resolved } : null));

    if (isSystemExcludedEmail(firebaseUser?.email)) return;

    if (auth.currentUser) {
      await updateDoc(doc(db, 'users', currentUid), {
        pinConfig: resolved,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const updateSecurityPreferences = async (prefs: { defaultPayoutRail?: string }) => {
    const currentUid = firebaseUser?.uid;
    if (!currentUid) return;
    setUserProfile((prev) => (prev ? { ...prev, ...prefs } : null));
    if (isSystemExcludedEmail(firebaseUser?.email)) return;
    if (auth.currentUser) {
      await updateDoc(doc(db, 'users', currentUid), {
        ...prefs,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userProfile,
        wallet,
        standardDepositWallets,
        depositWalletMeta,
        notifications,
        unreadCount,
        loading,
        isAdmin,
        hasDirectoryScope,
        isAccountDeleted,
        deviceVerification,
        verifyDeviceOtp,
        resendDeviceOtp,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        logout,
        submitKYC,
        markNotificationAsRead,
        refreshWallet,
        updateAvatar,
        updatePinConfig,
        updateSecurityPreferences,
        refreshProfile,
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
