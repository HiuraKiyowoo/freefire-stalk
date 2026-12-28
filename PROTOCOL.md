# Catatan Analisis Free Fire (com.dts.freefireth)

Dokumen ini mencatat hasil analisis APK Free Fire yang terpasang di device dan protokol yang berhasil direplikasi.

## 1. APK yang dianalisis

Diambil langsung dari perangkat lewat `pm path com.dts.freefireth`:

| File | Ukuran | Isi penting |
|---|---|---|
| `base.apk` | 14.787.901 B | `classes.dex` 12,3 MB, `classes2-4.dex`, `assets/android/versioninfo` = `1.135.1` |
| `split_config.arm64_v8a.apk` | 84.756.996 B | `libil2cpp.so` 181.263.608 B, `libunity.so` 20.984.680 B, `libGGP.so` 9.580.632 B, `libanogs.so` 5.537.616 B, `libanort.so` 1.883.272 B, `libgpdeku.so` 376.904 B, `libvodka.so` 4.223.296 B, `libFFWebRequest.so` 2.742.072 B |
| `split_asset_pack_install_time.apk` | 340.705.119 B | `assets/bin/Data/Managed/Metadata/global-metadata.dat` 45.767.356 B |

Identitas terpasang:
- `versionName = 1.135.1`
- `versionCode = 2019121489`
- Saat pengujian, server live melaporkan client terbaru **1.135.8**, release **OB56**, negara IP **ID**.

## 2. Dump IL2CPP

