/**
 * Protobuf response/request schemas reconstructed from the Free Fire APK
 * (com.dts.freefireth) and live server responses.
 *
 * Field names are kept lowercase to match protobufjs' toObject output style.
 */

const scalar = (name, type, extra = {}) => ({ name, type, ...extra });
const repeated = (name, type, extra = {}) => ({ name, type, repeated: true, ...extra });
const enumeration = (name, enumMap, extra = {}) => ({ name, type: 'enum', enumMap, ...extra });
const repeatedEnum = (name, enumMap) => ({ name, type: 'enum', enumMap, repeated: true });
const message = (name, schema, extra = {}) => ({ name, type: 'message', schema, ...extra });
const repeatedMessage = (name, schema) => ({ name, type: 'message', schema, repeated: true });

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const ENUMS = {
  EAttendancePreVeteranActionType: {
    0: 'PREVETERANACTIONTYPENONE',
    1: 'PREVETERANACTIONTYPEACTIVITY',
    2: 'PREVETERANACTIONTYPEBUFF',
  },
  EProfileUnlockType: {
    0: 'UNLOCKTYPENONE',
    1: 'UNLOCKTYPELINK',
  },
  ESocialGender: {
    0: 'GENDERNONE',
    1: 'GENDERMALE',
    2: 'GENDERFEMALE',
    999: 'GENDERUNLIMITED',
  },
  ESocialLanguage: {
    0: 'LANGUAGENONE',
    1: 'LANGUAGEEN',
    2: 'LANGUAGECNSIMPLIFIED',
    3: 'LANGUAGECNTRADITIONAL',
    4: 'LANGUAGETHAI',
    5: 'LANGUAGEVIETNAMESE',
    6: 'LANGUAGEINDONESIAN',
    7: 'LANGUAGEPORTUGUESE',
    8: 'LANGUAGESPANISH',
    9: 'LANGUAGERUSSIAN',
    10: 'LANGUAGEKOREAN',
    11: 'LANGUAGEFRENCH',
    12: 'LANGUAGEGERMAN',
    13: 'LANGUAGETURKISH',
    14: 'LANGUAGEHINDI',
    15: 'LANGUAGEJAPANESE',
    16: 'LANGUAGEROMANIAN',
    17: 'LANGUAGEARABIC',
    18: 'LANGUAGEBURMESE',
    19: 'LANGUAGEURDU',
    20: 'LANGUAGEBENGALI',
    21: 'LANGUAGEMALAY',
    999: 'LANGUAGEUNLIMITED',
  },
  ESocialTimeOnline: {
    0: 'TIMEONLINENONE',
    1: 'TIMEONLINEWORKDAY',
    2: 'TIMEONLINEWEEKEND',
    999: 'TIMEONLINEUNLIMITED',
  },
  ESocialTimeActive: {
    0: 'TIMEACTIVENONE',
    1: 'TIMEACTIVEMORNING',
    2: 'TIMEACTIVEAFTERNOON',
    3: 'TIMEACTIVENIGHT',
    999: 'TIMEACTIVEUNLIMITED',
  },
  ESocialPlayerBattleTagID: {
    0: 'PLAYERBATTLETAGIDNONE',
    1101: 'PLAYERBATTLETAGIDDOMINATION',
    1102: 'PLAYERBATTLETAGIDUNCROWN',
    1103: 'PLAYERBATTLETAGIDBESTPARTNER',
    1104: 'PLAYERBATTLETAGIDSNIPER',
    1105: 'PLAYERBATTLETAGIDMELEE',
    1106: 'PLAYERBATTLETAGIDPEACEMAKER',
    1107: 'PLAYERBATTLETAGIDAMBUSH',
    1108: 'PLAYERBATTLETAGIDSHORTSTOP',
    1109: 'PLAYERBATTLETAGIDRAMPAGE',
    1110: 'PLAYERBATTLETAGIDLEADER',
  },
  ESocialSocialTag: {
    0: 'SOCIALTAGNONE',
    2101: 'SOCIALTAGFASHION',
    2102: 'SOCIALTAGSOCIAL',
    2103: 'SOCIALTAGVETERAN',
    2104: 'SOCIALTAGNEWBIE',
    2105: 'SOCIALTAGPLAYFORWIN',
    2106: 'SOCIALTAGPLAYFORFUN',
    2107: 'SOCIALTAGVOICEON',
    2108: 'SOCIALTAGVOICEOFF',
  },
  ESocialModePrefer: {
    0: 'MODEPREFERNONE',
    1: 'MODEPREFERBR',
    2: 'MODEPREFERCS',
    3: 'MODEPREFERENTERTAINMENT',
    999: 'MODEPREFERUNLIMITED',
  },
  ESocialRankShow: {
    0: 'RANKSHOWNONE',
    1: 'RANKSHOWBR',
    2: 'RANKSHOWCS',
    999: 'RANKSHOWUNLIMITED',
  },
  ELeaderBoardTitleRegionType: {
    0: 'LEADERBOARDTITLEREGIONTYPENONE',
    1: 'LEADERBOARDTITLEREGIONTYPECOUNTRY',
    2: 'LEADERBOARDTITLEREGIONTYPEPROVINCE',
    3: 'LEADERBOARDTITLEREGIONTYPECITY',
    4: 'LEADERBOARDTITLEREGIONTYPEREGION',
  },
  ELeaderBoardTitleType: {
    0: 'LEADERBOARDTITLETYPENONE',
    1: 'LEADERBOARDTITLETYPEWEAPONPOWERBR',
    2: 'LEADERBOARDTITLETYPEWEAPONPOWERCS',
    3: 'LEADERBOARDTITLETYPECLANWAR',
    4: 'LEADERBOARDTITLETYPERANKBR',
    5: 'LEADERBOARDTITLETYPERANKCS',
    6: 'LEADERBOARDTITLETYPEPEAKCS',
    99: 'LEADERBOARDTITLETYPEGRANDMASTERBR',
    100: 'LEADERBOARDTITLETYPEGRANDMASTERCS',
  },
  ECreditScoreRewardState: {
    0: 'REWARDSTATEINVALID',
    1: 'REWARDSTATEUNCLAIMED',
    2: 'REWARDSTATECLAIMED',
  },
  ECreditScoreSummaryLevel: {
    0: 'SUMMARYLEVELNOTINIT',
    1: 'SUMMARYLEVELA',
    2: 'SUMMARYLEVELB',
    3: 'SUMMARYLEVELC',
    4: 'SUMMARYLEVELD',
  },
  EAccountNewsType: {
    0: 'NEWSTYPENONE',
    1: 'NEWSTYPERANK',
    2: 'NEWSTYPELOTTERY',
    3: 'NEWSTYPEPURCHASE',
    4: 'NEWSTYPETREASUREBOX',
    5: 'NEWSTYPEELITEPASS',
    6: 'NEWSTYPEEXCHANGESTORE',
    7: 'NEWSTYPEBUNDLE',
    8: 'NEWSTYPELOTTERYSPECIALEXCHANGE',
    9: 'NEWSTYPEOTHERS',
  },
};

