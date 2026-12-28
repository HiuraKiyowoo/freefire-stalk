# freefire-stalk

Ambil profil, statistik, hasil pencarian, dan item player **Free Fire** lewat API resmi game (Garena OAuth guest → MajorRegister/MajorLogin → HTTPS API game dengan Protobuf + AES-128-CBC).

**Implementasi mandiri, tanpa dependency runtime** — cukup Node.js built-in (`fetch`, `crypto`, `fs`). Tidak memakai package Free Fire pihak ketiga.

Diuji hidup pada **28 Desember 2026** dengan server Free Fire saat ini (**OB56**, client version `1.135.8`).

> Catatan: modul ini fokus ke data publik dalam game dan memakai akun guest baru. Gunakan dengan bijak dan sesuai ketentuan layanan Garena.

## Instalasi

Requirement: **Node.js >= 18** (diuji di Node 22.22.1).

```bash
git clone https://github.com/HiuraKiyowoo/freefire-stalk.git
cd freefire-stalk
# tidak ada dependency npm; langsung jalan
node test.mjs
```

## Pemakaian

### Cara termudah (`stalk`)

```js
import { stalk } from 'freefire-stalk';

const data = await stalk('2163976973', {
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
  const profile = await gameProfile(session, '2163976973');
  const br = await gameStats(session, '2163976973', 'br', 'career');   // 'br' | 'cs', 'career' | 'normal' | 'ranked'
  const cs = await gameStats(session, '2163976973', 'cs', 'career');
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
| `closeSession(session)` | Tutup sesi (hapus token dari objek sesi). |
| `gameProfile(session, uid)` | Profil player (`GetPlayerPersonalShow`): `basicinfo`, `profileinfo`, `clanbasicinfo`, `petinfo`, `socialinfo`, `mmrlist`, dll. |
| `gameStats(session, uid, mode?, matchType?)` | Statistik `mode: 'br' \| 'cs'`, `matchType: 'career' \| 'normal' \| 'ranked'`. |
| `searchAccount(session, keyword)` | Cari akun dari nickname (min. 3 karakter). |
| `likeProfile(session, targetUid, options?)` | **Eksperimental.** Kirim like ke profil target (`/LikeProfile`). Endpoint membalas HTTP 200 kosong; untuk akun guest baru like belum tentu tercatat (lihat catatan di bawah). |
| `searchClan(session, keyword)` | Cari clan/guild dari nama (min. 3 karakter) → daftar `ClanInfo`. |
| `clanInfo(session, clanId)` | Info clan/guild by ID (`level`, `capacity`, `member_num`, `entry_type`, `area_id`, dll.). |
| `joinClan(session, clanId, options?)` | Ajukan join clan (`/RequestJoinClan`). Sukses = HTTP 200 kosong; butuh approval leader, belum jadi member. |
| `initPlayer(session)` | Jadikan akun guest player in-game (`/GetLoginData`). Setelah ini profil sendiri bisa dibaca. |
| `friendIds(session)` | Daftar account id teman (`/GetFriendIDs`). |
| `addFriend(session, targetUid, options?)` | **Eksperimental.** Kirim permintaan pertemanan (`/RequestAddingFriend`). Guest ditolak `BR_FRIEND_NOT_SAME_REGION`. |
| `confirmFriend(session, adderUid)` | **Eksperimental.** Terima permintaan pertemanan (`/ConfirmFriendRequest`). |
| `gameItems(session, uid)` | Item yang dipakai player dalam bentuk **ID mentah** (outfit, skill, weapon skin, pet) — tanpa database item eksternal. |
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
| `password` | – | Alternatif raw password. |
| `register` | `true` | Kalau `false`, jangan daftar guest baru. |
| `obVersion` | auto | Override OB, mis. `'OB56'`. Default: auto-discovery. |
| `session` | – | Untuk `playerProfile`, `playerStats`, `fullStats`, `stalk`: pakai sesi yang sudah ada. |
| `loginRetries` | `4` | Jumlah percobaan login saat rate limit/error. |
| `loginRetryDelay` | `3000` | Jeda retry bertahap (ms). |
| `registerRetries` | `3` | Jumlah percobaan registrasi guest. |
| `retryDelay` | `1500` | Jeda retry registrasi (ms). |
| `nickname` | acak | Nickname saat registrasi guest. |

### Override konstanta OB lewat environment

Kalau Garena merilis OB baru dan konstanta berubah, bisa override tanpa edit source:

```bash
FF_RELEASE_VERSION=OB57 \
FF_CLIENT_VERSION=1.136.0 \
FF_CLIENT_VERSION_CODE=2019121600 \
FF_AES_KEY='...' FF_AES_IV='...' \
FF_LOGIN_SECURE_TOKEN='...' \
node test.mjs
```

Variabel lain: `FF_VERSION_URLS` (pisahkan koma), `FF_GUEST_REGISTER_URL`, `FF_GARENA_TOKEN_URL`, `FF_MAJOR_LOGIN_URL`, `FF_GARENA_CLIENT_SECRET`.

## Hasil tes

Output `node test.mjs` (target `2163976973`, tanpa `node_modules`):

```
OK   getVersionInfo 2712ms {"clientVersion":"1.135.8","releaseVersion":"OB56","majorLoginUrl":"https://loginbp.ppmainecoonghj.com/MajorLogin"}
OK   guestLogin     4166ms {"uid":"8626971181","region":"ID","accountId":"19582968649","serverUrl":"https://clientbp.ppmainecoonghj.com"}
OK   gameProfile    237ms {"uid":"2163976973","nickname":"Fann\n✓","region":"ID","level":59,"clan":""}
OK   gameStats br   39ms {"solo":463,"duo":513,"quad":1224,"wins":88}
OK   gameStats cs   264ms {"games":2736,"wins":1464,"kills":11027}
OK   searchAccount  75ms {"count":10,"first":{"uid":"2886859233","nickname":"Fann\n⊂_ヽ","level":1}}
OK   gameItems      75ms {"outfit":0,"skills":0,"weapons":[907101817],"pet":"FANN"}
OK   playerProfile  82ms {"nickname":"Fann\n✓","level":59}
OK   playerStats    50ms {"quadGames":1224}
OK   fullStats      2489ms {"nickname":"Fann\n✓","brGames":1224,"csGames":2736}
OK   stalk          386ms {"nickname":"Fann\n✓","br":1224,"cs":2736,"errors":{}}
OK   invalid input  1ms ["invalid-session=pass a session from guestLogin()","short-keyword=Search keyword must be at least 3 characters long."]

