import crypto from 'node:crypto';

import { CONFIG, normalizeObVersion } from './config.mjs';
import { FreeFireError } from './errors.mjs';
import { decodeMessage, encodeFields, parseFields } from './protobuf.mjs';
import { SCHEMAS } from './schema.mjs';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const LANG_BY_REGION = {
  IND: 'hi',
  SG: 'en',
  US: 'en',
  NA: 'en',
  BR: 'pt',
  RU: 'ru',
  CIS: 'ru',
  TH: 'th',
  VN: 'vi',
  TW: 'zh',
  ME: 'ar',
  BD: 'bn',
  ID: 'id',
  PK: 'ur',
};

const MATCH_MODES = {
  br: { CAREER: 0, NORMAL: 1, RANKED: 2 },
  cs: { CAREER: 0, NORMAL: 1, RANKED: 6 },
};

function printableBody(buffer) {
  return buffer
    .toString('utf8')
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}

async function request(url, { method = 'POST', headers = {}, body, timeout = 30000 } = {}) {
  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(timeout),
    });
  } catch (error) {
    throw new FreeFireError(`request failed: ${error.message}`, { code: 'NETWORK' });
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  if (!response.ok) {
    const snippet = printableBody(buffer);
    throw new FreeFireError(`HTTP ${response.status}${snippet ? `: ${snippet}` : ''}`, {
      status: response.status,
      code: response.status === 429 ? 'RATE_LIMITED' : 'HTTP_ERROR',
    });
  }
  return { status: response.status, headers: response.headers, buffer };
}

// ---------------------------------------------------------------------------
// Crypto / headers
// ---------------------------------------------------------------------------

export function encryptPayload(plain) {
  const cipher = crypto.createCipheriv(
    'aes-128-cbc',
    Buffer.from(CONFIG.aesKey, 'binary'),
    Buffer.from(CONFIG.aesIv, 'binary'),
  );
  return Buffer.concat([cipher.update(plain), cipher.final()]);
}

export function getCommonHeaders(releaseVersion = CONFIG.releaseVersion) {
  return {
    'User-Agent': CONFIG.userAgentUnity,
    Connection: 'Keep-Alive',
    'Accept-Encoding': 'deflate, gzip',
    'X-Unity-Version': CONFIG.unityVersion,
    'X-GA': CONFIG.xGa,
    ReleaseVersion: normalizeObVersion(releaseVersion) || CONFIG.releaseVersion,
    'X-GA-SV': String(Math.floor(Date.now() / 1000)),
    'Content-Type': 'application/x-www-form-urlencoded',
  };
}

function garenaHeaders(extra = {}) {
  return {
    'User-Agent': CONFIG.userAgentGarena,
    Connection: 'Keep-Alive',
    'Accept-Encoding': 'gzip',
    ...extra,
  };
}

