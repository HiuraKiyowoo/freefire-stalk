import fs from 'node:fs';

import { FreeFireError } from './src/errors.mjs';
import {
  getVersionInfo,
  registerGuestAccount,
  loginAccount,
  getPlayerProfile,
  getPlayerStats,
  searchAccount as requestSearchAccount,
  likeProfile as requestLikeProfile,
  searchClan as requestSearchClan,
  getClanInfo as requestClanInfo,
  requestJoinClan as requestJoinClan,
  initPlayer as requestInitPlayer,
  friendIds as requestFriendIds,
  addFriend as requestAddFriend,
  confirmFriend as requestConfirmFriend,
} from './src/protocol.mjs';

/**
 * freefire.mjs
 *
 * Self-contained Node.js module for Free Fire player data:
 *   guest register -> Garena OAuth guest token -> MajorRegister -> MajorLogin
 *   -> in-game API (AES-128-CBC Protobuf over HTTPS).
 *
 * No external Free Fire transport library. Only Node.js built-ins are used.
 */

export { FreeFireError, getVersionInfo };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class FreeFireSession {
  constructor(auth, credentials, options = {}) {
    this.credentials = credentials;
    this.options = options;
    this.region = String(credentials.region || auth.region || options.region || 'ID').toUpperCase();
    this.accountId = auth.accountId;
    this.serverUrl = auth.serverUrl;
    this.openId = auth.openId;
    this.token = auth.token;
  }

  close() {
    this.token = null;
    this.serverUrl = null;
  }
}

/**
 * Daftarkan akun guest Free Fire baru dan pastikan bisa login.
 * @param {string} region kode region, mis. 'ID', 'SG', 'IND', 'BR', 'US'
 * @param {{ nickname?: string, obVersion?: string, registerRetries?: number, retryDelay?: number }} options
 */
export const registerGuest = async (region = 'ID', options = {}) => {
  const reg = String(region || 'ID').toUpperCase();
  const verifyAttempts = Math.max(1, options.registerRetries ?? 3);
  const createAttempts = Math.max(1, options.createRetries ?? 2);
  let lastError = null;

  for (let create = 0; create < createAttempts; create += 1) {
    try {
      const cred = await registerGuestAccount(reg, options.nickname ?? null, options.obVersion);
      // MajorRegister kadang HTTP 200 tapi akun belum aktif. Tunggu lalu login ulang
      // dengan kredensial yang sama (jangan daftar akun baru tiap retry).
      for (let attempt = 0; attempt < verifyAttempts; attempt += 1) {
        try {
          const verify = await loginAccount(cred.uid, cred.passwordHash, reg, options.obVersion);
          return {
            ...cred,
            region: reg,
            accountId: verify.accountId,
            serverUrl: verify.serverUrl,
          };
        } catch (error) {
          lastError = error;
          if (attempt < verifyAttempts - 1) {
            await sleep((options.retryDelay ?? 1500) * (attempt + 1));
          }
        }
      }
    } catch (error) {
      lastError = error;
    }
    if (create < createAttempts - 1) await sleep((options.retryDelay ?? 1500) * 2);
  }

  throw new FreeFireError(`guest registration failed: ${lastError?.message || 'unknown error'}`, {
    status: lastError?.status,
    code: lastError?.code || 'REGISTER_FAILED',
  });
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
 * @param {number} [options.loginRetries=4]
 * @param {number} [options.loginRetryDelay=3000]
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
        if (options.register === false) throw new FreeFireError('no guest credentials available', { code: 'NO_CREDENTIALS' });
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

      const credRegion = String(cred.region || region).toUpperCase();
      const auth = await loginAccount(String(cred.uid), String(cred.passwordHash || cred.password), credRegion, options.obVersion);
      return new FreeFireSession(auth, cred, options);
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) {
        const base = options.loginRetryDelay ?? 3000;
        const extra = /429|RATE_LIMITED/.test(String(error?.message) + String(error?.code)) ? base : 0;
        await sleep(base * (attempt + 1) + extra);
      }
    }
  }
  throw new FreeFireError(`guest login failed: ${lastError?.message || 'unknown error'}`, {
    status: lastError?.status,
    code: lastError?.code || 'LOGIN_FAILED',
  });
};

export const closeSession = (session) => {
  if (session && typeof session.close === 'function') session.close();
};

const requireSession = (session) => {
  if (!(session instanceof FreeFireSession)) {
    throw new FreeFireError('pass a session from guestLogin()', { code: 'INVALID_SESSION' });
  }
  if (!session.token || !session.serverUrl) {
    throw new FreeFireError('session is closed', { code: 'SESSION_CLOSED' });
  }
  return session;
};

