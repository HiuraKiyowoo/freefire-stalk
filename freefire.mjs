import fs from 'node:fs';
import { FreeFireAPI, fetchVersionInfo } from '@wyzro/freefire-apis';

/**
 * freefire.mjs
 *
 * Modul Node.js untuk mengambil data player Free Fire lewat alur login Garena:
 *   guest register -> Garena OAuth guest token -> MajorRegister -> MajorLogin
 *   -> API game (Protobuf + AES-128-CBC lewat HTTPS).
 *
 * Protokol & implementasi transport memakai package @wyzro/freefire-apis (GPL-3.0);
 * modul ini membungkusnya jadi API sederhana yang mirip mlbb.mjs.
 */

export class FreeFireError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'FreeFireError';
    this.code = details.code;
    this.status = details.status;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class FreeFireSession {
  constructor(api, credentials, options = {}) {
    this.api = api;
    this.credentials = credentials;
    this.options = options;
    this.region = (credentials.region || options.region || 'ID').toUpperCase();
    this.accountId = api.session.accountId;
    this.serverUrl = api.session.serverUrl;
    this.openId = api.session.openId;
  }
  close() {
    this.api = null;
  }
}

/** Info versi/OB terbaru yang dipakai server Free Fire (live discovery). */
export const getVersionInfo = async (obVersion) => fetchVersionInfo(obVersion || null);

/**
 * Daftarkan akun guest Free Fire baru dan pastikan bisa login.
 * @param {string} region kode region, mis. 'ID', 'SG', 'IND', 'BR', 'US'
 * @param {{ registerRetries?: number }} options
 */
export const registerGuest = async (region = 'ID', options = {}) => {
  const reg = String(region || 'ID').toUpperCase();
  const attempts = Math.max(1, options.registerRetries ?? 3);
  let lastError = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const api = new FreeFireAPI(null);
      api.region = reg;
      const cred = await api.register(reg, options.nickname ?? null, options.obVersion);
      // Verifikasi bahwa akun benar-benar bisa dipakai MajorLogin.
      const verify = new FreeFireAPI(null);
      verify.region = reg;
      await verify.login(String(cred.uid), cred.passwordHash, options.obVersion);
      return {
        ...cred,
        region: reg,
        accountId: verify.session.accountId,
        serverUrl: verify.session.serverUrl,
      };
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) await sleep((options.retryDelay ?? 1500) * (attempt + 1));
    }
  }
  throw new FreeFireError(`guest registration failed: ${lastError?.message || 'unknown error'}`);
};

/**
 * Buka sesi guest.
 *
 * @param {object} options
 * @param {string} [options.region='ID']
 * @param {string|number} [options.uid]          kalau sudah punya akun guest
 * @param {string} [options.passwordHash]        SHA256(password) hex uppercase
 * @param {string} [options.password]            alternatif: raw password
 * @param {string} [options.credentialsPath]     file JSON untuk simpan/muat kredensial guest
 * @param {boolean} [options.register=true]      izinkan registrasi guest baru kalau belum ada kredensial
 * @param {number} [options.loginRetries=3]
 */
export const guestLogin = async (options = {}) => {
  const region = String(options.region || 'ID').toUpperCase();
  const attempts = Math.max(1, options.loginRetries ?? 4);
  let lastError = null;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      let cred = null;
      if (options.uid && (options.passwordHash || options.password)) {
        cred = {
          uid: String(options.uid),
          passwordHash: String(options.passwordHash || options.password),
          region: options.region ? region : (options.credentialsRegion || region),
        };
      } else if (options.credentialsPath && fs.existsSync(options.credentialsPath)) {
        cred = JSON.parse(fs.readFileSync(options.credentialsPath, 'utf8'));
        if (!cred.region) cred.region = region;
      }
      if (!cred) {
        if (options.register === false) throw new FreeFireError('no guest credentials available');
        cred = await registerGuest(region, options);
        if (options.credentialsPath) {
          fs.writeFileSync(options.credentialsPath, JSON.stringify({
            uid: cred.uid,
            password: cred.password,
            passwordHash: cred.passwordHash,
            region: cred.region,
            nickname: cred.nickname,
            accountId: cred.accountId,
            serverUrl: cred.serverUrl,
          }, null, 2));
        }
      }

      const api = new FreeFireAPI(null);
      api.region = String(cred.region || region).toUpperCase();
      await api.login(String(cred.uid), String(cred.passwordHash || cred.password), options.obVersion);
      return new FreeFireSession(api, cred, options);
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) {
        const base = options.loginRetryDelay ?? 3000;
        const extra = /429/.test(String(error?.message)) ? base : 0;
        await sleep(base * (attempt + 1) + extra);
      }
    }
  }
  throw new FreeFireError(`guest login failed: ${lastError?.message || 'unknown error'}`);
};