function xorOpenId(openId) {
  const mask = [0, 0, 0, 2, 0, 1, 7, 0, 0, 0, 0, 0, 2, 0, 1, 7, 0, 0, 0, 0, 0, 2, 0, 1, 7, 0, 0, 0, 0, 0, 2, 0];
  const bytes = Buffer.from(openId, 'utf8');
  const result = Buffer.alloc(bytes.length);
  for (let i = 0; i < bytes.length; i += 1) {
    result[i] = bytes[i] ^ mask[i % mask.length] ^ 48;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Version discovery
// ---------------------------------------------------------------------------

let versionCache = null;
const VERSION_CACHE_TTL_MS = 10 * 60 * 1000;

function fallbackVersionInfo(obVersionOverride) {
  return {
    clientVersion: CONFIG.clientVersion,
    clientVersionCode: CONFIG.clientVersionCode,
    releaseVersion: normalizeObVersion(obVersionOverride) || CONFIG.releaseVersion,
    majorLoginUrl: CONFIG.endpoints.fallbackMajorLogin,
  };
}

function isAllowedLoginHost(hostname) {
  const host = hostname.toLowerCase();
  return CONFIG.allowedLoginHostSuffixes.some((suffix) => host.endsWith(suffix));
}

export async function getVersionInfo(obVersionOverride) {
  const override = normalizeObVersion(obVersionOverride);
  if (versionCache && Date.now() - versionCache.fetchedAt < VERSION_CACHE_TTL_MS) {
    return override ? { ...versionCache.info, releaseVersion: override } : versionCache.info;
  }

  const params = new URLSearchParams({
    version: CONFIG.clientVersion,
    lang: 'en',
    device: 'android',
    channel: '3rd_party',
    appstore: 'thirdparty',
    region: 'DEFAULT',
    release_version: CONFIG.releaseVersion,
    whitelist_version: '1.8.1',
    whitelist_sp_version: '1.0.0',
    device_name: 'vivo V2238',
    device_CPU: 'ARM64 FP ASIMD AES',
    device_GPU: 'Mali-G610',
    device_mem: '5460',
  });

  for (const url of CONFIG.versionUrls) {
    try {
      const { buffer } = await request(`${url}?${params}`, {
        method: 'GET',
        headers: {
          'User-Agent': CONFIG.userAgentUnity,
          Accept: '*/*',
          'Accept-Encoding': 'deflate, gzip',
          'X-GA-SV': String(Math.floor(Date.now() / 1000)),
          'X-Unity-Version': CONFIG.unityVersion,
        },
        timeout: 15000,
      });
      const info = JSON.parse(buffer.toString('utf8'));
      const serverUrl = String(info.server_url || '').replace(/\/+$/, '');
      if (!serverUrl) continue;
      const parsed = new URL(serverUrl);
      if (parsed.protocol !== 'https:' || !isAllowedLoginHost(parsed.hostname)) continue;

      const result = {
        clientVersion: String(info.remote_version || CONFIG.clientVersion),
        clientVersionCode: String(info.client_version_code || info.version_code || CONFIG.clientVersionCode),
        releaseVersion: override || String(info.latest_release_version || CONFIG.releaseVersion),
        majorLoginUrl: `${serverUrl}/MajorLogin`,
      };
      versionCache = { info: result, fetchedAt: Date.now() };
      return result;
    } catch {
      // Try the next official version host.
    }
  }

  return fallbackVersionInfo(override);
}

// ---------------------------------------------------------------------------
// Garena guest auth
// ---------------------------------------------------------------------------

export async function getGarenaAccessToken(uid, password) {
  const params = new URLSearchParams({
    uid: String(uid),
    password: String(password),
    response_type: 'token',
    client_type: '2',
    client_secret: CONFIG.clientSecret,
    client_id: CONFIG.clientId,
  });
  const { buffer } = await request(CONFIG.endpoints.garenaToken, {
    headers: garenaHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' }),
    body: params.toString(),
  });
  let data;
  try {
    data = JSON.parse(buffer.toString('utf8'));
  } catch {
    throw new FreeFireError('Garena authentication failed: invalid JSON response', { code: 'GARENA_AUTH_FAILED' });
  }
  if (!data?.access_token || !data?.open_id) {
    throw new FreeFireError('Garena authentication failed: missing access_token/open_id', { code: 'GARENA_AUTH_FAILED' });
  }
  return { accessToken: data.access_token, openId: data.open_id };
}

export async function guestRegister(passwordHash) {
  const body = JSON.stringify({
    client_id: Number(CONFIG.clientId),
    client_type: 2,
    source: 2,
    app_id: Number(CONFIG.clientId),
    password: passwordHash,
  });
  const signature = crypto.createHmac('sha256', CONFIG.clientSecret).update(body).digest('hex');
  const { buffer } = await request(CONFIG.endpoints.guestRegister, {
    headers: garenaHeaders({
      Authorization: `Signature ${signature}`,
      'Content-Type': 'application/json',
    }),
    body,
  });
  let data;
  try {
    data = JSON.parse(buffer.toString('utf8'));
  } catch {
    throw new FreeFireError('Guest register failed: invalid JSON response', { code: 'GUEST_REGISTER_FAILED' });
  }
  const uid = data?.data?.uid;
  if (uid === undefined || uid === null) {
    throw new FreeFireError('Guest register failed: no uid in response', { code: 'GUEST_REGISTER_FAILED' });
  }
  return String(uid);
}

// ---------------------------------------------------------------------------
// MajorRegister / MajorLogin
// ---------------------------------------------------------------------------

function buildMajorRegisterFields(nickname, accessToken, openId, region, version) {
  return {
    1: nickname,
    2: accessToken,
    3: openId,
    5: 102000007,
    6: 4,
    7: 1,
    13: 1,
    14: xorOpenId(openId),
    15: LANG_BY_REGION[String(region).toUpperCase()] || 'en',
    16: 2,
    20: version.clientVersion,
    21: 1,
    22: crypto.randomBytes(673),
  };
}

export async function majorRegister(nickname, accessToken, openId, region, obVersion) {
  const version = await getVersionInfo(obVersion);
  const fields = buildMajorRegisterFields(nickname, accessToken, openId, region, version);
  const encryptedBody = encryptPayload(encodeFields(fields));
  const registerUrl = version.majorLoginUrl.replace(/\/MajorLogin$/, '/MajorRegister');
  const headers = {
    ...getCommonHeaders(version.releaseVersion),
    Accept: '*/*',
    Authorization: 'Bearer',
  };
  try {
    const { buffer } = await request(registerUrl, { headers, body: encryptedBody });
    const fields = parseFields(buffer);
    const value = (n) => fields.get(n)?.[0]?.value;
    const asString = (n) => {
      const entry = fields.get(n)?.[0];
      return entry && Buffer.isBuffer(entry.value) ? entry.value.toString('utf8') : '';
    };
    // MajorRegisterRes: account_id=1, first_game_open=2, br_tutorial_open=3,
    // cs_tutorial_open=4, basic_guide_open=6, is_nickname_success=7, nickname=8.
    return {
      accountId: value(1) !== undefined ? String(value(1)) : '',
      firstGameOpen: Boolean(value(2)),
      brTutorialOpen: Boolean(value(3)),
      csTutorialOpen: Boolean(value(4)),
      isNicknameSuccess: Boolean(value(7)),
      nickname: asString(8),
    };
  } catch (error) {
    throw new FreeFireError(`Major registration failed: ${error.message}`, {
      status: error.status,
      code: 'MAJOR_REGISTER_FAILED',
    });
  }
}

function buildMajorLoginFields(openId, accessToken, region, version) {
  return {
    3: new Date().toISOString().slice(0, 19).replace('T', ' '),
    4: 'free fire',
    5: 1,
    7: version.clientVersion,
    8: 'Android OS 13 / API-33 (TP1A.220624.014_MOD1/eng.compil.20241021.172233)',
    9: 'Handheld',
    10: '45412',
    11: 'WIFI',
    12: 1280,
    13: 720,
    14: '360',
    15: 'ARM64 FP ASIMD AES | 2256 | 8',
    16: 5459,
    17: 'Mali-G610',
    18: 'OpenGL ES 3.2 v1.g18p0-01eac0.cd571ae59e7ea544df5464df2f921592',
    19: `Google|${crypto.randomUUID()}`,
    20: '162.128.225.202',
    21: 'en',
    22: openId,
    23: '4',
    24: 'Handheld',
    25: 'vivo V2238',
    26: region || 'SG',
    29: accessToken,
    30: 1,
    41: '45412',
    42: 'WIFI',
    57: '1ac4b80ecf0478a44203bf8fac6120f5',
    60: 28294,
    61: 23330,
    62: 2268,
    64: 23458,
    65: 28294,
    66: 23458,
    67: 28294,
    70: 4,
    73: 1,
    74: '/data/app/~~WdrRGrSpLpM8bAOBWGlNbA==/com.dts.freefireth-6xEWJNa-_NAixi-6sdVZ4Q==/lib/arm64',
    76: 1,
    77: '5c88d87289ac28a96ef28de08b51e00c|/data/app/~~WdrRGrSpLpM8bAOBWGlNbA==/com.dts.freefireth-6xEWJNa-_NAixi-6sdVZ4Q==/base.apk',
    78: 6,
    79: 2,
    81: '64',
    83: version.clientVersionCode,
    85: 3,
    86: 'OpenGLES2',
    87: 8191,
    88: 4,
    92: 10247,
    93: '3rd_party',
    94: CONFIG.loginSecureToken,
    95: 2e6,
    96: '{"cur_rate":[30,45,60],"support_etc2":false}',
    97: 1,
    98: 1,
    99: '4',
    100: '4',
    104: 54817,
    105: 1,
    106: 'https://dl.cdn.freefiremobile.com/live/ABHotUpdates/|https://dl-core.cdn.freefiremobile.com/live/ABHotUpdates/|6a424c8e961f5b2ca2bb70259b5a2685',
    107: '1.4ef81b4991eb0446',
  };
}

function parseMajorLoginResponse(body) {
  for (const offset of [64, 0, 8, 16, 32, 48]) {
    if (body.length <= offset) continue;
    let fields;
    try {
      fields = parseFields(body.subarray(offset));
    } catch {
      continue;
    }
    const tokenEntry = fields.get(8)?.[0];
    const token = tokenEntry && Buffer.isBuffer(tokenEntry.value) ? tokenEntry.value.toString('utf8') : '';
    if (token.startsWith('eyJ')) {
      const asString = (number) => {
        const entry = fields.get(number)?.[0];
        return entry && Buffer.isBuffer(entry.value) ? entry.value.toString('utf8') : '';
      };
      const accountEntry = fields.get(1)?.[0];
      return {
        token,
        serverUrl: asString(10),
        accountId: accountEntry ? accountEntry.value.toString() : '',
        region: asString(2),
      };
    }

    const blacklistEntry = fields.get(13)?.[0];
    if (blacklistEntry && Buffer.isBuffer(blacklistEntry.value)) {
      let reason = 'unknown reason';
      try {
        const nested = parseFields(blacklistEntry.value);
        const reasonEntry = nested.get(4)?.[0] || nested.get(1)?.[0];
        if (reasonEntry) {
          reason = Buffer.isBuffer(reasonEntry.value)
            ? reasonEntry.value.toString('utf8')
            : String(reasonEntry.value);
        }
      } catch {
        // Keep generic reason.
      }
      throw new FreeFireError(`Account banned: ${reason}`, { code: 'BANNED' });
    }
  }
  throw new FreeFireError('Major login failed: no token in response', { code: 'NO_TOKEN' });
}

export async function majorLogin({ openId, accessToken, region, obVersion }) {
  const version = await getVersionInfo(obVersion);
  const encryptedBody = encryptPayload(
    encodeFields(buildMajorLoginFields(openId, accessToken, region, version)),
  );
  const headers = {
    ...getCommonHeaders(version.releaseVersion),
    Accept: '*/*',
    Authorization: 'Bearer',
  };

  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { buffer } = await request(version.majorLoginUrl, { headers, body: encryptedBody });
      return parseMajorLoginResponse(buffer);
    } catch (error) {
      if (error.code === 'BANNED') throw error;
      lastError = error;
      if (attempt === 0 && error.status && [404, 502, 503, 504].includes(error.status)) {
        await sleep(1000);
        continue;
      }
      break;
    }
  }
  throw new FreeFireError(`Major login failed: ${lastError?.message || 'unknown error'}`, {
    status: lastError?.status,
    code: lastError?.code || 'MAJOR_LOGIN_FAILED',
  });
}

