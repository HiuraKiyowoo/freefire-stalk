import m from './freefire.mjs';

// Usage: node test.mjs [uid] [credPath]
const target = process.argv[2] || '2163976973';
const credPath = process.argv[3] || new URL('./.freefire-guest.json', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;

const step = async (name, fn, delay = 800) => {
  await sleep(delay);
  const t = Date.now();
  try {
    const r = await fn();
    console.log('OK  ', name.padEnd(14), `${Date.now() - t}ms`, JSON.stringify(r).slice(0, 220));
  } catch (e) {
    failed += 1;
    console.log('FAIL', name.padEnd(14), `${Date.now() - t}ms`, `${e.name}: ${e.message}`);
  }
};

await step('getVersionInfo', async () => {
  const v = await m.getVersionInfo();
  return { clientVersion: v.clientVersion, releaseVersion: v.releaseVersion, majorLoginUrl: v.majorLoginUrl };
}, 0);

let session = null;
await step('guestLogin', async () => {
  session = await m.guestLogin({ region: 'ID', credentialsPath: credPath });
  return { uid: session.credentials.uid, region: session.region, accountId: session.accountId, serverUrl: session.serverUrl };
});

await step('gameProfile', async () => {
  const p = await m.gameProfile(session, target);
  return { uid: p.basicinfo.accountid, nickname: p.basicinfo.nickname, region: p.basicinfo.region, level: p.basicinfo.level, clan: p.clanbasicinfo?.clanname || '' };
});

await step('gameStats br', async () => {
  const st = await m.gameStats(session, target, 'br', 'career');
  return { solo: st.solostats?.gamesplayed, duo: st.duostats?.gamesplayed, quad: st.quadstats?.gamesplayed, wins: st.quadstats?.wins };
});

await step('gameStats cs', async () => {
  const st = await m.gameStats(session, target, 'cs', 'career');
  return { games: st.csstats?.gamesplayed, wins: st.csstats?.wins, kills: st.csstats?.kills };
});

await step('searchAccount', async () => {
  const res = await m.searchAccount(session, 'Fann');
  return { count: res.length, first: res[0] && { uid: res[0].accountid, nickname: res[0].nickname.trim(), level: res[0].level } };
});

await step('gameItems', async () => {
  const it = await m.gameItems(session, target);
  return { outfit: it.items.outfit.length, skills: it.items.skills.equipped.length, weapons: it.items.weapons.shown_skins, pet: it.items.pet?.name || null };
});

await step('playerProfile', async () => {
  const p = await m.playerProfile(target, { session });
  return { nickname: p.basicinfo.nickname, level: p.basicinfo.level };
});

await step('playerStats', async () => {
  const st = await m.playerStats(target, { session, mode: 'br', matchType: 'career' });
  return { quadGames: st.quadstats?.gamesplayed };
});

await step('fullStats', async () => {
  const r = await m.fullStats(target, { session });
  return { nickname: r.profile.basicinfo.nickname, brGames: r.stats.br.quadstats?.gamesplayed, csGames: r.stats.cs.csstats?.gamesplayed };
});

await step('stalk', async () => {
  const r = await m.stalk(target, { session });
  return { nickname: r.profile?.basicinfo?.nickname, br: r.stats.br?.quadstats?.gamesplayed, cs: r.stats.cs?.csstats?.gamesplayed, errors: r.errors };
});

await step('invalid input', async () => {
  const out = [];
  try { await m.gameProfile({}, target); } catch (e) { out.push('invalid-session=' + e.message); }
  try { await m.searchAccount(session, 'ab'); } catch (e) { out.push('short-keyword=' + e.message); }
  return out;
});

if (session) m.closeSession(session);
console.log(failed ? `\n${failed} test (s) gagal` : '\nSemua test lolos');
process.exit(failed ? 1 : 0);
