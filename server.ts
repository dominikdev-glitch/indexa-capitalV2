import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import type { ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

dotenv.config();
if (fs.existsSync('/etc/secrets/.env')) {
  dotenv.config({ path: '/etc/secrets/.env' });
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_OWNER_EMAIL = 'ogchisom1@gmail.com';
const ROOT_OWNER_UID = 'rfpW6QvdyKZwmafkkD0LpOTAKQs1';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const configPath = path.join(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as FirebaseAppletConfig;
  if (!parsed?.projectId || parsed.projectId === 'remixed-project-id') {
    throw new Error('Firebase project is not provisioned yet.');
  }
  return parsed;
}

function resolveEnvServiceAccount(): ServiceAccount | null {
  const candidates = [
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
    process.env.FIREBASE_SERVICE_ACCOUNT,
    process.env.FIREBASE_ADMIN_JSON,
  ];
  let jsonText = candidates.find((v) => v && v.trim().startsWith('{'))?.trim() || '';

  if (!jsonText && process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim().startsWith('{')) {
    jsonText = process.env.GOOGLE_APPLICATION_CREDENTIALS.trim();
  }

  if (!jsonText && process.env.FIREBASE_SERVICE_ACCOUNT_BASE64?.trim()) {
    jsonText = Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64.trim(), 'base64').toString('utf8');
  }

  if (!jsonText) return null;

  const parsed = JSON.parse(jsonText) as ServiceAccount & { private_key?: string };
  if (typeof parsed.private_key === 'string') {
    parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  }
  return parsed;
}

const firebaseConfig = loadFirebaseConfig();
const envServiceAccount = resolveEnvServiceAccount();
const adminApp = getApps().length
  ? getApp()
  : initializeApp(
      envServiceAccount
        ? {
            credential: cert(envServiceAccount),
            projectId: firebaseConfig.projectId,
          }
        : {
            projectId: firebaseConfig.projectId,
          }
    );

const adminAuth = getAuth(adminApp);
const adminDb =
  firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
    ? getFirestore(adminApp, firebaseConfig.firestoreDatabaseId)
    : getFirestore(adminApp);

function isProtectedRoot(uid?: string, email?: string | null): boolean {
  if (uid && uid === ROOT_OWNER_UID) return true;
  if (email && email.trim().toLowerCase() === ROOT_OWNER_EMAIL) return true;
  return false;
}

function isIamPermissionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  return (
    code === '7' ||
    code.includes('PERMISSION_DENIED') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('insufficient permission') ||
    msg.includes('Caller does not have required permission')
  );
}