// ---------------------------------------------------------------------------
// Account register / login
// ---------------------------------------------------------------------------

export async function registerGuestAccount(region = 'ID', nickname = null, obVersion) {
  const reg = String(region || 'ID').toUpperCase();
  const password = String(Math.floor(Math.random() * 9e9) + 1e9);
  const passwordHash = crypto.createHash('sha256').update(password).digest('hex').toUpperCase();
  const uid = await guestRegister(passwordHash);
  const garena = await getGarenaAccessToken(uid, passwordHash);
  const autoNickname = nickname || `senos${Math.floor(Math.random() * 9999) + 1}`;
  const registered = await majorRegister(autoNickname, garena.accessToken, garena.openId, reg, obVersion);
  return {
    uid,
    password,
    passwordHash,
    region: reg,
    nickname: registered.nickname || autoNickname,
    registerAccountId: registered.accountId,
    firstGameOpen: registered.firstGameOpen,
    isNicknameSuccess: registered.isNicknameSuccess,
  };
}

export async function loginAccount(uid, passwordHash, region = 'ID', obVersion) {
  const reg = String(region || 'ID').toUpperCase();
  const { accessToken, openId } = await getGarenaAccessToken(uid, passwordHash);
  const data = await majorLogin({ openId, accessToken, region: reg, obVersion });
  return {
    token: data.token,
    serverUrl: data.serverUrl,
    openId,
    accountId: data.accountId,
    region: data.region || reg,
  };
}

