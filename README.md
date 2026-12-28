# freefire-stalk

Ambil profil, statistik, hasil pencarian, dan item player **Free Fire** lewat API resmi game (Garena OAuth guest → MajorLogin → HTTPS API game dengan Protobuf + AES-128-CBC).

Diuji hidup pada **28 Desember 2026** dengan server Free Fire saat ini (**OB56**, client version `1.135.8`).

> Catatan: modul ini fokus ke data publik dalam game dan memakai akun guest baru. Gunakan dengan bijak dan sesuai ketentuan layanan Garena.

## Instalasi

Requirement: **Node.js >= 18** (diuji di Node 22.22.1).

```bash
npm install
```

## Pemakaian

### Cara termudah (`stalk`)

```js
import { stalk } from 'freefire-stalk';

const data = await stalk('7512027025', {
  region: 'ID',
  credentialsPath: './.freefire-guest.json', // akun guest disimpan/dibuat otomatis di sini
});

console.log(data.profile.basicinfo.nickname);
console.log(data.stats.br?.quadstats); // Battle Royale (solo/duo/squad)
console.log(data.stats.cs?.csstats);  // Clash Squad
console.log(data.errors);             // kosong kalau semua sukses
```

### Pakai sesi sendiri (sekali login untuk banyak query)

```js
import { guestLogin, closeSession, gameProfile, gameStats, searchAccount } from 'freefire-stalk';

const session = await guestLogin({
  region: 'ID',
  credentialsPath: './.freefire-guest.json',
});

try {
  const profile = await gameProfile(session, '7512027025');
  const br = await gameStats(session, '7512027025', 'br', 'career');   // 'br' | 'cs', 'career' | 'normal' | 'ranked'
  const cs = await gameStats(session, '7512027025', 'cs', 'career');
  const found = await searchAccount(session, 'Fann');                  // minimal 3 karakter

  console.log(profile.basicinfo.nickname, profile.basicinfo.level);
  console.log(br.solostats, br.duostats, br.quadstats);
  console.log(cs.csstats);
  console.log(found.length);
} finally {
  closeSession(session);
}
```

### Daftar akun guest baru secara manual

```js
import { registerGuest } from 'freefire-stalk';

const acc = await registerGuest('ID');
// { uid, password, passwordHash, region, nickname, accountId, serverUrl }
```

## API

| Fungsi | Keterangan |
|---|---|
| `getVersionInfo(obVersion?)` | Info versi live dari server (`clientVersion`, `releaseVersion`, `majorLoginUrl`). |
| `registerGuest(region?, options?)` | Daftarkan akun guest baru dan verifikasi bisa login. |
| `guestLogin(options?)` | Buka sesi. Baca/tulis `credentialsPath`, atau daftar guest baru otomatis. |
| `closeSession(session)` | Tutup sesi (no-op untuk transport HTTP). |
| `gameProfile(session, uid)` | Profil player (`GetPlayerPersonalShow`): `basicinfo`, `profileinfo`, `clanbasicinfo`, `petinfo`, `socialinfo`, dll. |
| `gameStats(session, uid, mode?, matchType?)` | Statistik `mode: 'br' \| 'cs'`, `matchType: 'career' \| 'normal' \| 'ranked'`. |
| `searchAccount(session, keyword)` | Cari akun dari nickname (min. 3 karakter). |
| `gameItems(session, uid)` | Item/outfit/skin/skill/pet yang dipakai (diturunkan dari profil). |
| `playerProfile(uid, options?)` | `guestLogin` + `gameProfile`. |
| `playerStats(uid, options?)` | `guestLogin` + `gameStats` (`options.mode`, `options.matchType`). |
| `fullStats(uid, options?)` | `{ profile, stats: { br, cs } }`. |
| `stalk(uid, options?)` | `{ uid, profile, stats: { br, cs }, errors }`. |

### Opsi `guestLogin` / fungsi lain

| Opsi | Default | Keterangan |
|---|---|---|
| `region` | `'ID'` | Kode region: `ID`, `SG`, `IND`, `BR`, `US`, `RU`, `TH`, `VN`, `TW`, `ME`, `CIS`, `BD`. |
| `credentialsPath` | – | File JSON untuk menyimpan/memuat kredensial guest. |
| `uid` / `passwordHash` | – | Pakai akun guest yang sudah ada (`passwordHash` = SHA-256 dari password, hex uppercase). |
| `password` | – | Alternatif raw password (akan dipakai apa adanya oleh endpoint token Garena). |
| `register` | `true` | Kalau `false`, jangan daftar guest baru. |
| `obVersion` | auto | Override OB, mis. `'OB56'`. Default: auto-discovery. |
| `session` | – | Untuk `playerProfile`, `playerStats`, `fullStats`, `stalk`: pakai sesi yang sudah ada. |
| `loginRetries` | `4` | Jumlah percobaan login saat rate limit/error. |
| `loginRetryDelay` | `3000` | Jeda retry bertahap (ms). |
| `registerRetries` | `3` | Jumlah percobaan registrasi guest. |
| `retryDelay` | `1500` | Jeda retry registrasi (ms). |
| `nickname` | acak | Nickname saat registrasi guest. |

