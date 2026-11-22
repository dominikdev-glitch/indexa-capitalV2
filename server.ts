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
  const secretEnvRaw = fs.readFileSync('/etc/secrets/.env', 'utf8').trim();
  if (!secretEnvRaw.startsWith('{')) {
    dotenv.config({ path: '/etc/secrets/.env' });
  }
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

function tryParseServiceAccountJson(raw?: string | null): (ServiceAccount & { private_key?: string }) | null {
  if (!raw) return null;
  let s = raw.trim();
  if (
    (s.startsWith("'") && s.endsWith("'")) ||
    (s.startsWith('"') && s.endsWith('"'))
  ) {
    s = s.slice(1, -1).trim();
  }
  if (!s.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(s) as ServiceAccount & {
      type?: string;
      private_key?: string;
      client_email?: string;
    };
    if (!parsed || typeof parsed !== 'object' || !parsed.private_key || !parsed.client_email) {
      return null;
    }
    parsed.private_key = String(parsed.private_key).replace(/\\n/g, '\n');
    return parsed;
  } catch {
    return null;
  }
}

function resolveEnvServiceAccount(): (ServiceAccount & { private_key?: string; client_email?: string }) | null {
  const envCandidates = [
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
    process.env.FIREBASE_SERVICE_ACCOUNT,
    process.env.FIREBASE_ADMIN_JSON,
    process.env.FIREBASE_ADMIN_SDK_JSON,
    process.env.FIREBASE_KEY_JSON,
    process.env.SERVICE_ACCOUNT_JSON,
    process.env.GOOGLE_APPLICATION_CREDENTIALS,
  ];

  for (const cand of envCandidates) {
    if (!cand) continue;
    const trimmed = cand.trim();
    const directParsed = tryParseServiceAccountJson(trimmed);
    if (directParsed) return directParsed;

    // Also support GOOGLE_APPLICATION_CREDENTIALS (or similar) pointing to a file path on disk (e.g. /etc/secrets/...)
    if (!trimmed.startsWith('{') && fs.existsSync(trimmed) && fs.statSync(trimmed).isFile()) {
      try {
        const fileParsed = tryParseServiceAccountJson(fs.readFileSync(trimmed, 'utf8'));
        if (fileParsed) return fileParsed;
      } catch {
        // Ignore unreadable file
      }
    }
  }

  if (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64?.trim()) {
    try {
      const decoded = Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64.trim(), 'base64').toString('utf8');
      const b64Parsed = tryParseServiceAccountJson(decoded);
      if (b64Parsed) return b64Parsed;
    } catch {
      // Ignore malformed base64
    }
  }

  // Auto-detect Render Secret Files in /etc/secrets (including raw JSON uploaded as `.env` or `*.json`)
  const secretDirs = ['/etc/secrets', __dirname];
  for (const dir of secretDirs) {
    if (!fs.existsSync(dir)) continue;
    try {
      const entries = fs.readdirSync(dir);
      for (const name of entries) {
        if (
          dir === __dirname &&
          !name.endsWith('.json') &&
          name !== '.env'
        ) {
          continue;
        }
        if (
          name === 'package.json' ||
          name === 'package-lock.json' ||
          name === 'tsconfig.json' ||
          name === 'firebase-applet-config.json' ||
          name === 'firebase-blueprint.json' ||
          name === 'metadata.json'
        ) {
          continue;
        }
        const fullPath = path.join(dir, name);
        if (!fs.statSync(fullPath).isFile()) continue;
        const parsed = tryParseServiceAccountJson(fs.readFileSync(fullPath, 'utf8'));
        if (parsed) return parsed;
      }
    } catch {
      // Ignore unreadable directory
    }
  }

  return null;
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

function isIdentityToolkitDisabledError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const causeMsg =
    typeof err === 'object' && err !== null && 'cause' in err
      ? String((err as { cause?: unknown }).cause)
      : '';
  const combined = `${code} ${msg} ${causeMsg}`;
  return (
    combined.includes('identitytoolkit.googleapis.com') ||
    (code === 'auth/internal-error' && combined.includes('403'))
  );
}