// ---------------------------------------------------------------------------
// In-game API (Protobuf request encrypted with AES-128-CBC, response plain protobuf)
// ---------------------------------------------------------------------------

function toUid(uid) {
  const text = String(uid);
  if (!/^\d+$/.test(text)) throw new FreeFireError('uid must be numeric', { code: 'INVALID_UID' });
  return BigInt(text);
}

function requireSession(session) {
  if (!session || !session.token || !session.serverUrl) {
    throw new FreeFireError('invalid session: missing token/serverUrl', { code: 'INVALID_SESSION' });
  }
}

async function apiPost(session, path, fields, schema, obVersion) {
  requireSession(session);
  const version = await getVersionInfo(obVersion);
  const body = encryptPayload(encodeFields(fields));
  const url = `${String(session.serverUrl).replace(/\/+$/, '')}${path}`;
  const headers = {
    ...getCommonHeaders(version.releaseVersion),
    Authorization: `Bearer ${session.token}`,
  };
  let response;
  try {
    response = await request(url, { headers, body });
  } catch (error) {
    throw new FreeFireError(`${path} failed: ${error.message}`, {
      status: error.status,
      code: error.code,
    });
  }
  try {
    return decodeMessage(response.buffer, schema);
  } catch (error) {
    throw new FreeFireError(`${path} decode failed: ${error.message}`, { code: 'DECODE_FAILED' });
  }
}

