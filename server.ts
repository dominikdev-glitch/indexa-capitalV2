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
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import {
  isEmailConfigured,
  getEmailProvider,
  getAdminAlertEmail,
  getOwnerDepositAlertEmail,
  maskEmailAddress,
  sendSignupOtpEmail,
  sendWelcomeEmail,
  sendDeviceIpOtpEmail,
  sendDepositSubmittedEmail,
  sendDepositApprovedEmail,
  sendDepositDeclinedEmail,
  sendWithdrawalRequestedEmail,
  sendWithdrawalApprovedEmail,
  sendWithdrawalRejectedEmail,
  sendAdminNewSignupEmail,
  sendAdminLoginAlertEmail,
  sendAdminDepositAlertEmail,
  sendAdminWithdrawalAlertEmail,
  sendAdminInvestmentAlertEmail,
} from './server/emailService.ts';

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
      envServiceAccount?.private_key ||
      crypto.randomBytes(32).toString('hex')
  )
  .digest();

const usedChallengeNonces = new Map<string, number>();
const signupAttemptsByIp = new Map<string, number[]>();
const signupCreationsByIp = new Map<string, number[]>();
const otpRequestsByEmail = new Map<string, number[]>();
const otpAttemptsByNonce = new Map<string, number>();
const usedOtpNonces = new Map<string, number>();
const sentNotificationKeys = new Map<string, number>();
const sentAdminLoginAlerts = new Map<string, number>();
const sentSignupAdminAlertEmails = new Set<string>();
const recentDeviceOtpBySession = new Map<
  string,
  {
    otpToken: string;
    expiresAt: number;
    lastSentAt: number;
    maskedEmail: string;
    detectedIp: string;
  }
>();

const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 45 * 1000;

interface OtpTokenPayload {
  nonce: string;
  purpose: 'signup' | 'device_ip';
  target: string;
  otpHash: string;
  ipHash: string;
  deviceHash: string;
  issuedAt: number;
  expiresAt: number;
}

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

function hashNetworkIdentifier(value: string): string {
  return crypto
    .createHmac('sha256', CHALLENGE_SECRET)
    .update(value)
    .digest('hex')
    .slice(0, 24);
}

function hashDeviceIdentifier(deviceId: string): string {
  return crypto
    .createHash('sha256')
    .update(`${firebaseConfig.projectId}:device-v2:${deviceId}`)
    .digest('hex')
    .slice(0, 32);
}

function hashOtpCode(nonce: string, code: string): string {
  return crypto
    .createHmac('sha256', CHALLENGE_SECRET)
    .update(`${nonce}:${code}`)
    .digest('hex');
}