`libil2cpp.so` + `global-metadata.dat` (metadata IL2CPP v31, magic `0xFAB11BAF`) di-dump dengan [hv-toolkit/phantom-dumper](https://github.com/hv-toolkit/phantom-dumper):

```
images: 49
types: 44.772
fields: 328.888
methods: 345.297 (337.545 punya alamat/RVA)
string literals: 52.133
```

Catatan obfuscation:
- String di `libil2cpp.so` sebagian besar diobfuscate (banyak string dummy `GGG...`; string seperti `freefiremobile.com`, `garena.com`, `encrypt` tidak muncul plaintext).
- Nama class/method di metadata tetap terbaca (namespace `GCommon`, `COW`, `proto`, `tcp`, `message`, `GarenaMSDK`, dll).
- Anti-cheat: `libanogs.so` (`AnoSDKInit@ANO`, `JNI_OnLoad@ANO`) dan `libanort.so`.
- SDK login Garena: `libGGP.so` (tanpa string URL plaintext).
- Voice: `libvodka.so`.

## 3. Class penting hasil dump

| Class | Peran |
|---|---|
| `GCommon.NetworkCryptologyUtil` | `TeaEncrypt` / `TeaDecrypt`, `XorEncrypt` / `XorDecrypt`, `SipHash24`, `SipHash13`, `XorStream`, `XorTag` |
| `GCommon.ServiceClient2` | Client koneksi ke lobby/chat: `Connect(addr, port)`, `Send(cmd, data, byteCount, region)`, `RegisterHandler<T>` |
| `GCommon.TCPSession2` | Session TCP di atas `TcpClient` |
| `GCommon.TCPMsgPacket` | Paket: `Cmd` (byte), `Region` (byte), `Length`, `Data[]` |
| `GCommon.NetworkMessageDispatcher` | Dispatch handler per command (`RegisterHandler`, `Invoke`) |
| `GCommon.AccessValidInfo` | `kts`, `ak`, `aiv`, `accountID` — kunci validasi akses/sesi |
| `GCommon.NetworkCryptologyUtil.XorEncrypt/XorDecrypt` | Enkripsi payload memakai `nonce` + `cmd` + `XorKeyCache` |
| `COW.ServiceConnectionManager` | `UpdateAccessValidInfo(kts, ak, aiv, accountID)`, `ConnectToLobbyService(url)`, `ConnectToChatService(url)` |
| `COW.LobbyServiceConnectionHandler` | `Connect(addr, port)`, `GetLobbyEndpoint()` |
| `COW.UIModelLogin` | Alur login UI, `RequestLogin()`, `RequestLoginGetProfile(...)`, `ProcessSuccessfulLogin(...)` |
| `GarenaMSDK.GarenaMSDKMgr` | `appId`, `appKey`, `appPushKey`, `InitSDK(...)`, `OpenID`, `AccessToken` |
| `GarenaMSDK.SDKLogin` | `Login(platform, ...)`, `LoginResp { openID, accessToken, platform, ... }` |
| `proto.MajorLoginRes` | `account_id`, `token`, `server_url`, `ttl`, `kts`, `ak`, `aiv`, `emulator_score`, `lock_region`, `ip_region`, `connection_seed`, … |
| `proto.PlayerPersonalShow*` | Request/response profil pemain |
| `proto.PlayerStats*`, `proto.PlayerTCStats*` | Statistik BR / Clash Squad |

Class/field lain yang relevan: `GCommon.NetworkImpl`, `GCommon.NetworkSession`, `GCommon.MultiNetworkSession`, `COW.GamePlay.PlayerNetwork`, `COW.GamePlay.PlayerNetworkToken`, `COW.MultiplePlayerCSGame`, `GCommon.NetworkUtils` (termasuk `ParseUDPHeadSecret`), `GCommon.TCPParameters`, `GCommon.FileInfoEncryptionHelper`, `GCommon.ResDecryption`.

## 4. Alur protokol yang berhasil dipakai

Endpoint di bawah adalah hasil rekonstruksi dari dump APK, konstanta di dalam binary, dan observasi respons server live. Semua diimplementasikan ulang di repo ini (`src/protocol.mjs`, `src/protobuf.mjs`, `src/schema.mjs`) tanpa package transport pihak ketiga.

### 4.1 Version discovery

`GET https://version.common.redflamenco.com/live/ver.php` (host resmi yang muncul di dump APK; fallback: `https://version.mocoindia.com/live/ver.php`, `https://vnversion.ppmainecoonghj.com/live/ver.php`). Host lain di APK: `version-internal.garenanow.com`, `sbt-auth.garenanow.com`, `testconnect.garena.com`, `connect.garena.com`.

Parameter: `version`, `lang`, `device=android`, `channel=3rd_party`, `appstore=thirdparty`, `region=DEFAULT`, `release_version`, `whitelist_version`, `whitelist_sp_version`, `device_name`, `device_CPU`, `device_GPU`, `device_mem`.

Field penting dari response:
- `server_url` → host login, saat ini `https://loginbp.ppmainecoonghj.com/`
- `remote_version` → client version (`1.135.8`)
- `latest_release_version` → `OB56`
- `client_version_code` / `version_code` → fallback `2019121503` (di response saat pengujian field ini tidak selalu ada)
- `country_code`, `client_ip`, `cdn_url`, `abhotupdate_cdn_url`, dll.

Wrapper memvalidasi `server_url` harus HTTPS dan suffix host termasuk daftar login resmi (`.ppmainecoonghj.com`, `.ggpolarbear.com`, `.ggblueshark.com`, `.freefiremobile.com`, `.freefireind.in`).

### 4.2 Registrasi akun guest

`POST https://100067.connect.garena.com/api/v2/oauth/guest:register`

Body JSON:

```json
{
  "client_id": 100067,
  "client_type": 2,
  "source": 2,
  "app_id": 100067,
  "password": "<SHA256(password) hex UPPERCASE>"
}
```

Header: `Authorization: Signature <HMAC-SHA256(body, client_secret)>`, `Content-Type: application/json`.

Response: `data.uid` (UID guest).

### 4.3 Garena OAuth guest token

`POST https://ffmconnect.live.gop.garenanow.com/oauth/guest/token/grant`

Form: `uid`, `password` (hash), `response_type=token`, `client_type=2`, `client_secret`, `client_id=100067`.

Response: `access_token`, `open_id`.

### 4.4 MajorRegister

`POST {server_url}/MajorRegister`

Header umum:
```
User-Agent: UnityPlayer/2018.4.12f1 (UnityWebRequest/1.0, libcurl/8.5.0-DEV)
ReleaseVersion: OB56
X-GA-SV: <unix time detik>
X-GA: v1 1
X-Unity-Version: 2018.4.12f1
Content-Type: application/x-www-form-urlencoded
```

Body = **AES-128-CBC** dari protobuf `MajorRegister.request` (field 1 nickname, 2 access_token, 3 openid, 14 openid ter-XOR, 15 bahasa, 20 client_version, 22 random bytes, dll).

Konstanta AES (bisa berubah tiap OB):
- Key: `4>!?DMF*4U+:T$.4`
- IV: `tru1*eN!tIC.b}j~`

### 4.5 MajorLogin

`POST {server_url}/MajorLogin`

Body = AES-128-CBC dari protobuf `MajorLogin.request` (field penting: `3` eventtime, `4` gameid `"free fire"`, `7` clientversion, `20` clientip, `22` openid, `26` region, `29` access token, `83` client_version_code, `94` secureToken, `95` sessionId, `96` refreshRates, `99`/`100` platform, dll).

Response: **64 byte prefix** + protobuf `MajorLoginRes`:
- field 1: `account_id`
- field 2: `region`
- field 8: `token` (JWT, diawali `eyJ...`) → dipakai sebagai `Authorization: Bearer <token>`
- field 10: `server_url` (host API game, saat ini `https://clientbp.ppmainecoonghj.com`)
- field 13: `blacklist` (kalau akun dibanned)
- field 18 `kts`, 22 `ak`, 23 `aiv` (kunci validasi akses ke lobby)
- field 24 `ffanti_url`, 25 `ffanti_detail`, dll.

**Error yang terlihat saat analisis:**
- HTTP 404 body `{"type":"account_not_found","msg":"account not found"}` → akun guest/Garena belum terdaftar di game (MajorRegister belum berhasil, walaupun HTTP 200).
- HTTP 429 di endpoint token grant → rate limit; perlu jeda/retry.

### 4.6 API game (setelah login)

Semua request: `POST {server_url}{path}` dengan header `Authorization: Bearer <token>`; body = protobuf request yang dienkripsi AES-128-CBC.

| Path | Protobuf | Isi |
|---|---|---|
| `/GetPlayerPersonalShow` | `PlayerPersonalShow.proto` (`request`/`response`) | `accountId`, `callSignSrc=7`, `needGalleryInfo=true` → profil: `basicinfo` (`accountid`, `nickname`, `region`, `level`, `exp`, `liked`, `lastloginat`, `createat`), `profileinfo`, `clanbasicinfo`, `captainbasicinfo`, `petinfo`, `socialinfo`, `diamondcostres`, `creditscoreinfo`, `preveterantype`, `modestatssummaryinfo`, `mmrlist`, `news`, dll. |
| `/GetPlayerStats` | `PlayerStats.proto` | `accountid`, `matchmode` (0 career, 1 normal, 2 ranked) → `solostats`, `duostats`, `quadstats` (masing-masing `gamesplayed`, `wins`, `kills`, `detailedstats{...}`). |
| `/GetPlayerTCStats` | `PlayerCSStats.proto` | `accountid`, `gamemode=15`, `matchmode` (0 career, 1 normal, 6 ranked) → `csstats` (`gamesplayed`, `wins`, `kills`, `detailedstats{mvpcount, doublekills, ...}`). |
| `/FuzzySearchAccountByName` | `SearchAccountByName.proto` | `keyword` (min. 3 karakter) → `infos[]` (`accountid`, `nickname`, `region`, `level`, `liked`, `lastloginat`, `createat`). |

Response API game **tidak** dienkripsi; langsung protobuf.

### 4.7 Like profile (eksperimental)

`POST {server_url}/LikeProfile` dengan body AES-128-CBC dari protobuf:

```
CSLikeProfileReq {
  uint64 target_id     = 1;
  string target_region = 2;
}
```

Response: **HTTP 200, body kosong** (tidak ada pesan sukses/gagal yang bisa didecode).

Endpoint terkait: `/GetLikedRecord` → `CSGetLikedRecordRes { AccountIDSlice liked_profile = 1; }`, `AccountIDSlice { repeated uint64 account_ids = 1; }`.

Catatan hasil uji dengan 2 akun guest baru:

- `LikeProfile` selalu 200 kosong, termasuk untuk target UID yang tidak ada.
- `liked` target tidak bertambah dan `GetLikedRecord` bot tetap kosong.
- APK punya `DailyLikesLimitDesc { uint32 level; uint32 daily_limit; }`; akun guest baru tanpa progres kemungkinan belum punya kuota like.
- Kesimpulan: API ada dan schema-nya benar, tapi like yang benar-benar tercatat belum terbukti untuk akun guest baru.

### 4.8 Clan / guild (eksperimental)

Endpoint yang dipakai (semua `POST`, body AES-128-CBC):

| Path | Request | Response |
|---|---|---|
| `/FuzzySearchClanByName` | `CSClanNameReq { string clan_name = 1; }` | `infos[]` = `ClanInfo` |
| `/GetClanInfoByClanID` | `CSClanIDReq { uint64 clan_id = 1; }` | `ClanInfo` |
| `/RequestJoinClan` | `CSJoinClanReq { uint64 clan_id = 1; ApplicationType application_type = 2; }` | HTTP 200 kosong (sukses) |
| `/QuitClan` | `CSQuitClanReq { uint64 clan_id = 1; }` | HTTP 200 kosong kalau member |

`ClanInfo` yang penting: `clan_id` (1), `clan_name` (2), `captain_id` (4), `clan_level` (5), `capacity` (6), `member_num` (7), `entry_level` (8), `entry_type` (9), `slogan` (12), `region` (13), `honor_point` (16), `area_id` (20), `play_style` (21), `clan_badge_id` (25).

Hasil uji akun guest:

- `RequestJoinClan` pertama: 200 kosong; ulang: `BR_CLAN_SAME_CLAN_REQUEST`; clan lain: `BR_CLAN_TOO_MANY_UNDEALT_REQUESTS`.
- `QuitClan`: `BR_CLAN_NOT_MEMBER_OF_CLAN` → join baru sebatas aplikasi, member butuh approval leader/admin.
- `CreateClan`: nama valid + `clan_badge_id` valid (mis. 10) tetapi `BR_INVENTORY_NOT_ENOUGH_COINS` → akun guest tanpa saldo game.

### 4.9 Friend (eksperimental)

Endpoint teman yang ada di service: `/RequestAddingFriend`, `/ConfirmFriendRequest`, `/DeclineFriendRequest`, `/GetFriendRequestList`, `/GetFriend`, `/GetFriendIDs`, `/RemoveFriend`.

Request add/confirm memakai `CSFriendReq`:

```
uint64 adder      = 1;   // pengirim
uint64 addee      = 2;   // target / penerima
uint32 add_from   = 3;
uint32 friend_tag = 4;
uint64 match_id   = 5;
string workshop_code = 6;
```

Hasil uji akun guest:

- `addFriend` ke diri sendiri → `BR_FRIEND_SELF`.
- `addFriend` ke player asli (`2163976973`) atau bot lain → `BR_FRIEND_NOT_SAME_REGION`.
- `GetAccountInfoByAccountID` dengan account id bot → `BR_ACCOUNT_NOT_FOUND`; player asli → 200 dengan region `ID`.
- `ConfirmFriendRequest` tanpa request aktif → `BR_FRIEND_NO_REQUEST` (atau HTTP 429 kalau terlalu cepat).

Kesimpulan: account id dari MajorLogin adalah identitas login Garena, bukan player UID game. Guest tidak punya record player/region sehingga alur teman tidak bisa diselesaikan - kecuali record player dibuat dulu dengan `/GetLoginData` (`initPlayer`). Setelah itu `GetPlayerPersonalShow` untuk akun sendiri berhasil (level 2, region ID).

Uji ulang dengan dua akun baru yang sudah `initPlayer`:

```
addFriend A->B      -> 200
confirmFriend B<-A  -> 200
GetFriendIDs A      -> 0a05fcb89afa48  (AccountIDSlice { account_ids = [19583638652] })
```

`AccountIDSlice { repeated uint64 account_ids = 1; }` - varint `fcb89afa48` = account id B. Jadi tambah teman berhasil.

Like dari A ke B tetap HTTP 200 tapi `liked` B tidak berubah (`0 -> 0`); akun level 2 kemungkinan belum punya kuota like harian.

### 4.10 Inisialisasi player (`/GetLoginData`)

`POST /GetLoginData` dengan body kosong (AES-encrypted empty protobuf) → HTTP 200 sekitar 975 byte. Efeknya membuat record player untuk akun yang sudah MajorLogin tapi belum punya profil:

- `GetAccountInfoByAccountID` sebelum: `BR_ACCOUNT_NOT_FOUND`.
- Setelah: 200, nickname + region `ID`.
- `GetPlayerPersonalShow`: 200, level 2.

`/ChooseRegion` tetap `BR_ACCOUNT_UPDATE_REGION_FAILED` walau record sudah ada.

Catatan implementasi decoder:

- Codec ada di `src/protobuf.mjs` (tanpa `protobufjs`); mendukung varint, length-delimited, fixed64/double, fixed32/float, repeated unpacked maupun packed, dan melewati field tak dikenal dengan aman.
- Schema ada di `src/schema.mjs`. Field `AccountInfoBasic.weaponskinshows` (32) ikut didecode sebagai repeated uint32; contoh target `2163976973` mengembalikan `[907101817]`.
- Request API dienkripsi AES-128-CBC; response tidak. `MajorLogin` memakai prefix 64 byte sebelum protobuf.
- `gameItems` mengembalikan ID mentah dari profil, bukan nama item dari database eksternal.
- Konstanta OB (AES key/IV, secure token, versi client) bisa di-override lewat env `FF_AES_KEY`, `FF_AES_IV`, `FF_LOGIN_SECURE_TOKEN`, `FF_RELEASE_VERSION`, `FF_CLIENT_VERSION`, `FF_CLIENT_VERSION_CODE`, `FF_VERSION_URLS`.

## 5. Match / TCP gateway (belum diimplementasi)

Tidak ada endpoint HTTP untuk memulai match. Mulai matchmaking, masuk room, dan masuk game server semuanya lewat **TCP gateway**, bukan HTTPS.

### 5.1 Alamat dan framing

- Alamat gateway ada di response `/GetLoginData` (contoh saat tes region ID: `103.248.58.70:39698`). Port terbuka dan menerima TCP, tapi server diam sampai client bicara dulu.
- Frame = `TCPMsgPacket`: `Cmd` (1 byte), `Region` (1 byte), `Length` (int32 LE), `Data` (`Length` byte protobuf/JSON).
- Koneksi dipegang `TCPSession2(token, tag, AccessValidInfo)`. `AccessValidInfo { kts, ak, aiv, accountID }` berasal dari `MajorLoginRes` (`ak`, `aiv`, `kts`), jadi payload TCP dienkripsi AES dengan kunci dari login.
- Paket init: `Cmd` acak 101-150 (`0x65..0x96`), payload berisi watermark dari `CalcInitWatermark(serverAddr, serverPort, key)`. Heartbeat memakai `Cmd` 151-255.

### 5.2 Proto id (dipulihkan dari global-metadata)

`dump.cs` menghapus nilai enum (semua tampil `// 0x0`). Nilainya ada di `global-metadata.dat` (metadata v31): tabel `fieldDefaultValues` (12 byte per entri: `fieldIndex`, `typeIndex`, `dataIndex`) menunjuk ke `fields` (12 byte: `nameIndex`, `typeIndex`, `token`) dan ke blob `fieldAndParameterDefaultValueData`. Dengan memetakan `fieldIndex` ke `Il2CppTypeDefinition` (88 byte: `fieldStart` di offset 32, `field_count` di offset 68) didapat enum per tipe. Hasil yang dipakai ada di `data/proto-ids.json`.

Yang penting:

| Enum | Nama | Id |
|---|---|---|
| login_sec | SEC_PLAYER_LOGIN | 12 |
| lobby_matchmaking | START / CANCEL / GROUPSTART | 2 / 4 / 6 |
| lobby_matchmaking | MATCHMAKINGSUSS_NTF | 10 |
| lobby_matchmaking | START_NTF / STOP_NTF | 22 / 28 |
| lobby_matchmaking | SOCIALMATCHMAKINGSTART | 64 |
| room | CREATE / JOIN / START | 4 / 6 / 22 |
| room | MATCHMAKINGSUSS_NTF | 32 |
| group | CREATE / JOINROOM / START_ROOM_MATCHMAKING | 2 / 38 / 90 |
| gameserver | PLAYERLOGIN / ENDMATCH | 4 / 8 |

### 5.3 Alur

```
TCP connect ke gateway
  init package (cmd acak 101-150 + watermark)
  SEC_PLAYER_LOGIN (12)
  matchmaking START (2) / room CREATE+START / group START_ROOM_MATCHMAKING
  MATCHMAKINGSUSS_NTF -> match_id, server_addr, secret, prepare_token, map_id, game_mode
  connect game server (UDP, fast protocol)
  PLAYERLOGIN (4) -> main match
  ENDMATCH (8)
```

Setelah match selesai, like dikirim lewat HTTP: `/SendMatchLikeInfo` dengan `CSSendMatchLikeInfoReq { uint64 match_id = 1; uint32 game_mode = 2; uint32 match_mode = 3; repeated LikeReceiverInfo like_receiver_list = 4; uint32 season_id = 5; string workshop_code = 6; }` dan `LikeReceiverInfo { uint64 account_id = 1; string region = 2; MatchLikeSource like_source = 3; bool is_friend = 4; }`.

Ini menjelaskan like profile: tombol like ada di halaman hasil match (`OnClickLikeBtn(MatchLikeSource)`), jadi server butuh konteks match. `LikeProfile` standalone dibalas 200 kosong tapi tidak mencatat apa-apa.

Belum diimplementasi: butuh decoder protobuf untuk tiap pesan TCP, protokol UDP game server, dan simulasi match. Itu proyek terpisah dari module HTTP ini.

## 6. Kenapa berbeda dari MLBB

| | MLBB | Free Fire |
|---|---|---|
| Transport | TCP mentah, framing SDP buatan sendiri | HTTPS + Protobuf (API/lobby); TCP gateway + UDP game server (match) |
| Login | Template `Cmd_Login_Auth_CS` (SDP) | Garena OAuth guest → MajorRegister → MajorLogin (AES-128-CBC + secure token per OB) |
| Enkripsi payload | Tidak ada | AES-128-CBC untuk request; token JWT Bearer |
| Sumber data | Server zone TCP (profile/stats/history) | Endpoint HTTPS standar (`/GetPlayerPersonalShow`, `/GetPlayerStats`, `/GetPlayerTCStats`, `/FuzzySearchAccountByName`) |
| Proteksi | Ringan | IL2CPP 181 MB, string obfuscation, `libanogs.so`/`libanort.so`, Garena `libGGP.so` |

Hasilnya untuk Free Fire justru lebih mudah dipakai: cukup HTTP request biasa setelah punya akun guest, tapi butuh token Garena yang valid dan API key/secure token yang berubah mengikuti update OB.
