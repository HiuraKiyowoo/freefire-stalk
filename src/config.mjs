/**
 * Protocol constants for Free Fire OB56 (client 1.135.8).
 *
 * Some values rotate when Garena ships a new OB. Override them with env vars
 * without editing source:
 *   FF_RELEASE_VERSION, FF_CLIENT_VERSION, FF_CLIENT_VERSION_CODE,
 *   FF_AES_KEY, FF_AES_IV, FF_LOGIN_SECURE_TOKEN, FF_VERSION_URLS
 */

const env = process.env;

export const CONFIG = {
  releaseVersion: env.FF_RELEASE_VERSION || 'OB56',
  clientVersion: env.FF_CLIENT_VERSION || '1.135.8',
  clientVersionCode: env.FF_CLIENT_VERSION_CODE || '2019121503',

  aesKey: env.FF_AES_KEY || '4>!?DMF*4U+:T$.4',
  aesIv: env.FF_AES_IV || 'tru1*eN!tIC.b}j~',

  clientId: '100067',
  clientSecret: env.FF_GARENA_CLIENT_SECRET || '2ee44819e9b4598845141067b281621874d0d5d7af9d8f7e00c1e54715b7d1e3',
  loginSecureToken: env.FF_LOGIN_SECURE_TOKEN || 'KqsHTwiTohVhL9t8dpkxEb+jnDYS4XLx3F617IpTZGMdiHOry35g2vDq4qeKEYV2tvoXWzkaKK46MPd0Zxrs7OgDN9vPvi4c64TQffvaCBIFBMOH',

  versionUrls: (env.FF_VERSION_URLS || [
    'https://version.common.redflamenco.com/live/ver.php',
    'https://version.mocoindia.com/live/ver.php',
    'https://vnversion.ppmainecoonghj.com/live/ver.php',
  ].join(','))
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean),

  endpoints: {
    guestRegister: env.FF_GUEST_REGISTER_URL || 'https://100067.connect.garena.com/api/v2/oauth/guest:register',
    garenaToken: env.FF_GARENA_TOKEN_URL || 'https://ffmconnect.live.gop.garenanow.com/oauth/guest/token/grant',
    fallbackMajorLogin: env.FF_MAJOR_LOGIN_URL || 'https://loginbp.ppmainecoonghj.com/MajorLogin',
  },

  // Version discovery may point at a regional login host. Reject arbitrary hosts.
  allowedLoginHostSuffixes: [
    '.ppmainecoonghj.com',
    '.ggpolarbear.com',
    '.ggblueshark.com',
    '.freefiremobile.com',
    '.freefireind.in',
  ],

  userAgentUnity: 'UnityPlayer/2018.4.12f1 (UnityWebRequest/1.0, libcurl/8.5.0-DEV)',
  userAgentGarena: 'GarenaMSDK/4.0.19P9(A063 ;Android 13;en;IN;)',
  unityVersion: '2018.4.12f1',
  xGa: 'v1 1',
};

export function normalizeObVersion(input) {
  if (input === undefined || input === null) return null;
  const raw = String(input).trim();
  if (!raw) return null;
  const upper = raw.toUpperCase();
  const digits = upper.startsWith('OB') ? upper.slice(2) : upper;
  if (!/^\d+$/.test(digits)) return null;
  return `OB${digits}`;
}