export const closeSession = (session) => {
  if (session && typeof session.close === 'function') session.close();
};

const requireSession = (session) => {
  if (!(session instanceof FreeFireSession)) throw new FreeFireError('pass a session from guestLogin()');
  return session;
};

/** Profil lengkap player (PlayerPersonalShow) berdasarkan UID. */
export const gameProfile = async (session, uid) => {
  const s = requireSession(session);
  return s.api.getPlayerProfile(String(uid), s.options.obVersion);
};

/** Statistik pemain: mode 'br' (Battle Royale) atau 'cs' (Clash Squad), matchType 'career' | 'normal' | 'ranked'. */
export const gameStats = async (session, uid, mode = 'br', matchType = 'career') => {
  const s = requireSession(session);
  return s.api.getPlayerStats(String(uid), mode, matchType, s.options.obVersion);
};

/** Cari akun berdasarkan nickname (minimal 3 karakter). */
export const searchAccount = async (session, keyword) => {
  const s = requireSession(session);
  return s.api.searchAccount(String(keyword), s.options.obVersion);
};

/** Item / outfit yang dipakai player (diturunkan dari profil). */
export const gameItems = async (session, uid) => {
  const s = requireSession(session);
  return s.api.getPlayerItems(String(uid), s.options.obVersion);
};

const withSession = async (options, task) => {
  if (options.session) return task(requireSession(options.session));
  const session = await guestLogin(options);
  try {
    return await task(session);
  } finally {
    closeSession(session);
  }
};

/** guestLogin + gameProfile untuk satu UID. */
export const playerProfile = async (uid, options = {}) => withSession(options, (session) => gameProfile(session, uid));

/** guestLogin + gameStats untuk satu UID. */
export const playerStats = async (uid, options = {}) => withSession(options, (session) => gameStats(session, uid, options.mode ?? 'br', options.matchType ?? 'career'));

/** Profil + statistik BR + statistik CS sekaligus. */
export const fullStats = async (uid, options = {}) => withSession(options, async (session) => {
  const profile = await gameProfile(session, uid);
  const br = await gameStats(session, uid, 'br', options.matchType ?? 'career');
  const cs = await gameStats(session, uid, 'cs', options.matchType ?? 'career');
  return { profile, stats: { br, cs } };
});

/** Ambil profil + statistik; error per bagian dikembalikan di `errors`. */
export const stalk = async (uid, options = {}) => {
  const result = {
    uid: String(uid),
    profile: null,
    stats: { br: null, cs: null },
    errors: {},
  };
  const capture = async (key, task) => {
    try {
      const value = await task();
      if (key === 'profile') result.profile = value;
      else result.stats[key] = value;
    } catch (error) {
      result.errors[key] = error.message;
    }
  };
  if (options.session) {
    const session = requireSession(options.session);
    await capture('profile', () => gameProfile(session, uid));
    await capture('br', () => gameStats(session, uid, 'br', options.matchType ?? 'career'));
    await capture('cs', () => gameStats(session, uid, 'cs', options.matchType ?? 'career'));
    return result;
  }
  let session = null;
  try {
    session = await guestLogin(options);
    await capture('profile', () => gameProfile(session, uid));
    await capture('br', () => gameStats(session, uid, 'br', options.matchType ?? 'career'));
    await capture('cs', () => gameStats(session, uid, 'cs', options.matchType ?? 'career'));
  } catch (error) {
    for (const key of ['profile', 'br', 'cs']) {
      if (!result.errors[key]) result.errors[key] = error.message;
    }
  } finally {
    if (session) closeSession(session);
  }
  return result;
};

export default {
  FreeFireError,
  FreeFireSession,
  getVersionInfo,
  registerGuest,
  guestLogin,
  closeSession,
  gameProfile,
  gameStats,
  searchAccount,
  gameItems,
  playerProfile,
  playerStats,
  fullStats,
  stalk,
};