const E = ENUMS;

// ---------------------------------------------------------------------------
// Nested messages
// ---------------------------------------------------------------------------

const ItemTagInfo = {
  1: scalar('itemid', 'uint32'),
  2: scalar('seriesid', 'uint32'),
  3: scalar('numid', 'uint32'),
};

const AccountInfoBasic = {
  1: scalar('accountid', 'uint64'),
  2: scalar('accounttype', 'uint32'),
  3: scalar('nickname', 'string'),
  4: scalar('externalid', 'string'),
  5: scalar('region', 'string'),
  6: scalar('level', 'uint32'),
  7: scalar('exp', 'uint32'),
  21: scalar('liked', 'uint32'),
  24: scalar('lastloginat', 'int64'),
  32: repeated('weaponskinshows', 'uint32'),
  44: scalar('createat', 'int64'),
};

const AvatarProfile = {
  1: scalar('avatarid', 'uint32'),
  2: scalar('skincolor', 'uint32'),
  3: repeated('clothes', 'uint32'),
  4: repeated('equipedskills', 'uint32'),
  5: scalar('isselected', 'bool'),
  6: scalar('pveprimaryweapon', 'uint32'),
  7: scalar('isselectedawaken', 'bool'),
  8: scalar('endtime', 'uint32'),
  9: enumeration('unlocktype', E.EProfileUnlockType),
  10: scalar('unlocktime', 'uint32'),
  11: scalar('ismarkedstar', 'bool'),
  12: repeated('clothestailoreffects', 'uint32'),
  13: repeatedMessage('itemtaginfo', ItemTagInfo),
};