export async function getPlayerProfile(session, uid, obVersion) {
  const accountId = toUid(uid);
  return apiPost(
    session,
    '/GetPlayerPersonalShow',
    [
      [1, accountId],
      [2, 7], // CallSignSrcType.PersonalShowView
      [3, true], // needGalleryInfo
    ],
    SCHEMAS.PlayerPersonalShow,
    obVersion,
  );
}

export async function getPlayerStats(session, uid, mode = 'br', matchType = 'career', obVersion) {
  const accountId = toUid(uid);
  const modeKey = String(mode).toLowerCase();
  const typeKey = String(matchType).toUpperCase();
  const modeMap = MATCH_MODES[modeKey];
  if (!modeMap) throw new FreeFireError("mode must be 'br' or 'cs'", { code: 'INVALID_MODE' });
  const matchMode = modeMap[typeKey] !== undefined ? modeMap[typeKey] : 0;

  if (modeKey === 'br') {
    return apiPost(
      session,
      '/GetPlayerStats',
      [
        [1, accountId],
        [2, matchMode],
      ],
      SCHEMAS.PlayerStats,
      obVersion,
    );
  }

  return apiPost(
    session,
    '/GetPlayerTCStats',
    [
      [1, accountId],
      [3, 15], // gamemode
      [4, matchMode],
    ],
    SCHEMAS.PlayerCSStats,
    obVersion,
  );
}