Semua test lolos
```

Jalankan sendiri (bisa ganti UID):

```bash
node test.mjs 2163976973
```

Contoh data target `2163976973`:

```
profile: Fann✓ | level 59 | region ID
BR: { solo: 463, duo: 513, squad: 1224, squadWins: 88, squadKills: 1320 }
CS: { games: 2736, wins: 1464, kills: 11027, mvp: 1011 }
items: outfit=[] skills=[] weapons=[907101817] pet=FANN
```

## Implementasi mandiri

Tidak ada `dependencies` di `package.json`. Struktur:

| File | Isi |
|---|---|
| `freefire.mjs` | API publik (`stalk`, `guestLogin`, `gameProfile`, dll.) |
| `src/config.mjs` | Konstanta protokol OB56 + override env |
| `src/protocol.mjs` | Version discovery, Garena guest auth, MajorRegister/MajorLogin, API game |
| `src/protobuf.mjs` | Codec protobuf wire minimal (varint, length-delimited, fixed64/32, packed repeated) |
| `src/schema.mjs` | Schema response profil/statistik/search + enum |
| `src/errors.mjs` | `FreeFireError` |
| `test.mjs` | Tes end-to-end live |

## Cara kerja singkat

Free Fire **tidak** memakai protokol TCP mentah seperti MLBB/SDP. Alurnya:

1. **Guest register** ke Garena (`100067.connect.garena.com`) → dapat `uid`.
2. **OAuth guest token** (`ffmconnect.live.gop.garenanow.com`) → `access_token` + `open_id`.
3. **MajorRegister** + **MajorLogin** ke host login Free Fire (`https://loginbp.ppmainecoonghj.com` saat ini) dengan payload **Protobuf terenkripsi AES-128-CBC** + header `ReleaseVersion`, `X-GA-SV`, `X-Unity-Version`.
   `MajorLogin` membalas `token` (JWT `eyJ...`) dan `serverUrl` (`https://clientbp.ppmainecoonghj.com`).