function signOtpToken(payload: OtpTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', CHALLENGE_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyOtpTokenSignature(token: string): OtpTokenPayload | null {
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
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<OtpTokenPayload>;
    if (
      typeof parsed.nonce !== 'string' ||
      (parsed.purpose !== 'signup' && parsed.purpose !== 'device_ip') ||
      typeof parsed.target !== 'string' ||
      typeof parsed.otpHash !== 'string' ||
      typeof parsed.ipHash !== 'string' ||
      typeof parsed.deviceHash !== 'string' ||
      typeof parsed.issuedAt !== 'number' ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null;
    }
    return {
      nonce: parsed.nonce,
      purpose: parsed.purpose,
      target: parsed.target,
      otpHash: parsed.otpHash,
      ipHash: parsed.ipHash,
      deviceHash: parsed.deviceHash,
      issuedAt: parsed.issuedAt,
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

function verifyOtpCodeConstantTime(expectedHash: string, nonce: string, userCode: string): boolean {
  const cleanCode = userCode.trim();
  if (!/^\d{6}$/.test(cleanCode)) return false;
  const actualHash = hashOtpCode(nonce, cleanCode);
  const aBuf = Buffer.from(actualHash, 'hex');
  const eBuf = Buffer.from(expectedHash, 'hex');
  if (aBuf.length === 0 || aBuf.length !== eBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, eBuf);
}

function summarizeUserAgent(uaRaw?: string): string {
  const ua = (uaRaw || '').trim();
  if (!ua) return 'Web Browser';
  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  let os = 'Desktop';
  if (/iPhone|iPad|iOS/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} on ${os}`;
}

async function isCallerAdminOrRoot(uid: string, email: string): Promise<{ isAdmin: boolean; isRoot: boolean }> {
  const cleanEmail = email.trim().toLowerCase();
  if (uid === ROOT_OWNER_UID || cleanEmail === ROOT_OWNER_EMAIL) {
    return { isAdmin: true, isRoot: true };
  }
  const [adminSnap, userSnap] = await Promise.all([
    adminDb.collection('admins').doc(uid).get(),
    adminDb.collection('users').doc(uid).get(),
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
  return {
    isAdmin: hasAdminRole && userData?.accountStatus !== 'suspended',
    isRoot: false,
  };
}

const STANDARD_OFFICIAL_WALLET_ADDRESSES = new Set([
  'bc1q9tk8k08ygxjhqmpyuc907ua9wtuy65e2asqpy8',
  'ttbyxkyrpqanu3tdxeswyghif7bytxdzmm',
  '0xb65ff29fd378e9151fc6cfe85c34aec0ca06df02',
  'czrehitpyapmfwrobwnxf7ua4ruxg5v37apzdsnwhndz',
  'drucxh6nmjm8jgghg1t9zw5k8bjz3r7ayz',
]);

async function isOwnerWalletDepositRecord(params: {
  tx: {
    customRoute?: unknown;
    cryptoAddress?: unknown;
  };
  resolvedCollection: 'transactions' | 'depositTickets';
  requestedSourceCollection: unknown;
}): Promise<boolean> {
  if (params.resolvedCollection === 'depositTickets') return true;
  if (params.requestedSourceCollection === 'depositTickets') return true;
  if (params.tx.customRoute === true) return true;

  const addr =
    typeof params.tx.cryptoAddress === 'string' ? params.tx.cryptoAddress.trim().toLowerCase() : '';
  if (!addr || STANDARD_OFFICIAL_WALLET_ADDRESSES.has(addr)) {
    return false;
  }

  try {
    const cfgSnap = await adminDb.collection('platformSettings').doc('depositWallets').get();
    if (!cfgSnap.exists) return false;
    const data = cfgSnap.data() as {
      addresses?: Record<string, unknown>;
      backupAddresses?: Record<string, unknown>;
    };
    const ownerAddresses = new Set<string>();
    if (data.addresses && typeof data.addresses === 'object') {
      for (const val of Object.values(data.addresses)) {
        if (typeof val === 'string' && val.trim()) {
          const clean = val.trim().toLowerCase();
          if (!STANDARD_OFFICIAL_WALLET_ADDRESSES.has(clean)) {
            ownerAddresses.add(clean);
          }
        }
      }
    }
    if (data.backupAddresses && typeof data.backupAddresses === 'object') {
      for (const list of Object.values(data.backupAddresses)) {
        if (Array.isArray(list)) {
          for (const item of list) {
            if (typeof item === 'string' && item.trim()) {
              const clean = item.trim().toLowerCase();
              if (!STANDARD_OFFICIAL_WALLET_ADDRESSES.has(clean)) {
                ownerAddresses.add(clean);
              }
            }
          }
        }
      }
    }
    return ownerAddresses.has(addr);
  } catch {
    return false;
  }
}

async function recordTrustedDeviceAndIp(params: {
  uid: string;
  email: string;
  ipHash: string;
  deviceHash: string;
  welcomeSent?: boolean;
  adminSignupAlertSent?: boolean;
}): Promise<void> {
  if (!envServiceAccount || !params.uid) return;
  try {
    const ref = adminDb.collection('userSecurityState').doc(params.uid);
    const snap = await ref.get();
    const existing = snap.exists
      ? (snap.data() as {
          trustedIps?: string[];
          trustedDeviceIds?: string[];
          welcomeEmailSent?: boolean;
          adminSignupAlertSent?: boolean;
        })
      : {};
    const nextIps = Array.from(
      new Set([...(Array.isArray(existing.trustedIps) ? existing.trustedIps : []), params.ipHash].filter(Boolean))
    ).slice(-15);
    const nextDevices = Array.from(
      new Set(
        [...(Array.isArray(existing.trustedDeviceIds) ? existing.trustedDeviceIds : []), params.deviceHash].filter(
          Boolean
        )
      )
    ).slice(-15);

    await ref.set(
      {
        uid: params.uid,
        email: params.email,
        trustedIps: nextIps,
        trustedDeviceIds: nextDevices,
        lastKnownIpHash: params.ipHash,
        lastKnownDeviceHash: params.deviceHash,
        welcomeEmailSent: Boolean(existing.welcomeEmailSent || params.welcomeSent),
        adminSignupAlertSent: Boolean(existing.adminSignupAlertSent || params.adminSignupAlertSent),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Security state record notice:', err instanceof Error ? err.message : err);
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

  app.post('/api/auth/send-signup-otp', async (req: Request, res: Response) => {
    try {
      const now = Date.now();
      const ip = getClientIp(req);

      const recentAttempts = pruneTimestamps(signupAttemptsByIp, ip, 15 * 60 * 1000, now);
      if (recentAttempts.length >= 12) {
        res.status(429).json({
          error: 'Too many verification requests from this network. Please wait 15 minutes and try again.',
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
        previousOtpToken?: unknown;
        deviceId?: unknown;
      };

      const honeypot = typeof body.honeypot === 'string' ? body.honeypot.trim() : '';
      if (honeypot.length > 0) {
        res.status(400).json({ error: 'Verification failed. Please refresh the page and try again.' });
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

      const previousOtpToken =
        typeof body.previousOtpToken === 'string' ? body.previousOtpToken.trim() : '';
      let isValidResend = false;
      let challengeNonceToBurn: { nonce: string; expiresAt: number } | null = null;

      if (previousOtpToken) {
        const prevParsed = verifyOtpTokenSignature(previousOtpToken);
        if (
          prevParsed &&
          prevParsed.purpose === 'signup' &&
          prevParsed.target === email &&
          !usedOtpNonces.has(prevParsed.nonce) &&
          now <= prevParsed.expiresAt
        ) {
          if (now - prevParsed.issuedAt < OTP_RESEND_COOLDOWN_MS) {
            const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - prevParsed.issuedAt)) / 1000);
            res.status(429).json({
              error: `Please wait ${waitSec}s before requesting a new verification code.`,
            });
            return;
          }
          isValidResend = true;
        }
      }

      if (!isValidResend) {
        const challengeToken = typeof body.challengeToken === 'string' ? body.challengeToken.trim() : '';
        const challengeAnswerRaw =
          typeof body.challengeAnswer === 'string' || typeof body.challengeAnswer === 'number'
            ? String(body.challengeAnswer).trim()
            : '';
        const parsedAnswer = Number(challengeAnswerRaw);
        const challenge = verifyChallengeToken(challengeToken);

        if (!challenge || !challengeAnswerRaw || !Number.isFinite(parsedAnswer)) {
          res.status(400).json({ error: 'Please complete the security check before continuing.' });
          return;
        }
        if (now > challenge.expiresAt) {
          res.status(400).json({ error: 'Security check expired. Please solve the new check.' });
          return;
        }
        if (usedChallengeNonces.has(challenge.nonce)) {
          res.status(400).json({ error: 'Security check already used. Please solve the new check.' });
          return;
        }
        if (now - challenge.issuedAt < 1500) {
          res.status(400).json({ error: 'Submitted too quickly. Please take a moment and try again.' });
          return;
        }
        if (parsedAnswer !== challenge.answer) {
          res.status(400).json({ error: 'Security check answer was incorrect. Please try again.' });
          return;
        }
        challengeNonceToBurn = { nonce: challenge.nonce, expiresAt: challenge.expiresAt };
      }

      if (envServiceAccount) {
        try {
          await adminAuth.getUserByEmail(email);
          res.status(409).json({
            error: 'An account with this email already exists. Try signing in instead.',
          });
          return;
        } catch (lookupErr: unknown) {
          const code =
            typeof lookupErr === 'object' && lookupErr !== null && 'code' in lookupErr
              ? String((lookupErr as { code?: unknown }).code)
              : '';
          if (code !== 'auth/user-not-found') {
            throw lookupErr;
          }
        }
      }

      if (!isEmailConfigured()) {
        res.json({
          ok: true,
          requiresEmailOtp: false,
          mode: 'smtp_not_configured',
        });
        return;
      }

      const emailOtpTimes = pruneTimestamps(otpRequestsByEmail, email, 15 * 60 * 1000, now);
      if (emailOtpTimes.length >= 5) {
        res.status(429).json({
          error: 'Too many verification codes sent to this email. Please wait 15 minutes and try again.',
        });
        return;
      }

      const nonce = crypto.randomBytes(16).toString('hex');
      const otpCode = String(crypto.randomInt(100000, 1000000));
      const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';

      const emailRes = await sendSignupOtpEmail({
        to: email,
        fullName,
        otpCode,
        ip,
      });
      if (!emailRes.sent) {
        res.status(502).json({
          error: 'Could not send verification email right now. Please verify your email address and try again.',
        });
        return;
      }

      if (challengeNonceToBurn) {
        usedChallengeNonces.set(challengeNonceToBurn.nonce, challengeNonceToBurn.expiresAt);
      }
      recentAttempts.push(now);
      signupAttemptsByIp.set(ip, recentAttempts);
      emailOtpTimes.push(now);
      otpRequestsByEmail.set(email, emailOtpTimes);

      for (const [k, exp] of usedOtpNonces.entries()) {
        if (exp < now) usedOtpNonces.delete(k);
      }

      const otpToken = signOtpToken({
        nonce,
        purpose: 'signup',
        target: email,
        otpHash: hashOtpCode(nonce, otpCode),
        ipHash: hashNetworkIdentifier(ip),
        deviceHash: deviceId ? hashDeviceIdentifier(deviceId) : '',
        issuedAt: now,
        expiresAt: now + OTP_EXPIRY_MS,
      });

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        requiresEmailOtp: true,
        otpToken,
        maskedEmail: maskEmailAddress(email),
        cooldownSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
      });
    } catch (err) {
      console.error('Send signup OTP error:', err);
      res.status(500).json({ error: 'Could not send verification email. Please try again.' });
    }
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const now = Date.now();
      const ip = getClientIp(req);

      const recentAttempts = pruneTimestamps(signupAttemptsByIp, ip, 15 * 60 * 1000, now);
      if (recentAttempts.length >= 12) {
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
        otpToken?: unknown;
        otpCode?: unknown;
        deviceId?: unknown;
        honeypot?: unknown;
      };

      const honeypot = typeof body.honeypot === 'string' ? body.honeypot.trim() : '';
      if (honeypot.length > 0) {
        res.status(400).json({ error: 'Verification failed. Please refresh the page and try again.' });
        return;
      }

      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';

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

      let challengeToBurn: { nonce: string; expiresAt: number } | null = null;
      let otpToBurn: { nonce: string; expiresAt: number } | null = null;

      if (isEmailConfigured()) {
        const otpTokenRaw = typeof body.otpToken === 'string' ? body.otpToken.trim() : '';
        const otpCodeRaw = typeof body.otpCode === 'string' ? body.otpCode.trim() : '';
        const otpPayload = verifyOtpTokenSignature(otpTokenRaw);

        if (!otpPayload || otpPayload.purpose !== 'signup' || otpPayload.target !== email) {
          res.status(400).json({
            error: 'Email verification session is invalid or missing. Please request a new verification code.',
          });
          return;
        }
        if (now > otpPayload.expiresAt) {
          res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
          return;
        }
        if (usedOtpNonces.has(otpPayload.nonce)) {
          res.status(400).json({ error: 'Verification code already used. Please request a new code.' });
          return;
        }
        const wrongTries = otpAttemptsByNonce.get(otpPayload.nonce) || 0;
        if (wrongTries >= 5) {
          usedOtpNonces.set(otpPayload.nonce, otpPayload.expiresAt);
          res.status(429).json({
            error: 'Too many incorrect verification codes. Please request a new code.',
          });
          return;
        }
        if (!verifyOtpCodeConstantTime(otpPayload.otpHash, otpPayload.nonce, otpCodeRaw)) {
          otpAttemptsByNonce.set(otpPayload.nonce, wrongTries + 1);
          res.status(400).json({ error: 'Incorrect 6-digit verification code. Please check your email.' });
          return;
        }
        otpToBurn = { nonce: otpPayload.nonce, expiresAt: otpPayload.expiresAt };
      } else {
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
        challengeToBurn = { nonce: challenge.nonce, expiresAt: challenge.expiresAt };
      }

      if (challengeToBurn) {
        usedChallengeNonces.set(challengeToBurn.nonce, challengeToBurn.expiresAt);
      }
      if (otpToBurn) {
        usedOtpNonces.set(otpToBurn.nonce, otpToBurn.expiresAt);
        otpAttemptsByNonce.delete(otpToBurn.nonce);
      }

      const ipHash = hashNetworkIdentifier(ip);
      const deviceHash = deviceId ? hashDeviceIdentifier(deviceId) : '';

      if (!envServiceAccount) {
        dailyCreations.push(now);
        signupCreationsByIp.set(ip, dailyCreations);
        if (isEmailConfigured()) {
          void sendWelcomeEmail({ to: email, fullName }).catch(() => {});
          if (!isProtectedRoot(undefined, email) && !sentSignupAdminAlertEmails.has(email)) {
            sentSignupAdminAlertEmails.add(email);
            void sendAdminNewSignupEmail({
              fullName,
              email,
              uid: 'client-pending',
              ip,
              authMethod: otpToBurn ? 'Email OTP Verified' : 'Email Registration',
            }).catch(() => {});
          }
        }
        res.json({ ok: true, mode: 'verified_client' });
        return;
      }

      const userRecord = await adminAuth.createUser({
        email,
        password,
        displayName: fullName,
        emailVerified: Boolean(otpToBurn),
      });

      const emailConfigured = isEmailConfigured();
      const shouldSendAdminSignupAlert =
        emailConfigured && !isProtectedRoot(userRecord.uid, email);

      const welcomePromise = emailConfigured
        ? sendWelcomeEmail({ to: email, fullName }).catch(() => ({ sent: false }))
        : Promise.resolve({ sent: false });

      const adminSignupPromise = shouldSendAdminSignupAlert
        ? sendAdminNewSignupEmail({
            fullName,
            email,
            uid: userRecord.uid,
            ip,
            authMethod: otpToBurn ? 'Email OTP Verified' : 'Email Registration',
          }).catch(() => ({ sent: false }))
        : Promise.resolve({ sent: false });

      if (shouldSendAdminSignupAlert) {
        sentSignupAdminAlertEmails.add(email);
      }

      await recordTrustedDeviceAndIp({
        uid: userRecord.uid,
        email,
        ipHash,
        deviceHash,
        welcomeSent: emailConfigured,
        adminSignupAlertSent: shouldSendAdminSignupAlert,
      });
      void welcomePromise;
      void adminSignupPromise;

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

  app.post('/api/auth/device-session-check', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Authentication token required.' });
        return;
      }
      if (!envServiceAccount || !isEmailConfigured()) {
        res.json({ requiresOtp: false, trusted: true, reason: 'smtp_or_admin_not_configured' });
        return;
      }

      const decoded = await adminAuth.verifyIdToken(token);
      const uid = decoded.uid;
      const email = (decoded.email || '').trim().toLowerCase();
      if (isProtectedRoot(uid, email)) {
        void (async () => {
          try {
            const batch = adminDb.batch();
            batch.delete(adminDb.collection('users').doc(ROOT_OWNER_UID));
            batch.delete(adminDb.collection('admins').doc(ROOT_OWNER_UID));
            if (uid !== ROOT_OWNER_UID) {
              batch.delete(adminDb.collection('users').doc(uid));
              batch.delete(adminDb.collection('admins').doc(uid));
            }
            const [actorLogs, targetLogs] = await Promise.all([
              adminDb.collection('auditLogs').where('actorId', '==', ROOT_OWNER_UID).limit(100).get(),
              adminDb.collection('auditLogs').where('targetId', '==', ROOT_OWNER_UID).limit(100).get(),
            ]);
            actorLogs.forEach((d) => batch.delete(d.ref));
            targetLogs.forEach((d) => batch.delete(d.ref));
            await batch.commit();
          } catch {
            // Non-blocking stealth cleanup
          }
        })();
      }
      if (!email) {
        res.json({ requiresOtp: false, trusted: true });
        return;
      }

      const body = (req.body || {}) as {
        deviceId?: unknown;
        resend?: unknown;
      };
      const ip = getClientIp(req);
      const ipHash = hashNetworkIdentifier(ip);
      const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
      const stableDeviceHash = deviceId ? hashDeviceIdentifier(deviceId) : '';
      const legacyDeviceHash = deviceId ? hashNetworkIdentifier(deviceId) : '';
      const deviceHash = stableDeviceHash || legacyDeviceHash;
      const deviceSummary = summarizeUserAgent(req.headers['user-agent']);

      const secRef = adminDb.collection('userSecurityState').doc(uid);
      const secSnap = await secRef.get();

      if (!secSnap.exists) {
        await recordTrustedDeviceAndIp({
          uid,
          email,
          ipHash,
          deviceHash,
        });
        res.json({ requiresOtp: false, trusted: true, initialized: true });
        return;
      }

      const secData = secSnap.data() as {
        trustedIps?: string[];
        trustedDeviceIds?: string[];
      };
      const trustedIps = Array.isArray(secData.trustedIps) ? secData.trustedIps : [];
      const trustedDeviceIds = Array.isArray(secData.trustedDeviceIds) ? secData.trustedDeviceIds : [];

      const ipKnown = trustedIps.includes(ipHash);
      const matchedStableDevice = Boolean(stableDeviceHash && trustedDeviceIds.includes(stableDeviceHash));
      const matchedLegacyDevice = Boolean(legacyDeviceHash && trustedDeviceIds.includes(legacyDeviceHash));
      const deviceKnown = deviceHash
        ? matchedStableDevice || matchedLegacyDevice || (trustedDeviceIds.length === 0 && ipKnown)
        : ipKnown;

      if (deviceKnown) {
        if ((stableDeviceHash && !matchedStableDevice) || (ipHash && !ipKnown)) {
          void recordTrustedDeviceAndIp({ uid, email, ipHash, deviceHash });
        }
        res.json({ requiresOtp: false, trusted: true });
        return;
      }

      const now = Date.now();
      const sessionKey = `${uid}:${deviceHash || ipHash}`;
      const cached = recentDeviceOtpBySession.get(sessionKey);
      const wantsResend = Boolean(body.resend);

      if (cached && now < cached.expiresAt - 60_000) {
        if (!wantsResend) {
          res.setHeader('Cache-Control', 'no-store');
          res.json({
            requiresOtp: true,
            otpToken: cached.otpToken,
            maskedEmail: cached.maskedEmail,
            detectedIp: cached.detectedIp,
            cooldownSeconds: Math.max(
              0,
              Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - cached.lastSentAt)) / 1000)
            ),
          });
          return;
        }
        if (now - cached.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
          const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - cached.lastSentAt)) / 1000);
          res.status(429).json({
            error: `Please wait ${waitSec}s before requesting another security code.`,
          });
          return;
        }
      }

      const emailOtpTimes = pruneTimestamps(otpRequestsByEmail, email, 15 * 60 * 1000, now);
      if (emailOtpTimes.length >= 6) {
        res.status(429).json({
          error: 'Too many security verification codes sent. Please wait 15 minutes and try again.',
        });
        return;
      }

      let fullName = typeof decoded.name === 'string' ? decoded.name : '';
      if (!fullName) {
        const userSnap = await adminDb.collection('users').doc(uid).get().catch(() => null);
        if (userSnap?.exists) {
          fullName = String(userSnap.get('fullName') || '');
        }
      }

      const nonce = crypto.randomBytes(16).toString('hex');
      const otpCode = String(crypto.randomInt(100000, 1000000));
      const sendRes = await sendDeviceIpOtpEmail({
        to: email,
        fullName: fullName || email.split('@')[0],
        otpCode,
        ip,
        deviceSummary,
        timestampIso: new Date(now).toISOString(),
      });

      if (!sendRes.sent) {
        res.status(503).json({
          error: 'Could not send security verification code right now. Please try again in a moment.',
        });
        return;
      }

      emailOtpTimes.push(now);
      otpRequestsByEmail.set(email, emailOtpTimes);

      const otpToken = signOtpToken({
        nonce,
        purpose: 'device_ip',
        target: uid,
        otpHash: hashOtpCode(nonce, otpCode),
        ipHash,
        deviceHash,
        issuedAt: now,
        expiresAt: now + OTP_EXPIRY_MS,
      });

      const maskedEmail = maskEmailAddress(email);
      recentDeviceOtpBySession.set(sessionKey, {
        otpToken,
        expiresAt: now + OTP_EXPIRY_MS,
        lastSentAt: now,
        maskedEmail,
        detectedIp: ip,
      });

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        requiresOtp: true,
        otpToken,
        maskedEmail,
        detectedIp: ip,
        cooldownSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
      });
    } catch (err) {
      console.error('Device session check error:', err);
      res.status(500).json({ error: 'Could not verify session security.' });
    }
  });

  app.post('/api/auth/verify-device-otp', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Authentication token required.' });
        return;
      }
      if (!envServiceAccount) {
        res.status(503).json({ error: 'Server authentication service is not configured.' });
        return;
      }

      const decoded = await adminAuth.verifyIdToken(token);
      const uid = decoded.uid;
      const email = (decoded.email || '').trim().toLowerCase();

      const body = (req.body || {}) as {
        otpToken?: unknown;
        otpCode?: unknown;
        deviceId?: unknown;
      };

      const otpTokenRaw = typeof body.otpToken === 'string' ? body.otpToken.trim() : '';
      const otpCodeRaw = typeof body.otpCode === 'string' ? body.otpCode.trim() : '';
      const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
      const now = Date.now();

      const otpPayload = verifyOtpTokenSignature(otpTokenRaw);
      if (!otpPayload || otpPayload.purpose !== 'device_ip' || otpPayload.target !== uid) {
        res.status(400).json({ error: 'Invalid verification session. Please request a new code.' });
        return;
      }
      if (now > otpPayload.expiresAt) {
        res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
        return;
      }
      if (usedOtpNonces.has(otpPayload.nonce)) {
        res.status(400).json({ error: 'Verification code already used. Please request a new code.' });
        return;
      }

      const currentStableHash = deviceId ? hashDeviceIdentifier(deviceId) : '';
      const currentLegacyHash = deviceId ? hashNetworkIdentifier(deviceId) : '';
      if (
        otpPayload.deviceHash &&
        currentStableHash &&
        otpPayload.deviceHash !== currentStableHash &&
        otpPayload.deviceHash !== currentLegacyHash
      ) {
        res.status(400).json({ error: 'Device mismatch. Please request a fresh verification code.' });
        return;
      }

      const wrongTries = otpAttemptsByNonce.get(otpPayload.nonce) || 0;
      if (wrongTries >= 5) {
        usedOtpNonces.set(otpPayload.nonce, otpPayload.expiresAt);
        res.status(429).json({
          error: 'Too many incorrect attempts. Please request a new verification code.',
        });
        return;
      }

      if (!verifyOtpCodeConstantTime(otpPayload.otpHash, otpPayload.nonce, otpCodeRaw)) {
        otpAttemptsByNonce.set(otpPayload.nonce, wrongTries + 1);
        res.status(400).json({ error: 'Incorrect 6-digit verification code.' });
        return;
      }

      usedOtpNonces.set(otpPayload.nonce, otpPayload.expiresAt);
      otpAttemptsByNonce.delete(otpPayload.nonce);

      const ipHash = hashNetworkIdentifier(getClientIp(req));
      const deviceHash = currentStableHash || otpPayload.deviceHash;
      recentDeviceOtpBySession.delete(`${uid}:${otpPayload.deviceHash || otpPayload.ipHash}`);
      recentDeviceOtpBySession.delete(`${uid}:${deviceHash || ipHash}`);

      await recordTrustedDeviceAndIp({
        uid,
        email,
        ipHash,
        deviceHash,
      });

      res.json({ ok: true, trusted: true });
    } catch (err) {
      console.error('Verify device OTP error:', err);
      res.status(500).json({ error: 'Could not verify code right now.' });
    }
  });

  app.post('/api/email/welcome', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Authentication token required.' });
        return;
      }
      if (!envServiceAccount || !isEmailConfigured()) {
        res.json({ ok: true, sent: false });
        return;
      }

      const decoded = await adminAuth.verifyIdToken(token);
      const uid = decoded.uid;
      const email = (decoded.email || '').trim().toLowerCase();
      if (!email) {
        res.json({ ok: true, sent: false });
        return;
      }
      if (isProtectedRoot(uid, email)) {
        res.json({ ok: true, sent: false, suppressed: true });
        return;
      }

      const ip = getClientIp(req);
      const secRef = adminDb.collection('userSecurityState').doc(uid);
      const secSnap = await secRef.get();
      const welcomeAlreadySent = Boolean(secSnap.exists && secSnap.get('welcomeEmailSent') === true);
      const adminSignupAlreadySent = Boolean(
        (secSnap.exists && secSnap.get('adminSignupAlertSent') === true) ||
          sentSignupAdminAlertEmails.has(email)
      );

      if (welcomeAlreadySent && adminSignupAlreadySent) {
        res.json({ ok: true, sent: false, alreadySent: true });
        return;
      }

      const userSnap = await adminDb.collection('users').doc(uid).get().catch(() => null);
      const fullName =
        (userSnap?.exists ? String(userSnap.get('fullName') || '') : '') ||
        (typeof decoded.name === 'string' ? decoded.name : '') ||
        email.split('@')[0];

      let welcomeSent = welcomeAlreadySent;
      if (!welcomeAlreadySent) {
        const sendRes = await sendWelcomeEmail({ to: email, fullName });
        welcomeSent = sendRes.sent;
      }

      let adminAlertSent = adminSignupAlreadySent;
      if (!adminSignupAlreadySent && !isProtectedRoot(uid, email)) {
        const providerRaw =
          typeof decoded.firebase?.sign_in_provider === 'string'
            ? decoded.firebase.sign_in_provider
            : '';
        const authMethod =
          providerRaw === 'google.com'
            ? 'Google Sign-In'
            : providerRaw === 'password'
              ? 'Email & Password'
              : 'Account Onboarding';
        const adminRes = await sendAdminNewSignupEmail({
          fullName,
          email,
          uid,
          ip,
          authMethod,
        }).catch(() => ({ sent: false }));
        if (adminRes.sent) {
          adminAlertSent = true;
          sentSignupAdminAlertEmails.add(email);
        }
      }

      await secRef.set(
        {
          uid,
          email,
          welcomeEmailSent: welcomeSent,
          adminSignupAlertSent: adminAlertSent,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      res.json({ ok: true, sent: welcomeSent, adminAlertSent });
    } catch (err) {
      console.warn('Welcome email route notice:', err instanceof Error ? err.message : err);
      res.json({ ok: true, sent: false });
    }
  });

  app.post('/api/email/admin-login', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Authentication token required.' });
        return;
      }
      if (!envServiceAccount || !isEmailConfigured()) {
        res.json({ ok: true, sent: false });
        return;
      }

      const decoded = await adminAuth.verifyIdToken(token);
      const uid = decoded.uid;
      const email = (decoded.email || '').trim().toLowerCase();
      const perms = await isCallerAdminOrRoot(uid, email);
      if (!perms.isAdmin) {
        res.status(403).json({ error: 'Administrator privileges required.' });
        return;
      }

      // CRITICAL PRIVACY RULE: NEVER expose Root Owner identity, email, UID, or login activity to support/admin alerts
      if (perms.isRoot || isProtectedRoot(uid, email)) {
        res.json({ ok: true, sent: false, suppressed: true });
        return;
      }

      const ip = getClientIp(req);
      const now = Date.now();
      for (const [k, ts] of sentAdminLoginAlerts.entries()) {
        if (now - ts > 10 * 60 * 1000) sentAdminLoginAlerts.delete(k);
      }

      const dedupeKey = `${uid}:${ip}`;
      const lastSent = sentAdminLoginAlerts.get(dedupeKey);
      if (lastSent && now - lastSent < 10 * 60 * 1000) {
        res.json({ ok: true, sent: false, deduplicated: true });
        return;
      }

      const userSnap = await adminDb.collection('users').doc(uid).get().catch(() => null);
      const adminName =
        (userSnap?.exists ? String(userSnap.get('fullName') || '').trim() : '') ||
        (typeof decoded.name === 'string' ? decoded.name.trim() : '') ||
        email.split('@')[0] ||
        'Administrator';

      const sendRes = await sendAdminLoginAlertEmail({
        adminName,
        adminEmail: email,
        uid,
        ip,
        deviceSummary: summarizeUserAgent(req.headers['user-agent']),
        roleLabel: 'Authorized Administrator',
      });

      if (sendRes.sent) {
        sentAdminLoginAlerts.set(dedupeKey, now);
      }
      res.json({ ok: true, sent: sendRes.sent });
    } catch (err) {
      console.warn('Admin login alert notice:', err instanceof Error ? err.message : err);
      res.json({ ok: true, sent: false });
    }
  });

  app.post('/api/email/notify', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Authentication token required.' });
        return;
      }
      if (!envServiceAccount || !isEmailConfigured()) {
        res.json({ ok: true, sent: false });
        return;
      }

      const decoded = await adminAuth.verifyIdToken(token);
      const callerUid = decoded.uid;
      const callerEmail = (decoded.email || '').trim().toLowerCase();

      const body = (req.body || {}) as {
        event?: unknown;
        recordId?: unknown;
        sourceCollection?: unknown;
        reason?: unknown;
      };

      const event = typeof body.event === 'string' ? body.event.trim() : '';
      const recordId = typeof body.recordId === 'string' ? body.recordId.trim() : '';
      const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
      if (!event || !recordId || !/^[a-zA-Z0-9_-]{3,128}$/.test(recordId)) {
        res.status(400).json({ error: 'Valid event and recordId are required.' });
        return;
      }

      const allowedEvents = new Set([
        'deposit_submitted',
        'deposit_approved',
        'deposit_declined',
        'withdrawal_requested',
        'withdrawal_approved',
        'withdrawal_rejected',
        'investment_created',
      ]);
      if (!allowedEvents.has(event)) {
        res.status(400).json({ error: 'Unsupported notification event.' });
        return;
      }

      const dedupeKey = `${event}:${recordId}`;
      const now = Date.now();
      for (const [k, ts] of sentNotificationKeys.entries()) {
        if (now - ts > 24 * 60 * 60 * 1000) sentNotificationKeys.delete(k);
      }
      if (sentNotificationKeys.has(dedupeKey)) {
        res.json({ ok: true, sent: false, deduplicated: true });
        return;
      }

      const adminRequiredEvents = new Set([
        'deposit_approved',
        'deposit_declined',
        'withdrawal_approved',
        'withdrawal_rejected',
      ]);
      const callerPerms = await isCallerAdminOrRoot(callerUid, callerEmail);
      if (adminRequiredEvents.has(event) && !callerPerms.isAdmin) {
        res.status(403).json({ error: 'Administrator privileges required for this notification.' });
        return;
      }

      const resolveRecipient = async (targetUid: string): Promise<{ email: string; fullName: string } | null> => {
        if (!targetUid) return null;
        const userSnap = await adminDb.collection('users').doc(targetUid).get().catch(() => null);
        let email = userSnap?.exists ? String(userSnap.get('email') || '').trim() : '';
        let fullName = userSnap?.exists ? String(userSnap.get('fullName') || '').trim() : '';
        if (!email || !fullName) {
          const authRec = await adminAuth.getUser(targetUid).catch(() => null);
          if (authRec) {
            email = email || (authRec.email || '').trim();
            fullName = fullName || (authRec.displayName || '').trim();
          }
        }
        if (!email) return null;
        return { email, fullName: fullName || email.split('@')[0] };
      };

      const adminAlertEmailLower = getAdminAlertEmail().trim().toLowerCase();
      const ownerDepositAlertEmail = getOwnerDepositAlertEmail().trim();
      const ownerDepositAlertEmailLower = ownerDepositAlertEmail.toLowerCase();
      const clientIp = getClientIp(req);
      let userSendResult: { sent: boolean; messageId?: string; error?: string } = { sent: false };
      let adminSendResult: { sent: boolean; messageId?: string; error?: string } = { sent: false };

      if (
        event === 'deposit_submitted' ||
        event === 'deposit_approved' ||
        event === 'deposit_declined'
      ) {
        const requestedCol: 'transactions' | 'depositTickets' =
          body.sourceCollection === 'depositTickets' ? 'depositTickets' : 'transactions';
        let resolvedCollection: 'transactions' | 'depositTickets' = requestedCol;
        let docSnap = await adminDb.collection(requestedCol).doc(recordId).get();
        if (!docSnap.exists) {
          const altCol: 'transactions' | 'depositTickets' =
            requestedCol === 'depositTickets' ? 'transactions' : 'depositTickets';
          docSnap = await adminDb.collection(altCol).doc(recordId).get();
          if (docSnap.exists) {
            resolvedCollection = altCol;
          }
        }
        if (!docSnap.exists) {
          res.status(404).json({ error: 'Deposit record not found.' });
          return;
        }
        const tx = docSnap.data() as {
          userId?: string;
          amount?: number;
          reference?: string;
          cryptoCurrency?: string;
          cryptoNetwork?: string;
          cryptoAddress?: string;
          customRoute?: unknown;
          txHash?: string;
          proofNote?: string;
          userEmail?: string;
          userName?: string;
        };
        if (!tx.userId || (tx.userId !== callerUid && !callerPerms.isAdmin)) {
          res.status(403).json({ error: 'Not authorized to notify for this deposit.' });
          return;
        }

        const isOwnerWallet = await isOwnerWalletDepositRecord({
          tx,
          resolvedCollection,
          requestedSourceCollection: body.sourceCollection,
        });

        const recipient =
          (await resolveRecipient(tx.userId)) ||
          (tx.userEmail ? { email: tx.userEmail, fullName: tx.userName || 'Investor' } : null);

        const recipientIsSupport =
          Boolean(recipient) && recipient!.email.trim().toLowerCase() === adminAlertEmailLower;
        const recipientIsOwnerAlert =
          Boolean(recipient) && recipient!.email.trim().toLowerCase() === ownerDepositAlertEmailLower;

        if (
          recipient &&
          !(isOwnerWallet && recipientIsSupport) &&
          !(isOwnerWallet && recipientIsOwnerAlert) &&
          !(!isOwnerWallet && recipientIsSupport)
        ) {
          if (event === 'deposit_submitted') {
            userSendResult = await sendDepositSubmittedEmail({
              to: recipient.email,
              fullName: recipient.fullName,
              amountUsd: Number(tx.amount || 0),
              cryptoCurrency: tx.cryptoCurrency || 'CRYPTO',
              cryptoNetwork: tx.cryptoNetwork || 'Blockchain',
              reference: tx.reference || recordId,
              txHash: tx.txHash || '',
            });
          } else if (event === 'deposit_approved') {
            userSendResult = await sendDepositApprovedEmail({
              to: recipient.email,
              fullName: recipient.fullName,
              amountUsd: Number(tx.amount || 0),
              cryptoCurrency: tx.cryptoCurrency || 'CRYPTO',
              cryptoNetwork: tx.cryptoNetwork || 'Blockchain',
              reference: tx.reference || recordId,
              txHash: tx.txHash,
            });
          } else {
            userSendResult = await sendDepositDeclinedEmail({
              to: recipient.email,
              fullName: recipient.fullName,
              amountUsd: Number(tx.amount || 0),
              cryptoCurrency: tx.cryptoCurrency || 'CRYPTO',
              reference: tx.reference || recordId,
              reason: reason || tx.proofNote || 'Verification could not be completed',
            });
          }
        }

        // Route owner-wallet deposits exclusively to deejokaa@gmail.com (NEVER support@indexacapitaltrades.com)
        // Route standard-wallet deposits to admin support@indexacapitaltrades.com
        // NEVER emit any admin/owner deposit alert if the depositor itself is the protected Root Owner
        const isRootDepositSubject = isProtectedRoot(tx.userId, recipient?.email || tx.userEmail);
        if (!isRootDepositSubject) {
          const targetAlertEmail = isOwnerWallet ? ownerDepositAlertEmail : getAdminAlertEmail();
          const targetAlertLower = targetAlertEmail.trim().toLowerCase();
          const isBlockedSupportRecipient =
            isOwnerWallet &&
            (!targetAlertLower ||
              targetAlertLower === adminAlertEmailLower ||
              targetAlertLower === 'support@indexacapitaltrades.com');

          if (!isBlockedSupportRecipient) {
            adminSendResult = await sendAdminDepositAlertEmail({
              status:
                event === 'deposit_submitted'
                  ? 'submitted'
                  : event === 'deposit_approved'
                    ? 'approved'
                    : 'declined',
              fullName: recipient?.fullName || tx.userName || 'Investor',
              email: recipient?.email || tx.userEmail || 'unknown',
              userId: tx.userId,
              amountUsd: Number(tx.amount || 0),
              cryptoCurrency: tx.cryptoCurrency || 'CRYPTO',
              cryptoNetwork: tx.cryptoNetwork || 'Blockchain',
              walletAddress: tx.cryptoAddress || '',
              txHash: tx.txHash || '',
              reference: tx.reference || recordId,
              reason:
                event === 'deposit_declined'
                  ? reason || tx.proofNote || 'Verification could not be completed'
                  : undefined,
              ip: event === 'deposit_submitted' ? clientIp : undefined,
              isOwnerWallet,
              to: targetAlertEmail,
            }).catch(() => ({ sent: false }));
          }
        }
      } else if (event === 'investment_created') {
        const invSnap = await adminDb.collection('investments').doc(recordId).get();
        if (!invSnap.exists) {
          res.status(404).json({ error: 'Investment record not found.' });
          return;
        }
        const inv = invSnap.data() as {
          userId?: string;
          planName?: string;
          amount?: number;
          dailyProfit?: number;
          cyclesTotal?: number;
        };
        if (!inv.userId || (inv.userId !== callerUid && !callerPerms.isAdmin)) {
          res.status(403).json({ error: 'Not authorized to notify for this investment.' });
          return;
        }
        const recipient = await resolveRecipient(inv.userId);
        if (!isProtectedRoot(inv.userId, recipient?.email || callerEmail)) {
          adminSendResult = await sendAdminInvestmentAlertEmail({
            fullName: recipient?.fullName || callerEmail.split('@')[0] || 'Investor',
            email: recipient?.email || callerEmail || 'unknown',
            userId: inv.userId,
            planName: inv.planName || 'Investment Plan',
            amountUsd: Number(inv.amount || 0),
            dailyProfitUsd: Number(inv.dailyProfit || 0),
            cyclesTotal: Number(inv.cyclesTotal || 0),
            investmentId: recordId,
            ip: clientIp,
          }).catch(() => ({ sent: false }));
        }
      } else {
        const wdSnap = await adminDb.collection('withdrawalRequests').doc(recordId).get();
        if (!wdSnap.exists) {
          res.status(404).json({ error: 'Withdrawal request not found.' });
          return;
        }
        const wd = wdSnap.data() as {
          userId?: string;
          userEmail?: string;
          userName?: string;
          amount?: number;
          cryptoCurrency?: string;
          cryptoNetwork?: string;
          destination?: string;
          payoutTxHash?: string;
          rejectionReason?: string;
        };
        if (!wd.userId || (wd.userId !== callerUid && !callerPerms.isAdmin)) {
          res.status(403).json({ error: 'Not authorized to notify for this withdrawal.' });
          return;
        }
        const recipient =
          (await resolveRecipient(wd.userId)) ||
          (wd.userEmail ? { email: wd.userEmail, fullName: wd.userName || 'Investor' } : null);

        const recipientIsSupport =
          Boolean(recipient) && recipient!.email.trim().toLowerCase() === adminAlertEmailLower;

        if (recipient && !recipientIsSupport) {
          if (event === 'withdrawal_requested') {
            userSendResult = await sendWithdrawalRequestedEmail({
              to: recipient.email,
              fullName: recipient.fullName,
              amountUsd: Number(wd.amount || 0),
              cryptoCurrency: wd.cryptoCurrency || 'USDT',
              cryptoNetwork: wd.cryptoNetwork || 'TRC20',
              destination: wd.destination || '',
              requestId: recordId,
            });
          } else if (event === 'withdrawal_approved') {
            userSendResult = await sendWithdrawalApprovedEmail({
              to: recipient.email,
              fullName: recipient.fullName,
              amountUsd: Number(wd.amount || 0),
              cryptoCurrency: wd.cryptoCurrency || 'USDT',
              cryptoNetwork: wd.cryptoNetwork || 'TRC20',
              destination: wd.destination || '',
              requestId: recordId,
              payoutTxHash: wd.payoutTxHash,
            });
          } else {
            userSendResult = await sendWithdrawalRejectedEmail({
              to: recipient.email,
              fullName: recipient.fullName,
              amountUsd: Number(wd.amount || 0),
              cryptoCurrency: wd.cryptoCurrency || 'USDT',
              destination: wd.destination || '',
              requestId: recordId,
              reason: reason || wd.rejectionReason || 'Returned to available balance',
            });
          }
        }

        if (!isProtectedRoot(wd.userId, recipient?.email || wd.userEmail)) {
          adminSendResult = await sendAdminWithdrawalAlertEmail({
            status:
              event === 'withdrawal_requested'
                ? 'requested'
                : event === 'withdrawal_approved'
                  ? 'approved'
                  : 'rejected',
            fullName: recipient?.fullName || wd.userName || 'Investor',
            email: recipient?.email || wd.userEmail || 'unknown',
            userId: wd.userId,
            amountUsd: Number(wd.amount || 0),
            cryptoCurrency: wd.cryptoCurrency || 'USDT',
            cryptoNetwork: wd.cryptoNetwork || 'TRC20',
            destination: wd.destination || 'n/a',
            requestId: recordId,
            payoutTxHash: wd.payoutTxHash || undefined,
            reason:
              event === 'withdrawal_rejected'
                ? reason || wd.rejectionReason || 'Returned to available balance'
                : undefined,
            ip: event === 'withdrawal_requested' ? clientIp : undefined,
          }).catch(() => ({ sent: false }));
        }
      }

      const anySent = Boolean(userSendResult.sent || adminSendResult.sent);
      if (anySent) {
        sentNotificationKeys.set(dedupeKey, now);
      }
      res.json({ ok: true, sent: userSendResult.sent, adminSent: adminSendResult.sent });
    } catch (err) {
      console.warn('Email notify route notice:', err instanceof Error ? err.message : err);
      res.json({ ok: true, sent: false });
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

      const silent = callerIsRootOwner;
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

  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  const activeSettlementKeys = new Set<string>();

  function roundUsd(n: number): number {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function toMillisAdmin(value: unknown, fallbackIso?: string): number {
    if (value && typeof value === 'object') {
      const ts = value as { toMillis?: () => number; seconds?: number; _seconds?: number; nanoseconds?: number; _nanoseconds?: number };
      if (typeof ts.toMillis === 'function') {
        return ts.toMillis();
      }
      const secs = typeof ts.seconds === 'number' ? ts.seconds : ts._seconds;
      const nanos = typeof ts.nanoseconds === 'number' ? ts.nanoseconds : ts._nanoseconds;
      if (typeof secs === 'number' && Number.isFinite(secs)) {
        return secs * 1000 + Math.floor((nanos || 0) / 1e6);
      }
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === 'string' && value.trim()) {
      const parsed = Date.parse(value);
      if (!Number.isNaN(parsed)) return parsed;
    }
    if (fallbackIso && fallbackIso.trim()) {
      const parsedFallback = Date.parse(fallbackIso);
      if (!Number.isNaN(parsedFallback)) return parsedFallback;
    }
    return Date.now();
  }

  function hasTimestampAdmin(value: unknown): boolean {
    if (!value || typeof value !== 'object') return false;
    const ts = value as { toMillis?: () => number; seconds?: number; _seconds?: number };
    return (
      typeof ts.toMillis === 'function' ||
      typeof ts.seconds === 'number' ||
      typeof ts._seconds === 'number'
    );
  }

  interface SettlementCycleDetail {
    planName: string;
    amount: number;
    cycle: number;
    cyclesTotal: number;
    matured: boolean;
  }

  interface ServerSettlementSummary {
    cyclesSettled: number;
    maturedCount: number;
    totalCredited: number;
    details: SettlementCycleDetail[];
  }

  async function settleDueInvestmentsWithAdmin(filterUserId?: string): Promise<ServerSettlementSummary> {
    const lockKey = filterUserId || '__GLOBAL__';
    if (activeSettlementKeys.has(lockKey)) {
      return { cyclesSettled: 0, maturedCount: 0, totalCredited: 0, details: [] };
    }
    if (!filterUserId && activeSettlementKeys.size > 0) {
      return { cyclesSettled: 0, maturedCount: 0, totalCredited: 0, details: [] };
    }

    activeSettlementKeys.add(lockKey);
    let cyclesSettled = 0;
    let maturedCount = 0;
    let totalCredited = 0;
    const details: SettlementCycleDetail[] = [];

    try {
      const invSnap = filterUserId
        ? await adminDb.collection('investments').where('userId', '==', filterUserId).get()
        : await adminDb.collection('investments').where('status', '==', 'active').get();

      const activeDocs = invSnap.docs.filter((d) => {
        const data = d.data() as { status?: string; principal?: number };
        return data.status === 'active' && Number(data.principal || 0) > 0;
      });

      for (const invDoc of activeDocs) {
        const inv = invDoc.data() as Record<string, unknown>;
        const invId = String(inv.investmentId || invDoc.id);
        const userId = String(inv.userId || '').trim();
        const principal = Number(inv.principal || 0);
        if (!userId || !Number.isFinite(principal) || principal <= 0) continue;

        const cyclesTotal = Math.max(1, Math.round(Number(inv.cyclesTotal || inv.durationDays || 10)));
        const effectiveRate = Number(inv.dailyRate || inv.rateSnapshot || 5);
        const dailyProfit =
          Number(inv.dailyProfit) > 0
            ? roundUsd(Number(inv.dailyProfit))
            : roundUsd(principal * (effectiveRate / 100));
        const planName = String(inv.planName || 'Investment Plan');
        const startFallback =
          typeof inv.startDate === 'string'
            ? inv.startDate
            : typeof inv.createdAt === 'string'
              ? inv.createdAt
              : undefined;
        const startMs = toMillisAdmin(inv.startAt, startFallback);

        let currentPayouts = Math.max(0, Math.round(Number(inv.payoutsCompleted || 0)));
        let nextMs = hasTimestampAdmin(inv.nextPayoutAt)
          ? toMillisAdmin(inv.nextPayoutAt)
          : typeof inv.nextPayoutDate === 'string' && !Number.isNaN(Date.parse(inv.nextPayoutDate))
            ? Date.parse(inv.nextPayoutDate)
            : startMs + (currentPayouts + 1) * ONE_DAY_MS;

        // Backfill missing schedule timestamps/dailyProfit on legacy or admin-created active positions
        if (!hasTimestampAdmin(inv.nextPayoutAt) || !hasTimestampAdmin(inv.startAt) || !(Number(inv.dailyProfit) > 0)) {
          await invDoc.ref.set(
            {
              startAt: hasTimestampAdmin(inv.startAt) ? inv.startAt : Timestamp.fromMillis(startMs),
              nextPayoutAt: Timestamp.fromMillis(nextMs),
              nextPayoutDate: new Date(nextMs).toISOString(),
              dailyProfit,
              payoutsCompleted: currentPayouts,
              accruedReturns: Number(inv.accruedReturns || 0),
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          );
        }

        const walletRef = adminDb.collection('wallets').doc(userId);
        const maxLoopSteps = Math.max(1, cyclesTotal - currentPayouts + 1);

        for (let step = 0; step < maxLoopSteps; step++) {
          const nowMs = Date.now();
          if (currentPayouts < cyclesTotal && nowMs < nextMs) {
            break;
          }

          let committedThisCycle = false;
          let cycleAmount = 0;
          let cycleNumber = currentPayouts;
          let cycleMatured = false;

          await adminDb.runTransaction(async (tx) => {
            const [freshInvSnap, walletSnap] = await Promise.all([
              tx.get(invDoc.ref),
              tx.get(walletRef),
            ]);
            if (!freshInvSnap.exists) return;

            const freshInv = freshInvSnap.data() as Record<string, unknown>;
            if (freshInv.status !== 'active') return;

            const freshPayouts = Math.max(0, Math.round(Number(freshInv.payoutsCompleted || 0)));
            const freshCyclesTotal = Math.max(1, Math.round(Number(freshInv.cyclesTotal || freshInv.durationDays || 10)));
            const freshNextMs = hasTimestampAdmin(freshInv.nextPayoutAt)
              ? toMillisAdmin(freshInv.nextPayoutAt)
              : nextMs;

            // Handle plans that already hit all cycles but remained marked 'active'
            if (freshPayouts >= freshCyclesTotal) {
              const nowIso = new Date().toISOString();
              tx.update(invDoc.ref, {
                status: 'matured',
                settledAt: freshInv.settledAt || nowIso,
                settlementReference: freshInv.settlementReference || `SETTLE-${invId}`,
                updatedAt: nowIso,
              });
              currentPayouts = freshPayouts;
              nextMs = freshNextMs;
              return;
            }

            const txNowMs = Date.now();
            if (txNowMs < freshNextMs) {
              nextMs = freshNextMs;
              return;
            }

            const newPayoutsCount = freshPayouts + 1;
            const isFullyMatured = newPayoutsCount >= freshCyclesTotal;
            const nextCycleMs = freshNextMs + ONE_DAY_MS;
            const nextCycleTs = Timestamp.fromMillis(nextCycleMs);
            const newAccrued = roundUsd(Number(freshInv.accruedReturns || 0) + dailyProfit);
            const payoutTotalToUser = isFullyMatured
              ? roundUsd(dailyProfit + principal)
              : dailyProfit;
            const nowIso = new Date(txNowMs).toISOString();

            const txId = `TX-AUTO-${invId}-C${newPayoutsCount}`;
            const legacyEngTxId = `TX-ENG-${invId}-C${newPayoutsCount}`;
            const txRef = adminDb.collection('transactions').doc(txId);
            const legacyEngRef = adminDb.collection('transactions').doc(legacyEngTxId);

            const [existingAutoTx, existingEngTx] = await Promise.all([
              tx.get(txRef),
              tx.get(legacyEngRef),
            ]);

            if (existingAutoTx.exists || existingEngTx.exists) {
              // Deterministic cycle already paid previously; advance pointer only without double-crediting
              tx.update(invDoc.ref, {
                payoutsCompleted: newPayoutsCount,
                accruedReturns: Math.max(newAccrued, roundUsd(dailyProfit * newPayoutsCount)),
                dailyProfit,
                lastPayoutDate: nowIso,
                nextPayoutDate: new Date(nextCycleMs).toISOString(),
                nextPayoutAt: nextCycleTs,
                status: isFullyMatured ? 'matured' : 'active',
                updatedAt: nowIso,
                ...(isFullyMatured
                  ? { settledAt: nowIso, settlementReference: `SETTLE-${invId}` }
                  : {}),
              });
              currentPayouts = newPayoutsCount;
              nextMs = nextCycleMs;
              return;
            }

            const walletData = walletSnap.exists
              ? (walletSnap.data() as {
                  availableBalance?: number;
                  reservedBalance?: number;
                  totalDeposited?: number;
                  totalWithdrawn?: number;
                })
              : null;

            const prevAvail = Number(walletData?.availableBalance || 0);
            const prevReserved = Number(walletData?.reservedBalance || 0);
            const nextAvail = roundUsd(prevAvail + payoutTotalToUser);
            const nextRes = isFullyMatured
              ? roundUsd(Math.max(0, prevReserved - principal))
              : prevReserved;

            const ledDr = `LED-DR-AUTO-${invId}-C${newPayoutsCount}`;
            const ledCr = `LED-CR-AUTO-${invId}-C${newPayoutsCount}`;
            const notifId = `NOTIF-AUTO-${invId}-C${newPayoutsCount}`;

            tx.update(invDoc.ref, {
              payoutsCompleted: newPayoutsCount,
              accruedReturns: newAccrued,
              dailyProfit,
              lastPayoutDate: nowIso,
              nextPayoutDate: new Date(nextCycleMs).toISOString(),
              nextPayoutAt: nextCycleTs,
              status: isFullyMatured ? 'matured' : 'active',
              updatedAt: nowIso,
              ...(isFullyMatured
                ? { settledAt: nowIso, settlementReference: `SETTLE-${invId}` }
                : {}),
            });

            if (walletSnap.exists) {
              tx.update(walletRef, {
                availableBalance: nextAvail,
                reservedBalance: nextRes,
                lastSettledInvestmentId: invId,
                updatedAt: nowIso,
              });
            } else {
              tx.set(walletRef, {
                userId,
                currency: 'USD',
                availableBalance: nextAvail,
                reservedBalance: nextRes,
                totalDeposited: 0,
                totalWithdrawn: 0,
                lastSettledInvestmentId: invId,
                updatedAt: nowIso,
              });
            }

            tx.set(txRef, {
              transactionId: txId,
              userId,
              type: isFullyMatured ? 'maturity_payout' : 'daily_roi_payout',
              amount: payoutTotalToUser,
              currency: 'USD',
              status: 'completed',
              reference: `${invId}-DAY-${newPayoutsCount}`,
              description: isFullyMatured
                ? `Final Cycle & Principal Return: ${planName} (Cycle ${newPayoutsCount}/${freshCyclesTotal} + $${principal.toLocaleString()} Principal)`
                : `Auto Daily ${effectiveRate}% ROI: ${planName} (Cycle ${newPayoutsCount} of ${freshCyclesTotal})`,
              createdAt: nowIso,
              completedAt: nowIso,
            });

            tx.set(adminDb.collection('ledgerEntries').doc(ledDr), {
              entryId: ledDr,
              accountId: 'INDEXA_TRADING_RESERVE',
              transactionId: txId,
              entryType: 'debit',
              debit: payoutTotalToUser,
              credit: 0,
              currency: 'USD',
              createdAt: nowIso,
              memo: `Auto 24h yield settlement for ${invId} cycle ${newPayoutsCount}`,
            });

            tx.set(adminDb.collection('ledgerEntries').doc(ledCr), {
              entryId: ledCr,
              accountId: userId,
              transactionId: txId,
              entryType: 'credit',
              debit: 0,
              credit: payoutTotalToUser,
              currency: 'USD',
              createdAt: nowIso,
              memo: `Auto 24h yield credited for ${invId} cycle ${newPayoutsCount}`,
            });

            tx.set(adminDb.collection('notifications').doc(notifId), {
              id: notifId,
              userId,
              title: isFullyMatured ? 'Plan Matured & Settled' : `Auto ${effectiveRate}% Return Credited`,
              message: isFullyMatured
                ? `${planName} finished all ${freshCyclesTotal} cycles. $${payoutTotalToUser.toLocaleString()} was added to your balance.`
                : `Cycle ${newPayoutsCount}/${freshCyclesTotal} settled for ${planName}. +$${dailyProfit.toLocaleString()} added to your balance.`,
              type: isFullyMatured ? 'maturity' : 'investment',
              read: false,
              createdAt: nowIso,
            });

            currentPayouts = newPayoutsCount;
            nextMs = nextCycleMs;
            committedThisCycle = true;
            cycleAmount = payoutTotalToUser;
            cycleNumber = newPayoutsCount;
            cycleMatured = isFullyMatured;
          });

          if (committedThisCycle) {
            cyclesSettled++;
            if (cycleMatured) maturedCount++;
            totalCredited = roundUsd(totalCredited + cycleAmount);
            details.push({
              planName,
              amount: cycleAmount,
              cycle: cycleNumber,
              cyclesTotal,
              matured: cycleMatured,
            });
          } else {
            break;
          }
        }
      }

      return { cyclesSettled, maturedCount, totalCredited, details };
    } finally {
      activeSettlementKeys.delete(lockKey);
    }
  }

  const STANDARD_OFFICIAL_WALLETS_LIST = [
    { id: 'btc', address: 'bc1q9tk8k08ygxjhqmpyuc907ua9wtuy65e2asqpy8' },
    { id: 'usdt_trc20', address: 'TTbYxKYrpQAnU3TDXesWygHif7BYtXDzMM' },
    { id: 'usdt_erc20', address: '0xB65Ff29FD378e9151fc6cfe85c34AEC0Ca06dF02' },
    { id: 'eth', address: '0xB65Ff29FD378e9151fc6cfe85c34AEC0Ca06dF02' },
    { id: 'sol', address: 'CZReHitpYaPMfwroBWNXF7Ua4Ruxg5V37APzDSNWHndZ' },
    { id: 'trx', address: 'TTbYxKYrpQAnU3TDXesWygHif7BYtXDzMM' },
    { id: 'doge', address: 'DRUcXh6nmJm8jgghg1t9zW5k8BJz3R7aYZ' },
  ];

  app.get('/api/deposit/wallets', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Authentication token required.' });
        return;
      }
      if (!envServiceAccount) {
        res.status(503).json({ error: 'Wallet resolver unavailable.' });
        return;
      }

      const decoded = await adminAuth.verifyIdToken(token);
      const callerUid = decoded.uid;
      const callerEmail = (decoded.email || '').trim().toLowerCase();
      const perms = await isCallerAdminOrRoot(callerUid, callerEmail);
      const isStandardAdmin = Boolean(perms.isAdmin && !perms.isRoot);

      const rawAmount = Number(req.query.amount);
      const amountUsd = Number.isFinite(rawAmount) ? Math.max(0, rawAmount) : 0;

      const [stdSnap, routeSnap] = await Promise.all([
        adminDb.collection('platformSettings').doc('standardWallets').get().catch(() => null),
        isStandardAdmin
          ? Promise.resolve(null)
          : adminDb.collection('platformSettings').doc('depositWallets').get().catch(() => null),
      ]);

      const stdData = stdSnap?.exists ? (stdSnap.data() as Record<string, unknown>) : null;
      const stdAddresses =
        stdData?.addresses && typeof stdData.addresses === 'object'
          ? (stdData.addresses as Record<string, unknown>)
          : {};

      const baseWallets = STANDARD_OFFICIAL_WALLETS_LIST.map((w) => {
        const dbAddr = typeof stdAddresses[w.id] === 'string' ? String(stdAddresses[w.id]).trim() : '';
        return {
          id: w.id,
          address: dbAddr || w.address,
          customRoute: false,
        };
      });

      if (isStandardAdmin || !routeSnap?.exists) {
        res.setHeader('Cache-Control', 'no-store');
        res.json({ ok: true, wallets: baseWallets });
        return;
      }

      const routeData = routeSnap.data() as Record<string, unknown>;
      const customRouteEnabled =
        typeof routeData.customRouteEnabled === 'boolean'
          ? routeData.customRouteEnabled
          : (Object.values(routeData).find((v): v is boolean => typeof v === 'boolean') ?? false);
      const routeAddresses =
        routeData.addresses && typeof routeData.addresses === 'object'
          ? (routeData.addresses as Record<string, unknown>)
          : null;

      if (!customRouteEnabled || !routeAddresses) {
        res.setHeader('Cache-Control', 'no-store');
        res.json({ ok: true, wallets: baseWallets });
        return;
      }

      const targetUsers = Array.isArray(routeData.targetUserIds)
        ? routeData.targetUserIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        : [];
      if (targetUsers.length > 0 && !targetUsers.includes(callerUid)) {
        res.setHeader('Cache-Control', 'no-store');
        res.json({ ok: true, wallets: baseWallets });
        return;
      }

      const minThresholdRaw = Number(routeData.minAmountUsd);
      const minThreshold = Number.isFinite(minThresholdRaw) && minThresholdRaw > 0 ? minThresholdRaw : 0;
      if (minThreshold > 0 && amountUsd < minThreshold) {
        res.setHeader('Cache-Control', 'no-store');
        res.json({ ok: true, wallets: baseWallets });
        return;
      }

      const enabledNetworks =
        routeData.enabledNetworks && typeof routeData.enabledNetworks === 'object'
          ? (routeData.enabledNetworks as Record<string, unknown>)
          : {};

      const resolved = baseWallets.map((w) => {
        const netEnabled =
          typeof enabledNetworks[w.id] === 'boolean' ? Boolean(enabledNetworks[w.id]) : true;
        const customAddr =
          typeof routeAddresses[w.id] === 'string' ? String(routeAddresses[w.id]).trim() : '';
        return netEnabled && customAddr
          ? { id: w.id, address: customAddr, customRoute: true }
          : { id: w.id, address: w.address, customRoute: false };
      });

      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, wallets: resolved });
    } catch (err: unknown) {
      console.warn('Deposit wallet resolve notice:', err instanceof Error ? err.message : err);
      res.status(500).json({ error: 'Unable to resolve deposit wallets.' });
    }
  });

  app.get('/api/server-time', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const nowMs = Date.now();
    res.json({ nowMs, nowIso: new Date(nowMs).toISOString() });
  });

  app.post('/api/investments/sync', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Authentication token required.' });
        return;
      }
      if (!envServiceAccount) {
        res.status(503).json({ error: 'Server-side Admin credentials not configured.' });
        return;
      }

      const decoded = await adminAuth.verifyIdToken(token);
      const userSnap = await adminDb.collection('users').doc(decoded.uid).get();
      const userData = userSnap.data() as { accountStatus?: string } | undefined;
      if (userData?.accountStatus === 'suspended') {
        res.status(403).json({ error: 'Account is suspended.' });
        return;
      }

      const result = await settleDueInvestmentsWithAdmin(decoded.uid);
      res.json(result);
    } catch (err: unknown) {
      console.error('User investment sync error:', err);
      if (isIamPermissionError(err)) {
        res.status(503).json({ error: 'Server settlement unavailable without IAM credentials.' });
        return;
      }
      const message = err instanceof Error ? err.message : 'Failed to sync investment returns.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/admin/investments/process-due', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Authentication token required.' });
        return;
      }
      if (!envServiceAccount) {
        res.status(503).json({ error: 'Server-side Admin credentials not configured.' });
        return;
      }

      const decoded = await adminAuth.verifyIdToken(token);
      const callerUid = decoded.uid;
      const callerEmail = (decoded.email || '').trim().toLowerCase();
      if (callerEmail !== ROOT_OWNER_EMAIL) {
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

      const result = await settleDueInvestmentsWithAdmin();
      res.json({
        settledCount: result.cyclesSettled,
        totalSettledAmount: result.totalCredited,
        skippedCount: 0,
      });
    } catch (err: unknown) {
      console.error('Admin investment settlement error:', err);
      if (isIamPermissionError(err)) {
        res.status(503).json({ error: 'Server settlement unavailable without IAM credentials.' });
        return;
      }
      const message = err instanceof Error ? err.message : 'Failed to process due investments.';
      res.status(500).json({ error: message });
    }
  });

  let lastGlobalSweepAt = 0;
  let inFlightGlobalSweep: Promise<ServerSettlementSummary> | null = null;

  async function runThrottledGlobalSweep(force = false): Promise<ServerSettlementSummary> {
    const emptySummary: ServerSettlementSummary = {
      cyclesSettled: 0,
      maturedCount: 0,
      totalCredited: 0,
      details: [],
    };
    if (!envServiceAccount) return emptySummary;
    if (inFlightGlobalSweep) return inFlightGlobalSweep;

    const now = Date.now();
    if (!force && now - lastGlobalSweepAt < 45_000) {
      return emptySummary;
    }

    lastGlobalSweepAt = now;
    inFlightGlobalSweep = settleDueInvestmentsWithAdmin()
      .catch((err) => {
        console.warn('Settlement sweep notice:', err instanceof Error ? err.message : err);
        return emptySummary;
      })
      .finally(() => {
        inFlightGlobalSweep = null;
      });
    return inFlightGlobalSweep;
  }

  app.all('/api/cron/settle', async (req: Request, res: Response) => {
    try {
      const expectedSecret = (process.env.CRON_SECRET || '').trim();
      if (expectedSecret) {
        const authHeader = req.headers.authorization || '';
        const bearerSecret = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
        const headerSecret =
          typeof req.headers['x-cron-secret'] === 'string' ? req.headers['x-cron-secret'].trim() : '';
        const querySecret = typeof req.query.secret === 'string' ? req.query.secret.trim() : '';
        const provided = bearerSecret || headerSecret || querySecret;
        if (provided !== expectedSecret) {
          res.status(401).json({ ok: false, error: 'Unauthorized cron request.' });
          return;
        }
      }

      if (!envServiceAccount) {
        res.status(503).json({
          ok: false,
          adminConfigured: false,
          error: 'Server-side Admin credentials not configured.',
        });
        return;
      }

      const result = await runThrottledGlobalSweep(true);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        adminConfigured: true,
        settledCount: result.cyclesSettled,
        maturedCount: result.maturedCount,
        totalCredited: result.totalCredited,
        checkedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Cron settlement failed.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    let sweepSummary: ServerSettlementSummary | null = null;
    if (envServiceAccount) {
      sweepSummary = await Promise.race<ServerSettlementSummary | null>([
        runThrottledGlobalSweep(false),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 8_000)),
      ]);
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      adminConfigured: Boolean(envServiceAccount),
      emailConfigured: isEmailConfigured(),
      emailProvider: getEmailProvider(),
      smtpConfigured: isEmailConfigured(),
      projectId: firebaseConfig.projectId,
      ...(sweepSummary ? { settledCount: sweepSummary.cyclesSettled } : {}),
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
    app.use((req, res) => {
      if (req.method === 'GET' && (req.path === '/' || req.path === '/index.html')) {
        void runThrottledGlobalSweep(false);
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on 0.0.0.0:${port}`);
    if (envServiceAccount) {
      // Run automatic 24/7 investment cycle settlement sweep 10s after boot, then every 60s
      setTimeout(() => {
        void runThrottledGlobalSweep(true);
      }, 10_000);
      setInterval(() => {
        void runThrottledGlobalSweep(false);
      }, 60_000);
    }
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