const AccountNewsContent = {
  1: repeated('itemids', 'uint32'),
  2: scalar('rank', 'uint32'),
  3: scalar('matchmode', 'uint32'),
  4: scalar('mapid', 'uint32'),
  5: scalar('gamemode', 'uint32'),
  6: scalar('groupmode', 'uint32'),
  7: scalar('treasureboxid', 'uint32'),
  8: scalar('commodityid', 'uint32'),
  9: scalar('storeid', 'uint32'),
};

const AccountNews = {
  1: enumeration('type', E.EAccountNewsType),
  2: message('content', AccountNewsContent),
  3: scalar('updatetime', 'int64'),
};

const BasicEPInfo = {
  1: scalar('epeventid', 'uint32'),
  2: scalar('ownedpass', 'bool'),
  3: scalar('epbadge', 'uint32'),
  4: scalar('badgecnt', 'uint32'),
  5: scalar('bpicon', 'string'),
  6: scalar('maxlevel', 'uint32'),
  7: scalar('eventname', 'string'),
};

const ClanInfoBasic = {
  1: scalar('clanid', 'uint64'),
  2: scalar('clanname', 'string'),
  3: scalar('captainid', 'uint64'),
  4: scalar('clanlevel', 'uint32'),
  5: scalar('capacity', 'uint32'),
  6: scalar('membernum', 'uint32'),
  7: scalar('honorpoint', 'uint32'),
};

const PetSkillInfo = {
  1: scalar('petid', 'uint32'),
  2: scalar('skillid', 'uint32'),
  3: scalar('skilllevel', 'uint32'),
};

const PetInfo = {
  1: scalar('id', 'uint32'),
  2: scalar('name', 'string'),
  3: scalar('level', 'uint32'),
  4: scalar('exp', 'uint32'),
  5: scalar('isselected', 'bool'),
  6: scalar('skinid', 'uint32'),
  7: repeated('actions', 'uint32'),
  8: repeatedMessage('skills', PetSkillInfo),
  9: scalar('selectedskillid', 'uint32'),
  10: scalar('ismarkedstar', 'bool'),
  11: scalar('endtime', 'uint32'),
};

const WeaponPowerTitleInfo = {
  1: scalar('region', 'string'),
  2: scalar('titlecfgid', 'uint32'),
  3: scalar('leaderboardid', 'uint64'),
  4: scalar('weaponid', 'uint32'),
  5: scalar('rank', 'uint32'),
  6: scalar('expiretime', 'int64'),
  7: scalar('rewardtime', 'int64'),
  8: scalar('regionname', 'string'),
  9: enumeration('regiontype', E.ELeaderBoardTitleRegionType),
  10: scalar('isbr', 'bool'),
  11: enumeration('titletype', E.ELeaderBoardTitleType),
};

const GuildWarTitleInfo = {
  1: scalar('region', 'string'),
  2: scalar('clanid', 'uint64'),
  3: scalar('titlecfgid', 'uint32'),
  4: scalar('leaderboardid', 'uint64'),
  5: scalar('rank', 'uint32'),
  6: scalar('expiretime', 'int64'),
  7: scalar('rewardtime', 'int64'),
  8: scalar('isequipped', 'bool'),
  9: scalar('clanname', 'string'),
};

const RankingTitleInfo = {
  1: scalar('region', 'string'),
  2: scalar('titlecfgid', 'uint32'),
  3: scalar('leaderboardid', 'uint64'),
  4: scalar('rank', 'uint32'),
  5: scalar('expiretime', 'int64'),
  6: scalar('rewardtime', 'int64'),
  7: scalar('regionname', 'string'),
  8: enumeration('regiontype', E.ELeaderBoardTitleRegionType),
  9: scalar('isbr', 'bool'),
};