4. Panggil API game (`/GetPlayerPersonalShow`, `/GetPlayerStats`, `/GetPlayerTCStats`, `/FuzzySearchAccountByName`) dengan `Authorization: Bearer <token>` dan body Protobuf terenkripsi AES-128-CBC.

Detail lengkap (termasuk hasil dump APK `com.dts.freefireth` 1.135.1) ada di [PROTOCOL.md](PROTOCOL.md).

## Like profile (eksperimental)

`/LikeProfile` sudah diimplementasikan dari schema APK:

```
CSLikeProfileReq {
  uint64 target_id    = 1;
  string target_region = 2;
}
```

```js
await likeProfile(session, '2163976973', { region: 'ID' });
// { success: true, status: 200 }  ← response server kosong
```

Hasil uji dengan 2 akun guest baru:

- Server membalas **HTTP 200, body kosong**.
- `liked` target **tidak berubah** (2722 → 2722).
- `/GetLikedRecord` akun bot tetap kosong.
- Target UID yang tidak ada juga dibalas HTTP 200.

Artinya HTTP 200 di endpoint ini **bukan bukti like berhasil**. APK punya `DailyLikesLimitDesc { level, daily_limit }` dan alur like dari UI/match result; akun guest baru tanpa progres game kemungkinan belum punya kuota like. Untuk like yang benar-benar tercatat, akun bot perlu akun game yang sudah punya level/progres.

Tombol like di client ada di halaman hasil match (`OnClickLikeBtn(MatchLikeSource)`), dan like setelah match dikirim lewat `/SendMatchLikeInfo` dengan `match_id` + `like_receiver_list`. Jadi like kemungkinan butuh konteks match. Alur match sendiri lewat TCP gateway, bukan HTTP - detail dan proto id yang sudah dipulihkan ada di `PROTOCOL.md` §5.

## Join clan / guild

`/RequestJoinClan` sudah diimplementasikan dari schema APK:

```
CSJoinClanReq {
  uint64 clan_id        = 1;
  ApplicationType type  = 2;   // default 0
}
```

```js
const clans = await searchClan(session, 'Indonesia');
await clanInfo(session, clans[0].clan_id);
await joinClan(session, clans[0].clan_id);
// sukses: { success: true, status: 200 }  ← body kosong
```

Hasil uji dengan akun guest:

- Permintaan pertama: **HTTP 200, body kosong**.
- Permintaan ke clan yang sama lagi: `BR_CLAN_SAME_CLAN_REQUEST`.
- Permintaan ke clan lain: `BR_CLAN_TOO_MANY_UNDEALT_REQUESTS` (hanya satu permintaan yang boleh menggantung).
- `/QuitClan` membalas `BR_CLAN_NOT_MEMBER_OF_CLAN` → **join belum berarti member**.
- Join baru sah setelah leader/admin clan approve (`/ApproveJoinClanApplication`) atau lewat invite (`/ApproveJoinClanInvitation`).
- Bikin clan sendiri (`/CreateClan`) butuh in-game coins: akun guest baru dapat `BR_INVENTORY_NOT_ENOUGH_COINS`.