export async function searchAccount(session, keyword, obVersion) {
  const text = String(keyword ?? '');
  if (text.length < 3) {
    throw new FreeFireError('Search keyword must be at least 3 characters long.', { code: 'INVALID_KEYWORD' });
  }
  const result = await apiPost(
    session,
    '/FuzzySearchAccountByName',
    [[1, text]],
    SCHEMAS.SearchAccountByName,
    obVersion,
  );
  return result.infos || [];
}

/**
 * Kirim satu like ke profil player.
 * Payload: protobuf field 1 = target UID, field 2 = region, lalu AES-128-CBC.
 */
export async function likeProfile(session, targetUid, region = 'ID', obVersion) {
  requireSession(session);
  const target = String(targetUid ?? '');
  if (!/^\d+$/.test(target)) throw new FreeFireError('target uid must be numeric', { code: 'INVALID_UID' });
  const version = await getVersionInfo(obVersion);
  const body = encryptPayload(encodeFields([
    [1, BigInt(target)], // CSLikeProfileReq.target_id: uint64
    [2, String(region || 'ID').toUpperCase()],
  ]));
  const url = `${String(session.serverUrl).replace(/\/+$/, '')}/LikeProfile`;
  const headers = {
    ...getCommonHeaders(version.releaseVersion),
    Authorization: `Bearer ${session.token}`,
    'Content-Type': 'application/octet-stream',
  };
  try {
    const response = await request(url, { headers, body });
    return { success: true, status: response.status };
  } catch (error) {
    throw new FreeFireError(`/LikeProfile failed: ${error.message}`, {
      status: error.status,
      code: error.code,
    });
  }
}

/**
 * Cari clan/guild berdasarkan nama (minimal 3 karakter).
 * Endpoint: POST /FuzzySearchClanByName dengan CSClanNameReq { clan_name = 1 }.
 */
export async function searchClan(session, keyword, obVersion) {
  const text = String(keyword ?? '');
  if (text.length < 3) {
    throw new FreeFireError('Search keyword must be at least 3 characters long.', { code: 'INVALID_KEYWORD' });
  }
  const result = await apiPost(
    session,
    '/FuzzySearchClanByName',
    [[1, text]],
    SCHEMAS.ClanSearch,
    obVersion,
  );
  return result.infos || [];
}

/** Info clan/guild: POST /GetClanInfoByClanID dengan CSClanIDReq { clan_id = 1 }. */
export async function getClanInfo(session, clanId, obVersion) {
  return apiPost(
    session,
    '/GetClanInfoByClanID',
    [[1, toUid(clanId)]],
    SCHEMAS.ClanInfo,
    obVersion,
  );
}

/**
 * Ajukan permintaan join clan: POST /RequestJoinClan dengan
 * CSJoinClanReq { clan_id = 1, application_type = 0 }.
 *
 * Sukses = HTTP 200 body kosong (permintaan masuk antrean, belum jadi member).
 * Error domain yang umum: BR_CLAN_SAME_CLAN_REQUEST (sudah ada permintaan aktif),
 * BR_CLAN_TOO_MANY_UNDEALT_REQUESTS (hanya satu permintaan yang boleh menggantung).
 */
export async function requestJoinClan(session, clanId, applicationType = 0, obVersion) {
  requireSession(session);
  const id = toUid(clanId);
  const version = await getVersionInfo(obVersion);
  const body = encryptPayload(encodeFields([
    [1, id],
    [2, applicationType],
  ]));
  const url = `${String(session.serverUrl).replace(/\/+$/, '')}/RequestJoinClan`;
  const headers = {
    ...getCommonHeaders(version.releaseVersion),
    Authorization: `Bearer ${session.token}`,
    'Content-Type': 'application/octet-stream',
  };
  try {
    const response = await request(url, { headers, body });
    return { success: true, status: response.status };
  } catch (error) {
    throw new FreeFireError(`/RequestJoinClan failed: ${error.message}`, {
      status: error.status,
      code: error.code,
    });
  }
}