async function deleteFirestoreRecordsForUid(params: {
  targetUserId: string;
  targetEmail: string;
  actorId: string;
  silent: boolean;
  includeDepositTickets: boolean;
  removeTombstone: boolean;
}): Promise<number> {
  const {
    targetUserId,
    targetEmail,
    actorId,
    silent,
    includeDepositTickets,
    removeTombstone,
  } = params;

  const docRefs: FirebaseFirestore.DocumentReference[] = [
    adminDb.collection('users').doc(targetUserId),
    adminDb.collection('wallets').doc(targetUserId),
    adminDb.collection('admins').doc(targetUserId),
  ];

  const snapshots = await Promise.all([
    adminDb.collection('investments').where('userId', '==', targetUserId).get(),
    adminDb.collection('withdrawalRequests').where('userId', '==', targetUserId).get(),
    adminDb.collection('transactions').where('userId', '==', targetUserId).get(),
    adminDb.collection('notifications').where('userId', '==', targetUserId).get(),
    adminDb.collection('referrals').where('referrerUid', '==', targetUserId).get(),
    adminDb.collection('referrals').where('referredUserId', '==', targetUserId).get(),
    adminDb.collection('referralCommissions').where('referrerUid', '==', targetUserId).get(),
    adminDb.collection('referralCommissions').where('referredUserId', '==', targetUserId).get(),
    adminDb.collection('referralCodes').where('ownerUid', '==', targetUserId).get(),
    includeDepositTickets
      ? adminDb.collection('depositTickets').where('userId', '==', targetUserId).get()
      : Promise.resolve(null),
  ]);

  const seenPaths = new Set<string>(docRefs.map((r) => r.path));
  for (const snap of snapshots) {
    if (!snap) continue;
    snap.forEach((docSnap) => {
      if (!seenPaths.has(docSnap.ref.path)) {
        seenPaths.add(docSnap.ref.path);
        docRefs.push(docSnap.ref);
      }
    });
  }

  const nowIso = new Date().toISOString();
  const chunkSize = 400;

  for (let i = 0; i < docRefs.length; i += chunkSize) {
    const batch = adminDb.batch();
    if (i === 0) {
      const tombstoneRef = adminDb.collection('deletedUsers').doc(targetUserId);
      if (removeTombstone) {
        batch.delete(tombstoneRef);
      } else {
        batch.set(tombstoneRef, {
          uid: targetUserId,
          email: targetEmail.slice(0, 150),
          deletedAt: nowIso,
          deletedBy: silent ? 'SYSTEM' : actorId,
        });
      }

      if (!silent) {
        const suffix = `${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
        const logId = `LOG-DEL-USR-${suffix}`;
        batch.set(adminDb.collection('auditLogs').doc(logId), {
          logId,
          actorId,
          action: 'ADMIN_DELETE_USER',
          targetId: targetUserId,
          timestamp: nowIso,
          metadata: JSON.stringify({
            targetEmail,
            authDeleted: true,
            recordsRemoved: docRefs.length,
          }),
        });
      }
    }

    const chunk = docRefs.slice(i, i + chunkSize);
    for (const ref of chunk) {
      batch.delete(ref);
    }
    await batch.commit();
  }

  return docRefs.length;
}

const CHALLENGE_SECRET = crypto
  .createHash('sha256')
  .update(
    process.env.AUTH_CHALLENGE_SECRET ||
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
      process.env.FIREBASE_ADMIN_JSON ||
      crypto.randomBytes(32).toString('hex')
  )
  .digest();

const usedChallengeNonces = new Map<string, number>();
const signupAttemptsByIp = new Map<string, number[]>();
const signupCreationsByIp = new Map<string, number[]>();

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  '10minutemail.com',
  '10minutemail.net',
  '20minutemail.com',
  'burnermail.io',
  'dispostable.com',
  'dropmail.me',
  'emailondeck.com',
  'fakeinbox.com',
  'getairmail.com',
  'getnada.com',
  'guerrillamail.biz',
  'guerrillamail.com',
  'guerrillamail.de',
  'guerrillamail.info',
  'guerrillamail.net',
  'guerrillamail.org',
  'harakirimail.com',
  'inboxbear.com',
  'incognitomail.org',
  'jetable.org',
  'mailcatch.com',
  'maildrop.cc',
  'mailinator.com',
  'mailinator.net',
  'mailnesia.com',
  'mintemail.com',
  'mohmal.com',
  'mytemp.email',
  'sharklasers.com',
  'spam4.me',
  'spambox.us',
  'spamgourmet.com',
  'temp-mail.io',
  'temp-mail.org',
  'tempail.com',
  'tempemail.co',
  'tempmail.com',
  'tempmail.dev',
  'tempmail.net',
  'tempmailo.com',
  'tempr.email',
  'throwawaymail.com',
  'trashmail.com',
  'trashmail.me',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
]);

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function pruneTimestamps(map: Map<string, number[]>, key: string, windowMs: number, now: number): number[] {
  const existing = map.get(key) || [];
  const valid = existing.filter((ts) => now - ts < windowMs);
  if (valid.length > 0) {
    map.set(key, valid);
  } else {
    map.delete(key);
  }
  return valid;
}

function signChallengePayload(payload: {
  nonce: string;
  answer: number;
  issuedAt: number;
  expiresAt: number;
}): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', CHALLENGE_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyChallengeToken(token: string): {
  nonce: string;
  answer: number;
  issuedAt: number;
  expiresAt: number;
} | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', CHALLENGE_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      nonce?: unknown;
      answer?: unknown;
      issuedAt?: unknown;
      expiresAt?: unknown;
    };
    if (
      typeof parsed.nonce !== 'string' ||
      typeof parsed.answer !== 'number' ||
      typeof parsed.issuedAt !== 'number' ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null;
    }
    return {
      nonce: parsed.nonce,
      answer: parsed.answer,
      issuedAt: parsed.issuedAt,
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

async function createServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const port = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/auth/challenge', (_req: Request, res: Response) => {
    const a = crypto.randomInt(3, 14);
    const b = crypto.randomInt(2, 10);
    const useSub = a > b && crypto.randomInt(0, 2) === 1;
    const answer = useSub ? a - b : a + b;
    const prompt = useSub ? `${a} - ${b}` : `${a} + ${b}`;
    const issuedAt = Date.now();
    const expiresAt = issuedAt + 15 * 60 * 1000;
    const nonce = crypto.randomBytes(12).toString('hex');

    // Clean expired nonces opportunistically
    for (const [key, exp] of usedChallengeNonces.entries()) {
      if (exp < issuedAt) usedChallengeNonces.delete(key);
    }

    const token = signChallengePayload({ nonce, answer, issuedAt, expiresAt });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ prompt, token });
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const now = Date.now();
      const ip = getClientIp(req);

      const recentAttempts = pruneTimestamps(signupAttemptsByIp, ip, 15 * 60 * 1000, now);
      if (recentAttempts.length >= 8) {
        res.status(429).json({
          error: 'Too many signup attempts from this network. Please wait 15 minutes and try again.',
        });
        return;
      }
      recentAttempts.push(now);
      signupAttemptsByIp.set(ip, recentAttempts);

      const dailyCreations = pruneTimestamps(signupCreationsByIp, ip, 24 * 60 * 60 * 1000, now);
      if (dailyCreations.length >= 6) {
        res.status(429).json({
          error: 'Daily account creation limit reached from this network. Please contact support if needed.',
        });
        return;
      }

      const body = (req.body || {}) as {
        fullName?: unknown;
        email?: unknown;
        password?: unknown;
        challengeToken?: unknown;
        challengeAnswer?: unknown;
        honeypot?: unknown;
      };

      const honeypot = typeof body.honeypot === 'string' ? body.honeypot.trim() : '';
      if (honeypot.length > 0) {
        res.status(400).json({ error: 'Verification failed. Please refresh the page and try again.' });
        return;
      }

      const challengeToken = typeof body.challengeToken === 'string' ? body.challengeToken.trim() : '';
      const challengeAnswerRaw =
        typeof body.challengeAnswer === 'string' || typeof body.challengeAnswer === 'number'
          ? String(body.challengeAnswer).trim()
          : '';
      const parsedAnswer = Number(challengeAnswerRaw);
      const challenge = verifyChallengeToken(challengeToken);

      if (!challenge || !challengeAnswerRaw || !Number.isFinite(parsedAnswer)) {
        res.status(400).json({ error: 'Please complete the security check before creating your account.' });
        return;
      }
      if (now > challenge.expiresAt) {
        res.status(400).json({ error: 'Security check expired. Please try again with the new check.' });
        return;
      }
      if (usedChallengeNonces.has(challenge.nonce)) {
        res.status(400).json({ error: 'Security check already used. Please solve the new check.' });
        return;
      }
      if (now - challenge.issuedAt < 1800) {
        res.status(400).json({ error: 'Submitted too quickly. Please take a moment and try again.' });
        return;
      }
      if (parsedAnswer !== challenge.answer) {
        res.status(400).json({ error: 'Security check answer was incorrect. Please try again.' });
        return;
      }

      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (fullName.length < 2 || fullName.length > 100 || !/[a-zA-Z\u00C0-\u024F]{2,}/.test(fullName)) {
        res.status(400).json({ error: 'Please enter your valid full name.' });
        return;
      }
      if (/https?:\/\/|www\./i.test(fullName)) {
        res.status(400).json({ error: 'Full name cannot contain links or URLs.' });
        return;
      }

      const emailMatch = email.match(/^[^\s@]+@([^\s@]+\.[^\s@]{2,})$/);
      if (!emailMatch || email.length > 150) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      const domain = emailMatch[1].toLowerCase();
      if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
        res.status(400).json({
          error: 'Temporary or disposable email addresses are not permitted. Please use your permanent email.',
        });
        return;
      }
      if (isProtectedRoot(undefined, email)) {
        res.status(403).json({ error: 'This email address is reserved.' });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Password must be at least 6 characters long.' });
        return;
      }

      // Consume nonce immediately before account creation
      usedChallengeNonces.set(challenge.nonce, challenge.expiresAt);

      if (!envServiceAccount) {
        dailyCreations.push(now);
        signupCreationsByIp.set(ip, dailyCreations);
        res.json({ ok: true, mode: 'verified_client' });
        return;
      }

      const userRecord = await adminAuth.createUser({
        email,
        password,
        displayName: fullName,
      });

      const customToken = await adminAuth.createCustomToken(userRecord.uid);
      dailyCreations.push(now);
      signupCreationsByIp.set(ip, dailyCreations);

      res.json({
        ok: true,
        mode: 'custom_token',
        customToken,
        uid: userRecord.uid,
      });
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/email-already-exists') {
        res.status(409).json({ error: 'An account with this email already exists. Try signing in instead.' });
        return;
      }
      if (code === 'auth/invalid-password' || code === 'auth/weak-password') {
        res.status(400).json({ error: 'Password must be at least 6 characters long.' });
        return;
      }
      if (code === 'auth/invalid-email') {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      console.error('Register route error:', err);
      res.status(500).json({ error: 'Could not create account right now. Please try again.' });
    }
  });

  app.post('/api/admin/delete-user', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Authentication token required.' });
        return;
      }

      const decoded = await adminAuth.verifyIdToken(token);
      const callerUid = decoded.uid;
      const callerEmail = (decoded.email || '').trim().toLowerCase();
      const callerIsRootOwner = callerEmail === ROOT_OWNER_EMAIL;

      if (!callerIsRootOwner) {
        const [adminSnap, userSnap] = await Promise.all([
          adminDb.collection('admins').doc(callerUid).get(),
          adminDb.collection('users').doc(callerUid).get(),
        ]);
        const userData = userSnap.data() as
          | { isAdmin?: boolean; isadmin?: boolean; role?: string; accountStatus?: string }
          | undefined;
        const hasAdminRole = Boolean(
          adminSnap.exists ||
            userData?.isAdmin === true ||
            userData?.isadmin === true ||
            userData?.role === 'admin'
        );
        if (!hasAdminRole || userData?.accountStatus === 'suspended') {
          res.status(403).json({ error: 'Administrator privileges required.' });
          return;
        }
      }

      const body = (req.body || {}) as {
        targetUserId?: string;
        targetEmail?: string;
        actorId?: string;
        silent?: boolean;
        includeDepositTickets?: boolean;
        removeTombstone?: boolean;
      };

      const rawTargetUid = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
      const rawTargetEmail = typeof body.targetEmail === 'string' ? body.targetEmail.trim() : '';

      if (!rawTargetUid && !rawTargetEmail) {
        res.status(400).json({ error: 'targetUserId or targetEmail is required.' });
        return;
      }

      if (isProtectedRoot(rawTargetUid, rawTargetEmail)) {
        res.status(403).json({ error: 'Protected system account cannot be deleted.' });
        return;
      }
      if (rawTargetUid && rawTargetUid === callerUid) {
        res.status(400).json({ error: 'You cannot delete the currently signed-in account.' });
        return;
      }

      const resolvedUids = new Set<string>();
      let resolvedEmail = rawTargetEmail;

      if (rawTargetUid) {
        resolvedUids.add(rawTargetUid);
        try {
          const rec = await adminAuth.getUser(rawTargetUid);
          if (isProtectedRoot(rec.uid, rec.email)) {
            res.status(403).json({ error: 'Protected system account cannot be deleted.' });
            return;
          }
          if (!resolvedEmail && rec.email) {
            resolvedEmail = rec.email;
          }
        } catch (err: unknown) {
          const code =
            typeof err === 'object' && err !== null && 'code' in err
              ? String((err as { code?: unknown }).code)
              : '';
          if (code !== 'auth/user-not-found') {
            throw err;
          }
        }
      }

      if (rawTargetEmail) {
        try {
          const recByEmail = await adminAuth.getUserByEmail(rawTargetEmail);
          if (isProtectedRoot(recByEmail.uid, recByEmail.email)) {
            res.status(403).json({ error: 'Protected system account cannot be deleted.' });
            return;
          }
          if (recByEmail.uid === callerUid) {
            res.status(400).json({ error: 'You cannot delete the currently signed-in account.' });
            return;
          }
          resolvedUids.add(recByEmail.uid);
          if (recByEmail.email) {
            resolvedEmail = recByEmail.email;
          }
        } catch (err: unknown) {
          const code =
            typeof err === 'object' && err !== null && 'code' in err
              ? String((err as { code?: unknown }).code)
              : '';
          if (code !== 'auth/user-not-found') {
            throw err;
          }
        }
      }

      const silent = callerIsRootOwner && Boolean(body.silent);
      const includeDepositTickets = callerIsRootOwner && Boolean(body.includeDepositTickets);
      const actorId = silent ? 'SYSTEM' : callerUid;
      const removeTombstone = Boolean(body.removeTombstone);

      let authDeletedCount = 0;
      let firestoreRecordsRemoved = 0;

      for (const uid of resolvedUids) {
        try {
          await adminAuth.deleteUser(uid);
          authDeletedCount++;
        } catch (err: unknown) {
          const code =
            typeof err === 'object' && err !== null && 'code' in err
              ? String((err as { code?: unknown }).code)
              : '';
          if (code !== 'auth/user-not-found') {
            throw err;
          }
        }

        const count = await deleteFirestoreRecordsForUid({
          targetUserId: uid,
          targetEmail: resolvedEmail,
          actorId,
          silent,
          includeDepositTickets,
          removeTombstone,
        });
        firestoreRecordsRemoved += count;
      }

      // Clean up any matching deletedUsers tombstone docs by email when freeing an email
      if (removeTombstone && rawTargetEmail) {
        const tombSnap = await adminDb
          .collection('deletedUsers')
          .where('email', '==', rawTargetEmail)
          .get();
        if (!tombSnap.empty) {
          const b = adminDb.batch();
          tombSnap.forEach((d) => b.delete(d.ref));
          await b.commit();
        }
      }

      res.json({
        success: true,
        authDeletedCount,
        firestoreRecordsRemoved,
        deletedUids: Array.from(resolvedUids),
      });
    } catch (err: unknown) {
      console.error('Admin delete-user error:', err);
      if (isIamPermissionError(err)) {
        res.status(503).json({
          error:
            'Backend IAM permissions are missing on this Firebase project. Grant Firebase Auth Admin (roles/firebaseauth.admin) and Cloud Datastore User (roles/datastore.user) in Google Cloud IAM, then retry.',
        });
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Failed to completely delete user account.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/admin/bulk-delete-users', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Authentication token required.' });
        return;
      }

      const decoded = await adminAuth.verifyIdToken(token);
      const callerUid = decoded.uid;
      const callerEmail = (decoded.email || '').trim().toLowerCase();
      if (callerEmail !== ROOT_OWNER_EMAIL) {
        res.status(403).json({ error: 'Owner authorization required for bulk deletion.' });
        return;
      }

      const body = (req.body || {}) as { targets?: Array<{ uid?: string; email?: string }> };
      const rawTargets = Array.isArray(body.targets) ? body.targets.slice(0, 50) : [];
      if (rawTargets.length === 0) {
        res.status(400).json({ error: 'At least one account target is required.' });
        return;
      }

      let deletedAccounts = 0;
      let totalRecordsRemoved = 0;

      for (const item of rawTargets) {
        const targetUid = typeof item.uid === 'string' ? item.uid.trim() : '';
        const targetEmail = typeof item.email === 'string' ? item.email.trim() : '';
        if (!targetUid || targetUid === callerUid || isProtectedRoot(targetUid, targetEmail)) {
          continue;
        }
        try {
          await adminAuth.deleteUser(targetUid);
        } catch (err: unknown) {
          const code =
            typeof err === 'object' && err !== null && 'code' in err
              ? String((err as { code?: unknown }).code)
              : '';
          if (code !== 'auth/user-not-found') throw err;
        }
        const removed = await deleteFirestoreRecordsForUid({
          targetUserId: targetUid,
          targetEmail,
          actorId: 'SYSTEM',
          silent: true,
          includeDepositTickets: true,
          removeTombstone: false,
        });
        totalRecordsRemoved += removed;
        deletedAccounts++;
      }

      res.json({
        success: true,
        deletedAccounts,
        totalRecordsRemoved,
      });
    } catch (err: unknown) {
      console.error('Bulk delete-users error:', err);
      if (isIamPermissionError(err)) {
        res.status(503).json({
          error:
            'Backend IAM permissions are missing on this Firebase project. Grant Firebase Auth Admin (roles/firebaseauth.admin) and Cloud Datastore User (roles/datastore.user) in Google Cloud IAM, then retry.',
        });
        return;
      }
      const message = err instanceof Error ? err.message : 'Bulk account deletion failed.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  const isProd = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir, { maxAge: '1h' }));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on 0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
