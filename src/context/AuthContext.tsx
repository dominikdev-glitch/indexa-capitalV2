import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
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
  UserRole,
  KYCStatus,
} from '../types/index.ts';
import {
  initializeDefaultPlans,
  getOrCreateWallet,
} from '../services/financialEngine.ts';

interface AuthContextType {
  firebaseUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  wallet: Wallet | null;
  notifications: NotificationItem[];
  unreadCount: number;
  loading: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithDemoUser: (role: UserRole) => Promise<void>;
  logout: () => Promise<void>;
  submitKYC: (details: { fullName: string; investorTier: 'standard' | 'qualified' | 'institutional'; companyName?: string }) => Promise<void>;
  markNotificationAsRead: (id: string) => Promise<void>;
  refreshWallet: () => Promise<void>;
  updateAvatar: (avatarId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const ADMIN_EMAIL = 'ogchisom1@gmail.com';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Initialize plans and verify connection once on mount
  useEffect(() => {
    testConnection().then((connected) => {
      if (connected && auth.currentUser) {
        initializeDefaultPlans();
      }
    });
  }, []);

  // Sync Firebase Auth
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const userSnap = await getDoc(userDocRef);

          let profile: UserProfile;
          const isUserAdmin = user.email === ADMIN_EMAIL || user.email?.includes('admin');

          if (!userSnap.exists()) {
            profile = {
              uid: user.uid,
              fullName: user.displayName || user.email?.split('@')[0] || 'Institutional Partner',
              email: user.email || 'investor@indexacapital.com',
              role: isUserAdmin ? 'admin' : 'investor',
              accountStatus: 'active',
              kycStatus: isUserAdmin ? 'verified' : 'verified',
              createdAt: new Date().toISOString(),
              investorTier: 'institutional',
            };
            await setDoc(userDocRef, profile);

            // Also register in admins collection if admin
            if (isUserAdmin) {
              await setDoc(doc(db, 'admins', user.uid), {
                uid: user.uid,
                email: user.email,
                assignedAt: new Date().toISOString(),
              });
            }
          } else {
            profile = userSnap.data() as UserProfile;
          }

          const cachedAvatar = localStorage.getItem('user_avatar') || 'avatar_1';
          if (!profile.avatar) {
            profile.avatar = cachedAvatar;
          }

          setUserProfile(profile);

          // Get or create wallet
          const userWallet = await getOrCreateWallet(user.uid);
          setWallet(userWallet);
        } catch (error) {
          console.error('Error initializing user profile:', error);
        }
      } else {
        // Real site fallback for unauthenticated visitor
        const demoUid = 'investor-guest';
        const cachedAvatar = localStorage.getItem('user_avatar') || 'avatar_1';
        const defaultProfile: UserProfile = {
          uid: demoUid,
          fullName: 'Investor',
          email: 'investor@indexacapitaltrades.com',
          role: 'investor',
          accountStatus: 'active',
          kycStatus: 'verified',
          createdAt: new Date().toISOString(),
          investorTier: 'standard',
          avatar: cachedAvatar,
        };
        setUserProfile(defaultProfile);
        setWallet({
          userId: demoUid,
          currency: 'USD',
          availableBalance: 0,
          reservedBalance: 0,
          totalDeposited: 0,
          totalWithdrawn: 0,
          updatedAt: new Date().toISOString(),
        });
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Listen to Wallet live updates (only for signed-in Firebase users)
  useEffect(() => {
    const currentUid = firebaseUser?.uid;
    if (!currentUid || currentUid.startsWith('demo-')) return;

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

  // Listen to User Notifications (only for signed-in Firebase users)
  useEffect(() => {
    const currentUid = firebaseUser?.uid;
    if (!currentUid || currentUid.startsWith('demo-')) return;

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

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error('Google Sign-In failed:', error);
      throw error;
    }
  };

  const signInWithDemoUser = async (role: UserRole) => {
    setLoading(true);
    const demoUid = role === 'admin' ? 'demo-admin-compliance' : 'demo-investor-001';
    const profile: UserProfile =
      role === 'admin'
        ? {
            uid: demoUid,
            fullName: 'Chief Compliance Officer',
            email: ADMIN_EMAIL,
            role: 'admin',
            accountStatus: 'active',
            kycStatus: 'verified',
            createdAt: new Date().toISOString(),
            investorTier: 'institutional',
          }
        : {
            uid: demoUid,
            fullName: 'Alexander Vance',
            email: 'a.vance@vance-holdings.ch',
            role: 'investor',
            accountStatus: 'active',
            kycStatus: 'verified',
            createdAt: new Date('2026-01-15').toISOString(),
            investorTier: 'institutional',
            companyName: 'Vance Capital Holdings S.A.',
          };

    try {
      await setDoc(doc(db, 'users', demoUid), profile, { merge: true });
      if (role === 'admin') {
        await setDoc(doc(db, 'admins', demoUid), {
          uid: demoUid,
          email: ADMIN_EMAIL,
          assignedAt: new Date().toISOString(),
        }, { merge: true });
      }
      setUserProfile(profile);
      const userWallet = await getOrCreateWallet(demoUid);
      setWallet(userWallet);
    } catch (e) {
      console.warn('Demo profile setup note:', e);
      setUserProfile(profile);
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    // Set to demo default
    await signInWithDemoUser('investor');
  };

  const submitKYC = async (details: { fullName: string; investorTier: 'standard' | 'qualified' | 'institutional'; companyName?: string }) => {
    const currentUid = firebaseUser?.uid || userProfile?.uid;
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
    const currentUid = firebaseUser?.uid || userProfile?.uid;
    if (currentUid) {
      const w = await getOrCreateWallet(currentUid);
      setWallet(w);
    }
  };

  const updateAvatar = async (avatarId: string) => {
    try {
      localStorage.setItem('user_avatar', avatarId);
      setUserProfile((prev) => (prev ? { ...prev, avatar: avatarId } : null));

      const currentUid = firebaseUser?.uid || userProfile?.uid;
      if (currentUid && !currentUid.startsWith('demo-') && !currentUid.startsWith('investor-guest') && auth.currentUser) {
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

  const isAdmin = userProfile?.role === 'admin' || userProfile?.email === ADMIN_EMAIL;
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
        signInWithDemoUser,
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