Jadi akun guest bisa **apply** clan, tapi tidak bisa langsung masuk tanpa approval, dan belum bisa bikin clan sendiri.

## Dari guest jadi player in-game

Akun guest baru cuma identitas login. Record player dibuat oleh:

```js
await initPlayer(session); // POST /GetLoginData, body kosong
```

Sebelum / sesudah (dites live):

```
GetAccountInfoByAccountID -> 400 BR_ACCOUNT_NOT_FOUND
/GetLoginData            -> 200 (975-977 byte)
GetAccountInfoByAccountID -> 200 (nickname, region ID)
GetPlayerPersonalShow     -> 200 level 2, region ID
```

Setelah itu akun punya profil, region, dan bisa dipakai untuk fitur player lain. `/ChooseRegion` tetap balas `BR_ACCOUNT_UPDATE_REGION_FAILED` walau record sudah ada.

Catatan: setelah probing berat, akun guest bisa kena blacklist `Protection Bypass` saat MajorLogin. Jangan spam request.

## Tambah teman (eksperimental)

Cari dulu UID dari username, lalu kirim permintaan:

```js
const found = await searchAccount(session, 'Fann');
await addFriend(session, found[0].accountid); // adder = akun session
// pihak lain menerima:
await confirmFriend(otherSession, adderUid);
```

Endpoint dari APK:

```
CSFriendReq {
  uint64 adder     = 1;   // pengirim
  uint64 addee     = 2;   // target
  uint32 add_from  = 3;
  uint32 friend_tag = 4;
}
```

`/RequestAddingFriend`, `/ConfirmFriendRequest`, `/GetFriendRequestList`, `/GetFriendIDs`, `/RemoveFriend`, `/DeclineFriendRequest` semua ada di service.

Hasil uji akun guest (belum `initPlayer`):

- `addFriend(self)` → `BR_FRIEND_SELF` (payload terbaca server).
- `addFriend(real player)` dan `addFriend(bot lain)` → `BR_FRIEND_NOT_SAME_REGION`.
- `/GetAccountInfoByAccountID` untuk account id bot → `BR_ACCOUNT_NOT_FOUND`; untuk player asli → sukses (region ID).

Setelah `initPlayer` (dua akun guest baru, level 2, region ID):

```
addFriend A->B        -> 200
confirmFriend B<-A    -> 200
```

Lalu `/GetFriendIDs` A berisi account id B (5-byte varint `fcb89afa48` = `19583638652`). Jadi tambah teman **berhasil** kalau akun sudah jadi player in-game:

```js
await initPlayer(sessionA);
await initPlayer(sessionB);
await addFriend(sessionA, sessionB.accountId);
await confirmFriend(sessionB, sessionA.accountId);
await friendIds(sessionA); // [ '19583638652' ]
```

Like tetap `200` tapi `liked` target tidak bertambah (`0 -> 0`), bahkan antar dua akun in-game. Kemungkinan akun level 2 belum punya kuota like harian (`DailyLikesLimitDesc`).

Catatan: akun guest yang dipakai probing berat cepat kena blacklist `Protection Bypass` saat MajorLogin.

## Rate limit

Endpoint token Garena bisa membalas **HTTP 429** kalau login terlalu cepat. `guestLogin` sudah retry bertahap, dan kalau ingin banyak query sebaiknya pakai satu `session` yang sama. Registrasi guest kadang membalas HTTP 200 tetapi akun game belum siap — `registerGuest` memverifikasi dengan login ulang dan retry otomatis.

## Lisensi

**MIT**, © 2026 HiuraKiyowoo. Tidak ada dependency runtime pihak ketiga.

Analisis protokol dilakukan dari APK `com.dts.freefireth` yang terpasang (`1.135.1`, versionCode `2019121489`) dan respons server live (`1.135.8`, OB56). Versi awal proyek sempat membungkus package `@wyzro/freefire-apis`; sejak v2.0.0 seluruh transport ditulis ulang dan package tersebut dihapus.