const CSPeakTitleInfo = {
  1: scalar('region', 'string'),
  2: scalar('titlecfgid', 'uint32'),
  3: scalar('leaderboardid', 'uint64'),
  4: scalar('rank', 'uint32'),
  5: scalar('expiretime', 'int64'),
  6: scalar('rewardtime', 'int64'),
  7: scalar('regionname', 'string'),
  8: scalar('isbr', 'bool'),
  9: enumeration('regiontype', E.ELeaderBoardTitleRegionType),
};

const LeaderboardTitleInfo = {
  1: repeatedMessage('weaponpowertitleinfo', WeaponPowerTitleInfo),
  2: repeatedMessage('guildwartitleinfo', GuildWarTitleInfo),
  3: repeatedMessage('rankingtitleinfo', RankingTitleInfo),
  4: scalar('titlefirstreceive', 'bool'),
  5: repeatedMessage('cspeaktitleinfo', CSPeakTitleInfo),
  6: scalar('peaktitlefirstreceive', 'bool'),
};

const SocialBasicInfo = {
  1: scalar('accountid', 'uint64'),
  2: enumeration('gender', E.ESocialGender),
  3: enumeration('language', E.ESocialLanguage),
  4: enumeration('timeonline', E.ESocialTimeOnline),
  5: enumeration('timeactive', E.ESocialTimeActive),
  6: repeatedEnum('battletag', E.ESocialPlayerBattleTagID),
  7: repeatedEnum('socialtag', E.ESocialSocialTag),
  8: enumeration('modeprefer', E.ESocialModePrefer),
  9: scalar('signature', 'string'),
  10: enumeration('rankshow', E.ESocialRankShow),
  11: repeated('battletagcount', 'uint32'),
  12: scalar('signaturebanexpiretime', 'int64'),
  13: message('leaderboardtitles', LeaderboardTitleInfo),
};

const DiamondCostRes = {
  1: scalar('diamondcost', 'uint32'),
};

// ClanInfo: nama field mengikuti dump APK (proto.ClanInfo).
const ClanInfo = {
  1: scalar('clan_id', 'uint64'),
  2: scalar('clan_name', 'string'),
  3: scalar('create_at', 'uint64'),
  4: scalar('captain_id', 'uint64'),
  5: scalar('clan_level', 'uint32'),
  6: scalar('capacity', 'uint32'),
  7: scalar('member_num', 'uint32'),
  8: scalar('entry_level', 'uint32'),
  9: scalar('entry_type', 'uint32'),
  10: scalar('clan_logo', 'string'),
  11: scalar('announcement', 'string'),
  12: scalar('slogan', 'string'),
  13: scalar('region', 'string'),
  14: scalar('misc', 'string'),
  15: scalar('vice_captains', 'string'),
  16: scalar('honor_point', 'uint32'),
  17: scalar('race_point', 'uint32'),
  18: scalar('last_gain_rp_at', 'uint64'),
  19: scalar('claim_rp_award_at', 'uint64'),
  20: scalar('area_id', 'uint32'),
  21: scalar('play_style', 'uint32'),
  22: scalar('entry_rank', 'uint32'),
  23: scalar('deputy_captain', 'uint64'),
  24: scalar('clan_arms', 'uint32'),
  25: scalar('clan_badge_id', 'uint32'),
  27: scalar('entry_cs_rank', 'uint32'),
};

const CreditScoreInfoBasic = {
  1: scalar('creditscore', 'uint32'),
  2: scalar('isinit', 'bool'),
  3: enumeration('rewardstate', E.ECreditScoreRewardState),
  4: scalar('periodicsummarylikecnt', 'uint32'),
  5: scalar('periodicsummaryillegalcnt', 'uint32'),
  6: scalar('weeklymatchcnt', 'uint32'),
  7: scalar('periodicsummarystarttime', 'int64'),
  8: scalar('periodicsummaryendtime', 'int64'),
  9: enumeration('periodicsummarylevel', E.ECreditScoreSummaryLevel),
};

const AccountMMRInfo = {
  1: scalar('gamemode', 'uint32'),
  2: scalar('mmr', 'uint32'),
  3: scalar('botpoint', 'uint32'),
  4: scalar('streakwins', 'uint32'),
};