async function withReauth(session, task) {
  const run = () => {
    const s = requireSession(session);
    return task({ token: s.token, serverUrl: s.serverUrl });
  };
  try {
    return await run();
  } catch (error) {
    if (error?.status === 400 || error?.status === 401) {
      const auth = await loginAccount(
        String(session.credentials.uid),
        String(session.credentials.passwordHash || session.credentials.password),
        session.region,
        session.options.obVersion,
      );
      session.token = auth.token;
      session.serverUrl = auth.serverUrl;
      session.openId = auth.openId;
      session.accountId = auth.accountId;
      return run();
    }
    throw error;
  }
}

/** Profil lengkap player (PlayerPersonalShow) berdasarkan UID. */
export const gameProfile = async (session, uid) => {
  const s = requireSession(session);
  return withReauth(s, (auth) => getPlayerProfile(auth, uid, s.options.obVersion));
};

/** Statistik pemain: mode 'br' (Battle Royale) atau 'cs' (Clash Squad), matchType 'career' | 'normal' | 'ranked'. */
export const gameStats = async (session, uid, mode = 'br', matchType = 'career') => {
  const s = requireSession(session);
  return withReauth(s, (auth) => getPlayerStats(auth, uid, mode, matchType, s.options.obVersion));
};

/** Cari akun berdasarkan nickname (minimal 3 karakter). */
export const searchAccount = async (session, keyword) => {
  const s = requireSession(session);
  return withReauth(s, (auth) => requestSearchAccount(auth, keyword, s.options.obVersion));
};

/** Kirim satu like ke profil player. */
export const likeProfile = async (session, targetUid, options = {}) => {
  const s = requireSession(session);
  const region = String(options.region || s.region || 'ID').toUpperCase();
  return withReauth(s, (auth) => requestLikeProfile(auth, targetUid, region, s.options.obVersion));
};

/** Cari clan/guild berdasarkan nama (minimal 3 karakter). */
export const searchClan = async (session, keyword) => {
  const s = requireSession(session);
  return withReauth(s, (auth) => requestSearchClan(auth, keyword, s.options.obVersion));
};

/** Info clan/guild berdasarkan clan ID. */
export const clanInfo = async (session, clanId) => {
  const s = requireSession(session);
  return withReauth(s, (auth) => requestClanInfo(auth, clanId, s.options.obVersion));
};

/**
 * Ajukan join clan. Sukses = HTTP 200 kosong (permintaan menunggu approval leader),
 * bukan langsung jadi member.
 */
export const joinClan = async (session, clanId, options = {}) => {
  const s = requireSession(session);
  return withReauth(s, (auth) => requestJoinClan(auth, clanId, options.applicationType ?? 0, s.options.obVersion));
};

/**
 * Jadikan akun guest player in-game (POST /GetLoginData).
 * Setelah ini profil sendiri bisa dibaca dan fitur player lain terbuka.
 */
export const initPlayer = async (session) => {
  const s = requireSession(session);
  return withReauth(s, (auth) => requestInitPlayer(auth, s.options.obVersion));
};

/** Daftar account id teman. */
export const friendIds = async (session) => {
  const s = requireSession(session);
  return withReauth(s, (auth) => requestFriendIds(auth, s.options.obVersion));
};

/**
 * Kirim permintaan pertemanan ke target UID.
 * Catatan: akun guest belum punya identitas player in-game, server menolak
 * dengan BR_FRIEND_NOT_SAME_REGION.
 */
export const addFriend = async (session, targetUid, options = {}) => {
  const s = requireSession(session);
  return withReauth(s, (auth) => requestAddFriend(auth, s.accountId, targetUid, options, s.options.obVersion));
};

/** Terima permintaan pertemanan dari `adderUid` (addee = akun session ini). */
export const confirmFriend = async (session, adderUid) => {
  const s = requireSession(session);
  return withReauth(s, (auth) => requestConfirmFriend(auth, adderUid, s.accountId, s.options.obVersion));
};

/** Item/outfit yang dipakai player (ID mentah dari profil; tanpa database item eksternal). */
export const gameItems = async (session, uid) => {
  const profile = await gameProfile(session, uid);
  const basic = profile.basicinfo || {};
  const profileInfo = profile.profileinfo || {};
  const pet = profile.petinfo;
  return {
    basic_info: {
      accountid: basic.accountid || '',
      nickname: basic.nickname || '',
      level: basic.level || 0,
      region: basic.region || '',
      liked: basic.liked || 0,
      signature: profile.socialinfo?.signature || '',
    },
    items: {
      outfit: profileInfo.clothes || [],
      skills: { equipped: profileInfo.equipedskills || [] },
      weapons: { shown_skins: basic.weaponskinshows || [] },
      pet: pet && (pet.id || pet.skinid)
        ? {
          id: pet.id,
          name: pet.name || '',
          level: pet.level || 0,
          skinid: pet.skinid || 0,
          selected_skill: pet.selectedskillid || 0,
        }
        : null,
    },
  };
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
  likeProfile,
  searchClan,
  clanInfo,
  joinClan,
  initPlayer,
  friendIds,
  addFriend,
  confirmFriend,
  gameItems,
  playerProfile,
  playerStats,
  fullStats,
  stalk,
};