## Hasil tes

Output `node test.mjs` (target `7512027025`):

```
OK   getVersionInfo 593ms {"clientVersion":"1.135.8","releaseVersion":"OB56","majorLoginUrl":"https://loginbp.ppmainecoonghj.com/MajorLogin"}
OK   guestLogin     4518ms {"uid":"8626971181","region":"ID","accountId":"19582968649","serverUrl":"https://clientbp.ppmainecoonghj.com"}
OK   gameProfile    419ms {"uid":"7512027025","nickname":"Fannbot","region":"ID","level":1,"clan":""}
OK   gameStats br   107ms {"solo":0,"duo":0,"quad":0,"wins":0}
OK   gameStats cs   494ms {"games":0,"wins":0,"kills":0}
OK   searchAccount  153ms {"count":10,"first":{"uid":"2886859233","nickname":"Fann\n⊂_ヽ","level":1}}
OK   playerProfile  54ms {"nickname":"Fannbot","level":1}
OK   playerStats    54ms {"quadGames":0}
OK   fullStats      120ms {"nickname":"Fannbot","brGames":0,"csGames":0}
OK   stalk          156ms {"nickname":"Fannbot","br":0,"cs":0,"errors":{}}
OK   invalid input  2ms ["invalid-session=pass a session from guestLogin()","short-keyword=Search keyword must be at least 3 characters long."]

Semua test lolos
```

Jalankan sendiri:

```bash
node test.mjs 7512027025
```

Contoh target yang punya data (akun publik di hasil pencarian):

```
profile: Fann✓ | level 59 | region ID
BR: { solo: 463, duo: 513, squad: 1224, squadWins: 88, squadKills: 1320 }
CS: { games: 2736, wins: 1464, kills: 11027 }
```

## Cara kerja singkat

Free Fire **tidak** memakai protokol TCP mentah seperti MLBB/SDP. Alurnya:

1. **Guest register** ke Garena (`100067.connect.garena.com`) → dapat `uid`.
2. **OAuth guest token** (`ffmconnect.live.gop.garenanow.com`) → `access_token` + `open_id`.
3. **MajorRegister** + **MajorLogin** ke host login Free Fire (`https://loginbp.ppmainecoonghj.com` saat ini) dengan payload **Protobuf terenkripsi AES-128-CBC** + header `ReleaseVersion`, `X-GA-SV`, `X-Unity-Version`.
   `MajorLogin` membalas `token` (JWT `eyJ...`) dan `serverUrl` (`https://clientbp.ppmainecoonghj.com`).
4. Panggil API game (`/GetPlayerPersonalShow`, `/GetPlayerStats`, `/GetPlayerTCStats`, `/FuzzySearchAccountByName`) dengan `Authorization: Bearer <token>` dan body Protobuf terenkripsi AES-128-CBC.

Detail lengkap (termasuk hasil dump APK `com.dts.freefireth` 1.135.1) ada di [PROTOCOL.md](PROTOCOL.md).

## Rate limit

Endpoint token Garena bisa membalas **HTTP 429** kalau login terlalu cepat. `guestLogin` sudah retry bertahap, dan kalau ingin banyak query sebaiknya pakai satu `session` yang sama. Registrasi guest kadang membalas HTTP 200 tetapi akun game belum siap — `registerGuest` memverifikasi dengan login ulang dan retry otomatis.

## Kredit & lisensi

- Transport/protokol Free Fire (MajorLogin, Protobuf, endpoint) memakai package **[@wyzro/freefire-apis](https://github.com/wyzro/FreeFire-Apis)** karya **wyzro** (lisensi **GPL-3.0**).
  Pastikan kamu mematuhi lisensi tersebut saat mendistribusikan ulang.
- Wrapper `freefire.mjs`, test, dan dokumentasi di repo ini: **MIT**, © 2026 HiuraKiyowoo.
- APK yang dianalisis: `com.dts.freefireth` versi terpasang `1.135.1` (versionCode `2019121489`); versi live saat pengujian `1.135.8` (OB56).