/**
 * Inisialisasi player in-game: POST /GetLoginData dengan body kosong.
 *
 * Setelah MajorLogin, akun guest belum punya record player
 * (GetAccountInfoByAccountID -> BR_ACCOUNT_NOT_FOUND). Panggilan ini membuat
 * record-nya: profil, level, dan region jadi ada, dan GetPlayerPersonalShow
 * untuk account id sendiri berhasil.
 */
export async function initPlayer(session, obVersion) {
  requireSession(session);
  const version = await getVersionInfo(obVersion);
  const url = `${String(session.serverUrl).replace(/\/+$/, '')}/GetLoginData`;
  const headers = {
    ...getCommonHeaders(version.releaseVersion),
    Authorization: `Bearer ${session.token}`,
    'Content-Type': 'application/octet-stream',
  };
  try {
    const response = await request(url, { headers, body: encryptPayload(Buffer.alloc(0)) });
    return { success: true, status: response.status, bytes: response.buffer.length };
  } catch (error) {
    throw new FreeFireError(`/GetLoginData failed: ${error.message}`, {
      status: error.status,
      code: error.code,
    });
  }
}

/**
 * Daftar account id teman: POST /GetFriendIDs (body kosong) →
 * AccountIDSlice { repeated uint64 account_ids = 1 }.
 */
export async function friendIds(session, obVersion) {
  const result = await apiPost(session, '/GetFriendIDs', [], SCHEMAS.FriendIDs, obVersion);
  return (result.account_ids || []).map((id) => String(id));
}

/**
 * Kirim permintaan pertemanan: POST /RequestAddingFriend dengan
 * CSFriendReq { adder = 1, addee = 2, add_from = 3, friend_tag = 4 }.
 *
 * `adder` adalah account id pengirim (dari session), `addee` target.
 */
export async function addFriend(session, adderId, targetUid, options = {}, obVersion) {
  requireSession(session);
  const adder = toUid(adderId);
  const addee = toUid(targetUid);
  const version = await getVersionInfo(obVersion);
  const body = encryptPayload(encodeFields([
    [1, adder],
    [2, addee],
    [3, options.addFrom ?? 1],
    [4, options.friendTag ?? 0],
  ]));
  const url = `${String(session.serverUrl).replace(/\/+$/, '')}/RequestAddingFriend`;
  const headers = {
    ...getCommonHeaders(version.releaseVersion),
    Authorization: `Bearer ${session.token}`,
    'Content-Type': 'application/octet-stream',
  };
  try {
    const response = await request(url, { headers, body });
    return { success: true, status: response.status };
  } catch (error) {
    throw new FreeFireError(`/RequestAddingFriend failed: ${error.message}`, {
      status: error.status,
      code: error.code,
    });
  }
}

/**
 * Terima permintaan pertemanan: POST /ConfirmFriendRequest dengan
 * CSFriendReq { adder = 1, addee = 2 } (adder = pengirim, addee = diri sendiri).
 */
export async function confirmFriend(session, adderId, addeeId, obVersion) {
  requireSession(session);
  const adder = toUid(adderId);
  const addee = toUid(addeeId);
  const version = await getVersionInfo(obVersion);
  const body = encryptPayload(encodeFields([[1, adder], [2, addee]]));
  const url = `${String(session.serverUrl).replace(/\/+$/, '')}/ConfirmFriendRequest`;
  const headers = {
    ...getCommonHeaders(version.releaseVersion),
    Authorization: `Bearer ${session.token}`,
    'Content-Type': 'application/octet-stream',
  };
  try {
    const response = await request(url, { headers, body });
    return { success: true, status: response.status };
  } catch (error) {
    throw new FreeFireError(`/ConfirmFriendRequest failed: ${error.message}`, {
      status: error.status,
      code: error.code,
    });
  }
}