async function deleteFirestoreRecordsForUid(params: {
  targetUserId: string;
  targetDocId?: string;
  targetEmail: string;
  actorId: string;
  silent: boolean;
  includeDepositTickets: boolean;
  removeTombstone: boolean;
}): Promise<number> {
  const {
    targetUserId,
    targetDocId,
    targetEmail,
    actorId,
    silent,
    includeDepositTickets,
    removeTombstone,
  } = params;

  const docRefs: FirebaseFirestore.DocumentReference[] = [];
  if (targetUserId) {
    docRefs.push(
      adminDb.collection('users').doc(targetUserId),
      adminDb.collection('wallets').doc(targetUserId),
      adminDb.collection('admins').doc(targetUserId)
    );
  }
  if (targetDocId && targetDocId !== targetUserId) {
    docRefs.push(
      adminDb.collection('users').doc(targetDocId),
      adminDb.collection('wallets').doc(targetDocId),
      adminDb.collection('admins').doc(targetDocId)
    );
  }

  const emailVariants = Array.from(
    new Set([targetEmail.trim(), targetEmail.trim().toLowerCase()].filter(Boolean))
  );

  const queries: Array<Promise<FirebaseFirestore.QuerySnapshot | null>> = [];
  if (targetUserId) {
    queries.push(
      adminDb.collection('users').where('uid', '==', targetUserId).get(),
      adminDb.collection('wallets').where('userId', '==', targetUserId).get(),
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
        : Promise.resolve(null)
    );
  }
  for (const em of emailVariants) {
    queries.push(
      adminDb.collection('users').where('email', '==', em).get(),
      adminDb.collection('admins').where('email', '==', em).get(),
      adminDb.collection('deletedUsers').where('email', '==', em).get()
    );
  }

  const snapshots = await Promise.all(queries);

  const seenPaths = new Set<string>(docRefs.map((r) => r.path));
  for (const snap of snapshots) {
    if (!snap) continue;
    snap.forEach((docSnap) => {
      const docUid = String(docSnap.get('uid') || docSnap.get('userId') || docSnap.id);
      if (isProtectedRoot(docSnap.id, String(docSnap.get('email') || '')) || isProtectedRoot(docUid, null)) {
        return;
      }
      if (!seenPaths.has(docSnap.ref.path)) {
        seenPaths.add(docSnap.ref.path);
        docRefs.push(docSnap.ref);
      }
    });
  }

  if (docRefs.length === 0 && !targetUserId) {
    return 0;
  }

  const nowIso = new Date().toISOString();
  const chunkSize = 400;
  const totalLoops = Math.max(1, Math.ceil(docRefs.length / chunkSize));

  for (let idx = 0; idx < totalLoops; idx++) {
    const batch = adminDb.batch();
    if (idx === 0 && targetUserId) {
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

    const chunk = docRefs.slice(idx * chunkSize, (idx + 1) * chunkSize);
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
        targetDocId?: string;
        targetEmail?: string;
        actorId?: string;
        silent?: boolean;
        includeDepositTickets?: boolean;
        removeTombstone?: boolean;
      };

      const rawTargetUid = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
      const rawTargetDocId = typeof body.targetDocId === 'string' ? body.targetDocId.trim() : '';
      const rawTargetEmail = typeof body.targetEmail === 'string' ? body.targetEmail.trim() : '';

      if (!rawTargetUid && !rawTargetDocId && !rawTargetEmail) {
        res.status(400).json({ error: 'targetUserId or targetEmail is required.' });
        return;
      }

      if (isProtectedRoot(rawTargetUid || rawTargetDocId, rawTargetEmail)) {
        res.status(403).json({ error: 'Protected system account cannot be deleted.' });
        return;
      }
      if ((rawTargetUid && rawTargetUid === callerUid) || (rawTargetDocId && rawTargetDocId === callerUid)) {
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
          targetDocId: rawTargetDocId || undefined,
          targetEmail: resolvedEmail,
          actorId,
          silent,
          includeDepositTickets,
          removeTombstone,
        });
        firestoreRecordsRemoved += count;
      }

      // If Firebase Auth already had no user for this email, still clean up matching Firestore records
      if (resolvedUids.size === 0) {
        const count = await deleteFirestoreRecordsForUid({
          targetUserId: rawTargetDocId || '',
          targetDocId: rawTargetDocId || undefined,
          targetEmail: resolvedEmail,
          actorId,
          silent,
          includeDepositTickets,
          removeTombstone,
        });
        firestoreRecordsRemoved += count;
      }

      res.json({
        success: true,
        authDeletedCount,
        firestoreRecordsRemoved,
        deletedUids: Array.from(resolvedUids),
      });
    } catch (err: unknown) {
      console.error('Admin delete-user error:', err);
      if (isIamPermissionError(err) || isIdentityToolkitDisabledError(err)) {
        res.status(503).json({
          error:
            'Firebase Admin credentials or Identity Toolkit permissions are not configured for this environment. Verify FIREBASE_SERVICE_ACCOUNT_JSON matches your Firebase project.',
        });
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Failed to completely delete user account.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/admin/toggle-user-disabled', async (req: Request, res: Response) => {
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
        targetDocId?: string;
        targetEmail?: string;
        disabled?: boolean;
      };
      const rawTargetUid = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
      const rawTargetDocId = typeof body.targetDocId === 'string' ? body.targetDocId.trim() : '';
      const rawTargetEmail = typeof body.targetEmail === 'string' ? body.targetEmail.trim() : '';
      const disabled = Boolean(body.disabled);

      if (!rawTargetUid && !rawTargetEmail) {
        res.status(400).json({ error: 'targetUserId or targetEmail is required.' });
        return;
      }
      if (isProtectedRoot(rawTargetUid || rawTargetDocId, rawTargetEmail)) {
        res.status(403).json({ error: 'Protected system account cannot be modified.' });
        return;
      }
      if (rawTargetUid === callerUid || rawTargetDocId === callerUid) {
        res.status(400).json({ error: 'You cannot disable the currently signed-in account.' });
        return;
      }

      let authUid = rawTargetUid;
      if (rawTargetEmail && !authUid) {
        const rec = await adminAuth.getUserByEmail(rawTargetEmail);
        authUid = rec.uid;
      }

      let authUpdated = false;
      try {
        const userRecord = await adminAuth.getUser(authUid);
        if (isProtectedRoot(userRecord.uid, userRecord.email)) {
          res.status(403).json({ error: 'Protected system account cannot be modified.' });
          return;
        }
        await adminAuth.updateUser(userRecord.uid, { disabled });
        if (disabled) {
          await adminAuth.revokeRefreshTokens(userRecord.uid);
        }
        authUid = userRecord.uid;
        authUpdated = true;
      } catch (err: unknown) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        if (code === 'auth/user-not-found' && rawTargetEmail) {
          const recByEmail = await adminAuth.getUserByEmail(rawTargetEmail);
          if (isProtectedRoot(recByEmail.uid, recByEmail.email)) {
            res.status(403).json({ error: 'Protected system account cannot be modified.' });
            return;
          }
          await adminAuth.updateUser(recByEmail.uid, { disabled });
          if (disabled) {
            await adminAuth.revokeRefreshTokens(recByEmail.uid);
          }
          authUid = recByEmail.uid;
          authUpdated = true;
        } else {
          throw err;
        }
      }

      const nowIso = new Date().toISOString();
      const refsToUpdate = new Map<string, FirebaseFirestore.DocumentReference>();
      if (authUid) {
        refsToUpdate.set(`users/${authUid}`, adminDb.collection('users').doc(authUid));
      }
      if (rawTargetDocId) {
        refsToUpdate.set(`users/${rawTargetDocId}`, adminDb.collection('users').doc(rawTargetDocId));
      }
      if (rawTargetUid) {
        const snap = await adminDb.collection('users').where('uid', '==', rawTargetUid).get();
        snap.forEach((d) => refsToUpdate.set(d.ref.path, d.ref));
      }
      if (rawTargetEmail) {
        const snap = await adminDb
          .collection('users')
          .where('email', '==', rawTargetEmail.toLowerCase())
          .get();
        snap.forEach((d) => refsToUpdate.set(d.ref.path, d.ref));
      }

      const batch = adminDb.batch();
      for (const ref of refsToUpdate.values()) {
        const snap = await ref.get();
        if (snap.exists) {
          batch.update(ref, { authDisabled: disabled, updatedAt: nowIso });
        }
      }
      if (!callerIsRootOwner) {
        const suffix = `${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
        const logId = `LOG-AUTH-${suffix}`;
        batch.set(adminDb.collection('auditLogs').doc(logId), {
          logId,
          actorId: callerUid,
          action: disabled ? 'ADMIN_DISABLE_AUTH_USER' : 'ADMIN_ENABLE_AUTH_USER',
          targetId: authUid,
          timestamp: nowIso,
          metadata: JSON.stringify({ email: rawTargetEmail, disabled }),
        });
      }
      await batch.commit();

      res.json({ success: true, uid: authUid, disabled, authUpdated });
    } catch (err: unknown) {
      console.error('Admin toggle-user-disabled error:', err);
      if (isIamPermissionError(err) || isIdentityToolkitDisabledError(err)) {
        res.status(503).json({
          error:
            'Firebase Admin credentials or Identity Toolkit permissions are not configured for this environment. Verify FIREBASE_SERVICE_ACCOUNT_JSON matches your Firebase project.',
        });
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Failed to update account Auth sign-in status.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/admin/auth-directory', async (req: Request, res: Response) => {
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

      // Fetch live Firebase Auth accounts + Firestore users + deletedUsers tombstones
      const authUsers: Array<{
        uid: string;
        email: string;
        disabled: boolean;
        createdAt: string;
      }> = [];
      let nextPageToken: string | undefined = undefined;
      for (let page = 0; page < 5; page++) {
        const result = await adminAuth.listUsers(1000, nextPageToken);
        for (const u of result.users) {
          if (isProtectedRoot(u.uid, u.email)) continue;
          authUsers.push({
            uid: u.uid,
            email: (u.email || '').trim(),
            disabled: Boolean(u.disabled),
            createdAt: u.metadata.creationTime || '',
          });
        }
        if (!result.pageToken) break;
        nextPageToken = result.pageToken;
      }

      const [usersSnap, deletedSnap] = await Promise.all([
        adminDb.collection('users').get(),
        adminDb.collection('deletedUsers').get(),
      ]);

      const activeUserUids = new Set<string>();
      const activeUserEmails = new Set<string>();
      usersSnap.forEach((d) => {
        const data = d.data() as { uid?: string; email?: string };
        activeUserUids.add(d.id);
        if (data.uid) activeUserUids.add(data.uid);
        if (data.email) activeUserEmails.add(data.email.trim().toLowerCase());
      });

      const authByUid = new Map<string, (typeof authUsers)[number]>();
      const authByEmail = new Map<string, (typeof authUsers)[number]>();
      for (const au of authUsers) {
        authByUid.set(au.uid, au);
        if (au.email) authByEmail.set(au.email.toLowerCase(), au);
      }

      const records: Array<{
        uid: string;
        email: string;
        deletedAt: string;
        inAuth: boolean;
        authDisabled: boolean;
        source: 'auth_orphan' | 'deleted_tombstone';
      }> = [];
      const seenUids = new Set<string>();

      // 1) Orphaned Auth accounts (present in Firebase Auth, absent from Firestore `users`)
      for (const au of authUsers) {
        const emailLower = au.email.toLowerCase();
        const inUsers = activeUserUids.has(au.uid) || (emailLower ? activeUserEmails.has(emailLower) : false);
        if (!inUsers) {
          seenUids.add(au.uid);
          records.push({
            uid: au.uid,
            email: au.email,
            deletedAt: au.createdAt,
            inAuth: true,
            authDisabled: au.disabled,
            source: 'auth_orphan',
          });
        }
      }

      // 2) Firestore `deletedUsers` tombstones checked against live Firebase Auth
      deletedSnap.forEach((d) => {
        const val = d.data() as { uid?: string; email?: string; deletedAt?: string };
        const uid = val.uid || d.id;
        const email = (val.email || '').trim();
        if (isProtectedRoot(uid, email)) return;
        const matchedAuth =
          authByUid.get(uid) || (email ? authByEmail.get(email.toLowerCase()) : undefined);
        if (matchedAuth && seenUids.has(matchedAuth.uid)) return;
        if (seenUids.has(uid)) return;
        seenUids.add(uid);
        records.push({
          uid,
          email: email || matchedAuth?.email || '',
          deletedAt: val.deletedAt || '',
          inAuth: Boolean(matchedAuth),
          authDisabled: Boolean(matchedAuth?.disabled),
          source: 'deleted_tombstone',
        });
      });

      records.sort((a, b) => {
        if (a.inAuth !== b.inAuth) return a.inAuth ? -1 : 1;
        return new Date(b.deletedAt || 0).getTime() - new Date(a.deletedAt || 0).getTime();
      });

      res.json({
        records,
        authTotal: authUsers.length,
        inAuthCount: records.filter((r) => r.inAuth).length,
      });
    } catch (err: unknown) {
      console.error('Admin auth-directory error:', err);
      if (isIamPermissionError(err) || isIdentityToolkitDisabledError(err)) {
        res.status(503).json({
          error:
            'Firebase Admin credentials or Identity Toolkit permissions are not configured for this environment.',
        });
        return;
      }
      const message = err instanceof Error ? err.message : 'Failed to load Firebase Auth directory.';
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
      if (isIamPermissionError(err) || isIdentityToolkitDisabledError(err)) {
        res.status(503).json({
          error:
            'Firebase Admin credentials or Identity Toolkit permissions are not configured for this environment. Verify FIREBASE_SERVICE_ACCOUNT_JSON matches your Firebase project.',
        });
        return;
      }
      const message = err instanceof Error ? err.message : 'Bulk account deletion failed.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      adminConfigured: Boolean(envServiceAccount),
      projectId: firebaseConfig.projectId,
    });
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