const ModeStatsSummaryInfo = {
  1: scalar('reachedheroiccnt', 'uint32'),
  2: scalar('maxscore', 'uint32'),
};

const PlayerDetailedStats = {
  1: scalar('deaths', 'uint32'),
  2: scalar('top10times', 'uint32'),
  3: scalar('topntimes', 'uint32'),
  4: scalar('distancetravelled', 'uint32'),
  5: scalar('survivaltime', 'uint32'),
  6: scalar('revives', 'uint32'),
  7: scalar('highestkills', 'uint32'),
  8: scalar('damage', 'uint32'),
  9: scalar('roadkills', 'uint32'),
  10: scalar('headshots', 'uint32'),
  11: scalar('headshotkills', 'uint32'),
  12: scalar('knockdown', 'uint32'),
  13: scalar('pickups', 'uint32'),
};

const AccountInfoWithStatsToClient = {
  1: scalar('accountid', 'uint64'),
  2: scalar('gamesplayed', 'uint32'),
  3: scalar('wins', 'uint32'),
  4: scalar('kills', 'uint32'),
  5: message('detailedstats', PlayerDetailedStats),
};

const DetailedTCStats = {
  1: scalar('mvpcount', 'uint32'),
  2: scalar('doublekills', 'uint32'),
  3: scalar('triplekills', 'uint32'),
  4: scalar('fourkills', 'uint32'),
  5: scalar('damage', 'uint32'),
  6: scalar('headshotkills', 'uint32'),
  7: scalar('knockdowns', 'uint32'),
  8: scalar('revivals', 'uint32'),
  9: scalar('assists', 'uint32'),
  10: scalar('deaths', 'uint32'),
  11: scalar('streakwins', 'uint32'),
  12: scalar('throwingkills', 'uint32'),
  13: scalar('onegamemostdamage', 'uint32'),
  14: scalar('onegamemostkills', 'uint32'),
  15: scalar('ratingpoints', 'double'),
  16: scalar('ratingenabledgames', 'uint32'),
  17: scalar('headshotcount', 'uint32'),
  18: scalar('hitcount', 'uint32'),
};

const AccountInfoWithTCStats = {
  1: scalar('accountid', 'uint64'),
  2: scalar('gamesplayed', 'uint32'),
  3: scalar('wins', 'uint32'),
  4: scalar('kills', 'uint32'),
  5: message('detailedstats', DetailedTCStats),
};

// ---------------------------------------------------------------------------
// Response schemas
// ---------------------------------------------------------------------------

export const SCHEMAS = {
  PlayerPersonalShow: {
    1: message('basicinfo', AccountInfoBasic),
    2: message('profileinfo', AvatarProfile),
    3: scalar('rankingleaderboardpos', 'int32'),
    4: repeatedMessage('news', AccountNews),
    5: repeatedMessage('historyepinfo', BasicEPInfo),
    6: message('clanbasicinfo', ClanInfoBasic),
    7: message('captainbasicinfo', AccountInfoBasic),
    8: message('petinfo', PetInfo),
    9: message('socialinfo', SocialBasicInfo),
    10: message('diamondcostres', DiamondCostRes),
    11: message('creditscoreinfo', CreditScoreInfoBasic),
    12: enumeration('preveterantype', E.EAttendancePreVeteranActionType),
    13: repeatedMessage('mmrlist', AccountMMRInfo),
    14: message('modestatssummaryinfo', ModeStatsSummaryInfo),
  },
  PlayerStats: {
    1: message('solostats', AccountInfoWithStatsToClient),
    2: message('duostats', AccountInfoWithStatsToClient),
    3: message('quadstats', AccountInfoWithStatsToClient),
  },
  PlayerCSStats: {
    1: message('csstats', AccountInfoWithTCStats),
  },
  SearchAccountByName: {
    1: repeatedMessage('infos', AccountInfoBasic),
  },
  ClanInfo,
  ClanSearch: {
    1: repeatedMessage('infos', ClanInfo),
  },
  FriendIDs: {
    1: repeated('account_ids', 'uint64'),
  },
};
