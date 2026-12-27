export const APP_NAME = '言い訳ビルド';

export const GAUGE_MAX = 100;
export const INITIAL_CREDIBILITY = 100;

export const MAX_CARDS_PER_TURN = 2;
export const HAND_NORMAL_COUNT = 4;
export const HAND_BOLD_COUNT = 2;

export const TEXT_MIN_LENGTH = 2;
export const TEXT_MAX_LENGTH = 200;

/** 1ターンで怒りが下がる最大幅。出したカードのうち一番強いもので決まる */
export const MAX_ANGER_DROP = { none: 12, normal: 18, bold: 35 } as const;
export const MAX_ANGER_RISE = 30;
export const MAX_CREDIBILITY_LOSS = 45;
export const MAX_CREDIBILITY_GAIN = 5;
/** 矛盾を指摘されたターンは、最低でもこれだけ信用が減る */
export const MIN_CONTRADICTION_LOSS = 15;
/** 強引な嘘は、矛盾がなくても信用を削る */
export const BOLD_CARD_COST = 8;

/** 弱点を突いたときに、追加で下がる怒り */
export const WEAKNESS_BONUS = 12;

export const RANK_S = { credibility: 65, anger: 10 } as const;
export const RANK_A_CREDIBILITY = 45;
