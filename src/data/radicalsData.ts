export type RadicalIllustrationKey =
  | 'person'
  | 'water'
  | 'mouth'
  | 'speech'
  | 'woman'
  | 'wood'
  | 'grass'
  | 'sun'
  | 'moon'
  | 'heart'
  | 'hand'
  | 'walk-road'
  | 'roof'
  | 'food'
  | 'eye'
  | 'vehicle'
  | 'gate'
  | 'rain'
  | 'shell'
  | 'stride';

export type RadicalPositionTag =
  | 'Left'
  | 'Top'
  | 'Bottom'
  | 'Enclosure'
  | 'Flexible';

export interface RadicalDrillChar {
  char: string;
  pinyin: string;
  meaning: string;
  wordExample?: string;
  wordPinyin?: string;
  wordMeaning?: string;
}

export interface RadicalItem {
  id: string;
  /** Primary radical form displayed (e.g. '氵', '口', '艹', '亻') */
  radical: string;
  /** Standalone or base character when the radical changes shape in compounds */
  standaloneForm?: string;
  /** Positional variant label describing where and how the radical appears */
  positionalLabel: string;
  /** Compact position classification */
  positionTag: RadicalPositionTag;
  /** Standard Pinyin pronunciation / name */
  pinyin: string;
  /** Concise English radical title */
  nameEn: string;
  /** Descriptive English semantic domain */
  meaningEn: string;
  /** Concise label used as the multiple-choice option in meaning drills */
  shortMeaning: string;
  /** English visual mnemonic connecting shape to meaning */
  memoryTip: string;
  /** Concise English feedback explanation shown after answering a drill question */
  explanation: string;
  /** Key mapping to the custom SVG illustration */
  illustrationKey: RadicalIllustrationKey;
  /** Verified HSK 3.0 Level 1 curriculum characters genuinely containing this radical */
  matchChars: string[];
  /** Curated additional verified HSK characters for rich multi-select drill sets */
  bonusDrillChars: RadicalDrillChar[];
}

export const HSK_RADICALS_DATA: RadicalItem[] = [
  {
    id: 'rad-ren',
    radical: '亻',
    standaloneForm: '人',
    positionalLabel: 'Left-side variant of 人 (dān rén páng)',
    positionTag: 'Left',
    pinyin: 'rén',
    nameEn: 'Person',
    meaningEn: 'Person & Human Actions',
    shortMeaning: 'Person / Human',
    memoryTip:
      'Picture a person standing upright in side profile: a slanted shoulder stroke leaning into a straight standing leg on the left side of a character.',
    explanation:
      'The left-side radical 亻 is the compressed form of 人 (rén, person). Characters containing 亻 relate to people, pronouns, or human actions such as 你 (you), 他 (he), and 做 (to do).',
    illustrationKey: 'person',
    matchChars: ['你', '们', '他', '休', '作', '做', '住', '件', '便', '什', '候'],
    bonusDrillChars: [
      { char: '位', pinyin: 'wèi', meaning: 'polite measure word for people', wordExample: '一位', wordPinyin: 'yī wèi', wordMeaning: 'one (respected person)' },
      { char: '低', pinyin: 'dī', meaning: 'low', wordExample: '很低', wordPinyin: 'hěn dī', wordMeaning: 'very low' },
      { char: '代', pinyin: 'dài', meaning: 'era / replace', wordExample: '时代', wordPinyin: 'shídài', wordMeaning: 'era / age' },
      { char: '化', pinyin: 'huà', meaning: 'transform / change', wordExample: '变化', wordPinyin: 'biànhuà', wordMeaning: 'change' },
    ],
  },
  {
    id: 'rad-shui',
    radical: '氵',
    standaloneForm: '水',
    positionalLabel: 'Left-side three-drop variant of 水 (sān diǎn shuǐ)',
    positionTag: 'Left',
    pinyin: 'shuǐ',
    nameEn: 'Water',
    meaningEn: 'Water, Liquids & Flow',
    shortMeaning: 'Water / Liquid',
    memoryTip:
      'Three falling droplets stacked along the left edge (two downward dots and an upward flick) — a compressed drawing of flowing water (水).',
    explanation:
      'The three-drop radical 氵 comes from 水 (shuǐ, water) and always sits on the left. It signals liquids, washing, or bodies of water as in 汤 (soup), 洗 (wash), 海 (sea), and 汉 (Han river / Chinese).',
    illustrationKey: 'water',
    matchChars: ['没', '法', '汉', '漂'],
    bonusDrillChars: [
      { char: '汤', pinyin: 'tāng', meaning: 'soup / broth', wordExample: '鸡蛋汤', wordPinyin: 'jīdàn tāng', wordMeaning: 'egg drop soup' },
      { char: '洗', pinyin: 'xǐ', meaning: 'to wash', wordExample: '洗手', wordPinyin: 'xǐshǒu', wordMeaning: 'to wash hands' },
      { char: '海', pinyin: 'hǎi', meaning: 'sea / ocean', wordExample: '大海', wordPinyin: 'dàhǎi', wordMeaning: 'the ocean' },
      { char: '汽', pinyin: 'qì', meaning: 'steam / vapor', wordExample: '汽车', wordPinyin: 'qìchē', wordMeaning: 'car / automobile' },
    ],
  },
  {
    id: 'rad-kou',
    radical: '口',
    positionalLabel: 'Left-side, top, bottom, or standalone (kǒu zì páng)',
    positionTag: 'Flexible',
    pinyin: 'kǒu',
    nameEn: 'Mouth',
    meaningEn: 'Mouth, Eating & Speech Sounds',
    shortMeaning: 'Mouth / Eating / Sound',
    memoryTip:
      'A clean square box depicting an open mouth — whenever you see 口, think of eating, drinking, speaking, calling, or sentence-final spoken particles.',
    explanation:
      'The mouth radical 口 appears in characters tied to eating, drinking, vocal sounds, and spoken particles like 吃 (eat), 喝 (drink), 唱 (sing), and 吗 (question particle).',
    illustrationKey: 'mouth',
    matchChars: [
      '口', '叫', '吗', '呢', '吃', '喝', '唱', '听', '问', '吧', '喂', '哪',
      '哥', '同', '喜', '售', '员', '号', '商', '回', '只', '和', '可', '知',
      '名', '司', '客',
    ],
    bonusDrillChars: [
      { char: '味', pinyin: 'wèi', meaning: 'taste / flavor', wordExample: '味道', wordPinyin: 'wèidào', wordMeaning: 'taste / flavor' },
      { char: '响', pinyin: 'xiǎng', meaning: 'sound / loud', wordExample: '响声', wordPinyin: 'xiǎngshēng', wordMeaning: 'noise / sound' },
      { char: '吹', pinyin: 'chuī', meaning: 'to blow', wordExample: '吹风', wordPinyin: 'chuīfēng', wordMeaning: 'to blow wind' },
    ],
  },
  {
    id: 'rad-cao',
    radical: '艹',
    standaloneForm: '草',
    positionalLabel: 'Top-side variant of 草 (cǎo zì tóu)',
    positionTag: 'Top',
    pinyin: 'cǎo',
    nameEn: 'Grass / Plant',
    meaningEn: 'Grass, Plants & Herbs',
    shortMeaning: 'Grass / Plant',
    memoryTip:
      'Two fresh green sprouts pushing up through a horizontal line of soil at the very top of the character.',
    explanation:
      'The grass-top radical 艹 sits above characters associated with vegetation, vegetables, tea, flowers, or herbal medicine — such as 菜 (vegetable), 茶 (tea), 苹 (apple), and 药 (medicine).',
    illustrationKey: 'grass',
    matchChars: ['菜', '茶', '苹', '药'],
    bonusDrillChars: [
      { char: '花', pinyin: 'huā', meaning: 'flower', wordExample: '鲜花', wordPinyin: 'xiānhuā', wordMeaning: 'fresh flowers' },
      { char: '英', pinyin: 'yīng', meaning: 'blossom / English', wordExample: '英语', wordPinyin: 'Yīngyǔ', wordMeaning: 'English language' },
      { char: '蓝', pinyin: 'lán', meaning: 'blue (indigo plant)', wordExample: '蓝色', wordPinyin: 'lánsè', wordMeaning: 'blue color' },
      { char: '芽', pinyin: 'yá', meaning: 'sprout / bud', wordExample: '豆芽', wordPinyin: 'dòuyá', wordMeaning: 'bean sprouts' },
    ],
  },
  {
    id: 'rad-yan',
    radical: '讠',
    standaloneForm: '言',
    positionalLabel: 'Left-side variant of 言 (yán zì páng)',
    positionTag: 'Left',
    pinyin: 'yán',
    nameEn: 'Speech',
    meaningEn: 'Speech, Language & Words',
    shortMeaning: 'Speech / Words',
    memoryTip:
      'A single dot floating above a bent hook — the streamlined simplified form of 言 (yán, words), evoking spoken ideas rising from the mouth.',
    explanation:
      'The speech radical 讠 is the simplified left-side form of 言 (words). It anchors language and communication verbs like 说 (speak), 话 (speech), 读 (read), 请 (please), and 语 (language).',
    illustrationKey: 'speech',
    matchChars: ['请', '谢', '说', '话', '认', '识', '读', '课', '谁', '语'],
    bonusDrillChars: [
      { char: '讲', pinyin: 'jiǎng', meaning: 'to explain / speak', wordExample: '讲话', wordPinyin: 'jiǎnghuà', wordMeaning: 'to give a talk' },
      { char: '记', pinyin: 'jì', meaning: 'to remember / record', wordExample: '日记', wordPinyin: 'rìjì', wordMeaning: 'diary' },
      { char: '试', pinyin: 'shì', meaning: 'to try / test', wordExample: '考试', wordPinyin: 'kǎoshì', wordMeaning: 'exam / test' },
    ],
  },
  {
    id: 'rad-nv',
    radical: '女',
    positionalLabel: 'Left-side, bottom, or standalone (nǚ zì páng)',
    positionTag: 'Left',
    pinyin: 'nǚ',
    nameEn: 'Woman',
    meaningEn: 'Woman, Family & Grace',
    shortMeaning: 'Woman / Female',
    memoryTip:
      'Originated from a graceful kneeling figure with folded arms — look for 女 on the left of family terms and feminine pronouns.',
    explanation:
      'The woman radical 女 appears in female family members, pronouns, and traditional concepts of warmth or harmony: 她 (she), 妈 (mom), 姐 (older sister), 妹 (younger sister), and 好 (good).',
    illustrationKey: 'woman',
    matchChars: ['女', '她', '好', '妈', '姐', '妹', '奶'],
    bonusDrillChars: [
      { char: '姓', pinyin: 'xìng', meaning: 'surname / family name', wordExample: '贵姓', wordPinyin: 'guìxìng', wordMeaning: 'honorable surname' },
      { char: '妇', pinyin: 'fù', meaning: 'woman / wife', wordExample: '夫妇', wordPinyin: 'fūfù', wordMeaning: 'married couple' },
      { char: '姨', pinyin: 'yí', meaning: 'aunt', wordExample: '阿姨', wordPinyin: 'āyí', wordMeaning: 'auntie' },
    ],
  },
  {
    id: 'rad-mu',
    radical: '木',
    positionalLabel: 'Left-side, bottom, or standalone (mù zì páng)',
    positionTag: 'Flexible',
    pinyin: 'mù',
    nameEn: 'Wood / Tree',
    meaningEn: 'Trees, Wood & Furniture',
    shortMeaning: 'Wood / Tree',
    memoryTip:
      'A straight vertical trunk with outstretched horizontal branches above and two roots spreading out below.',
    explanation:
      'The wood radical 木 identifies trees, wooden furniture, and items historically crafted from timber: 桌 (table), 椅 (chair), 床 (bed), 杯 (cup), and 校 (school).',
    illustrationKey: 'wood',
    matchChars: ['桌', '椅', '本', '校', '机', '休', '杯', '样', '果', '来', '床'],
    bonusDrillChars: [
      { char: '树', pinyin: 'shù', meaning: 'tree', wordExample: '大树', wordPinyin: 'dàshù', wordMeaning: 'big tree' },
      { char: '林', pinyin: 'lín', meaning: 'forest / woods', wordExample: '树林', wordPinyin: 'shùlín', wordMeaning: 'woodland' },
      { char: '桥', pinyin: 'qiáo', meaning: 'bridge', wordExample: '大桥', wordPinyin: 'dàqiáo', wordMeaning: 'large bridge' },
    ],
  },
  {
    id: 'rad-ri',
    radical: '日',
    positionalLabel: 'Left-side, top, or standalone (rì zì páng)',
    positionTag: 'Flexible',
    pinyin: 'rì',
    nameEn: 'Sun / Day',
    meaningEn: 'Sun, Time & Daylight',
    shortMeaning: 'Sun / Time',
    memoryTip:
      'A tall rectangular window framing the sun with a single glowing horizontal beam across the middle.',
    explanation:
      'The sun radical 日 signals sunlight, brightness, and time intervals — found in 明 (bright / tomorrow), 早 (morning), 晚 (evening), 时 (time), and 昨 (yesterday).',
    illustrationKey: 'sun',
    matchChars: ['日', '明', '时', '早', '晚', '星', '昨', '是', '间', '影'],
    bonusDrillChars: [
      { char: '晒', pinyin: 'shài', meaning: 'to bask in sunlight', wordExample: '晒太阳', wordPinyin: 'shài tàiyáng', wordMeaning: 'to sunbathe' },
      { char: '暖', pinyin: 'nuǎn', meaning: 'warm', wordExample: '暖和', wordPinyin: 'nuǎnhuo', wordMeaning: 'nice and warm' },
      { char: '春', pinyin: 'chūn', meaning: 'springtime', wordExample: '春天', wordPinyin: 'chūntiān', wordMeaning: 'spring season' },
    ],
  },
  {
    id: 'rad-yue',
    radical: '月',
    positionalLabel: 'Left-side, right-side, or standalone (yuè zì páng)',
    positionTag: 'Flexible',
    pinyin: 'yuè',
    nameEn: 'Moon / Body',
    meaningEn: 'Moon, Months & Body Parts',
    shortMeaning: 'Moon / Body',
    memoryTip:
      'A tall crescent silhouette with two inner bars — representing both the moon (月) in calendar terms and the simplified flesh/body radical (肉) in anatomy words.',
    explanation:
      'The radical 月 carries two historic origins: moon/time (月 month, 期 period, 明 bright) and body/flesh (脑 brain, 脸 face, 脚 foot).',
    illustrationKey: 'moon',
    matchChars: ['月', '明', '期', '朋', '脑', '服', '能', '有', '胡'],
    bonusDrillChars: [
      { char: '胖', pinyin: 'pàng', meaning: 'plump / chubby', wordExample: '有点胖', wordPinyin: 'yǒudiǎn pàng', wordMeaning: 'a bit chubby' },
      { char: '脸', pinyin: 'liǎn', meaning: 'face', wordExample: '洗脸', wordPinyin: 'xǐliǎn', wordMeaning: 'to wash one’s face' },
      { char: '脚', pinyin: 'jiǎo', meaning: 'foot', wordExample: '双脚', wordPinyin: 'shuāngjiǎo', wordMeaning: 'both feet' },
    ],
  },
  {
    id: 'rad-xin',
    radical: '心 / 忄',
    standaloneForm: '心',
    positionalLabel: 'Bottom form 心 or left-side standing variant 忄 (shù xīn páng)',
    positionTag: 'Flexible',
    pinyin: 'xīn',
    nameEn: 'Heart / Mind',
    meaningEn: 'Heart, Emotions & Thought',
    shortMeaning: 'Heart / Emotion',
    memoryTip:
      'At the bottom it curves like an open heart chamber (心); on the left side it stands upright as a vertical stroke flanked by two pulsing dots (忄).',
    explanation:
      'Whether written as 心 at the base or 忄 on the left, this radical denotes thoughts, moods, and inner states — as in 想 (think / miss), 忙 (busy), 您 (respectful you), and 息 (rest).',
    illustrationKey: 'heart',
    matchChars: ['您', '想', '忙', '怎', '息'],
    bonusDrillChars: [
      { char: '快', pinyin: 'kuài', meaning: 'fast / joyful', wordExample: '快乐', wordPinyin: 'kuàilè', wordMeaning: 'happy / joyful' },
      { char: '情', pinyin: 'qíng', meaning: 'feeling / emotion', wordExample: '心情', wordPinyin: 'xīnqíng', wordMeaning: 'mood' },
      { char: '怕', pinyin: 'pà', meaning: 'to fear / be afraid', wordExample: '害怕', wordPinyin: 'hàipà', wordMeaning: 'afraid' },
    ],
  },
  {
    id: 'rad-shou',
    radical: '扌',
    standaloneForm: '手',
    positionalLabel: 'Left-side variant of 手 (tí shǒu páng)',
    positionTag: 'Left',
    pinyin: 'shǒu',
    nameEn: 'Hand',
    meaningEn: 'Hand & Physical Actions',
    shortMeaning: 'Hand / Action',
    memoryTip:
      'A sleek upright hand with an upward flicking stroke on the left — a compact version of 手 (shǒu, hand) ready to push, pull, hit, or catch.',
    explanation:
      'The left-side hand radical 扌 marks physical actions done with the hands, such as 打 (hit / play / call), 找 (look for), 接 (catch / pick up), and 拉 (pull).',
    illustrationKey: 'hand',
    matchChars: ['打', '找', '接'],
    bonusDrillChars: [
      { char: '拉', pinyin: 'lā', meaning: 'to pull', wordExample: '拉门', wordPinyin: 'lāmén', wordMeaning: 'to pull a door' },
      { char: '拍', pinyin: 'pāi', meaning: 'to clap / take a photo', wordExample: '拍照', wordPinyin: 'pāizhào', wordMeaning: 'to take photos' },
      { char: '把', pinyin: 'bǎ', meaning: 'to grasp / hold', wordExample: '一把', wordPinyin: 'yī bǎ', wordMeaning: 'a handful / one (chair)' },
      { char: '抱', pinyin: 'bào', meaning: 'to hug / hold', wordExample: '拥抱', wordPinyin: 'yōngbào', wordMeaning: 'to embrace' },
    ],
  },
  {
    id: 'rad-zouzhi',
    radical: '辶',
    positionalLabel: 'Left-and-bottom wrapping radical (zǒu zhī páng)',
    positionTag: 'Enclosure',
    pinyin: 'chuò',
    nameEn: 'Road / Movement',
    meaningEn: 'Travel, Roads & Distance',
    shortMeaning: 'Road / Travel',
    memoryTip:
      'Looks like a winding scooter path or stepping footprints curving down the left side and sweeping underneath the character like a road.',
    explanation:
      'The road radical 辶 cradles characters connected to travel, routes, distance, or motion: 道 (road / way), 边 (side / edge), 这 (this), 还 (return / still), and 远 (far).',
    illustrationKey: 'walk-road',
    matchChars: ['这', '边', '还', '道'],
    bonusDrillChars: [
      { char: '远', pinyin: 'yuǎn', meaning: 'far / distant', wordExample: '很远', wordPinyin: 'hěn yuǎn', wordMeaning: 'very far' },
      { char: '近', pinyin: 'jìn', meaning: 'near / close', wordExample: '附近', wordPinyin: 'fùjìn', wordMeaning: 'nearby' },
      { char: '过', pinyin: 'guò', meaning: 'to cross / pass', wordExample: '过去', wordPinyin: 'guòqù', wordMeaning: 'to go over / past' },
      { char: '进', pinyin: 'jìn', meaning: 'to enter', wordExample: '进来', wordPinyin: 'jìnlái', wordMeaning: 'to come in' },
    ],
  },
  {
    id: 'rad-baogai',
    radical: '宀',
    positionalLabel: 'Top roof radical (bǎo gài tóu)',
    positionTag: 'Top',
    pinyin: 'mián',
    nameEn: 'Roof / Shelter',
    meaningEn: 'Roofs, Homes & Safety',
    shortMeaning: 'Roof / Home',
    memoryTip:
      'A peaked chimney dot resting atop a wide sheltering roof canopy covering everything underneath.',
    explanation:
      'The roof radical 宀 caps characters related to housing, hospitality, and security — including 家 (home / family), 客 (guest), 安 (peace / safe), and 字 (written character nurtured under a roof).',
    illustrationKey: 'roof',
    matchChars: ['家', '客', '安', '宜', '字', '它'],
    bonusDrillChars: [
      { char: '室', pinyin: 'shì', meaning: 'room / chamber', wordExample: '教室', wordPinyin: 'jiàoshì', wordMeaning: 'classroom' },
      { char: '宝', pinyin: 'bǎo', meaning: 'treasure', wordExample: '宝贝', wordPinyin: 'bǎobèi', wordMeaning: 'treasure / darling' },
      { char: '定', pinyin: 'dìng', meaning: 'settled / certain', wordExample: '一定', wordPinyin: 'yīdìng', wordMeaning: 'definitely' },
    ],
  },
  {
    id: 'rad-shi',
    radical: '饣',
    standaloneForm: '食',
    positionalLabel: 'Left-side variant of 食 (shí zì páng)',
    positionTag: 'Left',
    pinyin: 'shí',
    nameEn: 'Food / Meal',
    meaningEn: 'Food, Meals & Appetite',
    shortMeaning: 'Food / Meal',
    memoryTip:
      'A simplified left-side form of 食 (shí, food) — picture a lid lifted slightly over a bowl of warm rice.',
    explanation:
      'The food radical 饣 always sits on the left and marks meals, snacks, hunger, and nourishment: 饭 (meal / cooked rice), 饺 (dumpling), 饿 (hungry), and 饱 (full).',
    illustrationKey: 'food',
    matchChars: ['饭', '饺'],
    bonusDrillChars: [
      { char: '饿', pinyin: 'è', meaning: 'hungry', wordExample: '很饿', wordPinyin: 'hěn è', wordMeaning: 'very hungry' },
      { char: '饱', pinyin: 'bǎo', meaning: 'full (from eating)', wordExample: '吃饱', wordPinyin: 'chībǎo', wordMeaning: 'to eat one’s fill' },
      { char: '饮', pinyin: 'yǐn', meaning: 'drink / beverage', wordExample: '饮料', wordPinyin: 'yǐnliào', wordMeaning: 'beverage / drink' },
      { char: '饼', pinyin: 'bǐng', meaning: 'flatbread / pastry', wordExample: '月饼', wordPinyin: 'yuèbǐng', wordMeaning: 'mooncake' },
    ],
  },
  {
    id: 'rad-mu-eye',
    radical: '目',
    positionalLabel: 'Left-side, bottom, or standalone (mù zì páng)',
    positionTag: 'Flexible',
    pinyin: 'mù',
    nameEn: 'Eye',
    meaningEn: 'Eyes, Vision & Sleep',
    shortMeaning: 'Eye / Vision',
    memoryTip:
      'Originally a sideways eye with an iris inside, rotated upright into a tall rectangle with two horizontal lines dividing it into three sections.',
    explanation:
      'The eye radical 目 appears in words for seeing, sleeping, and observation: 看 (look — hand shading an eye), 睡 (sleep), 真 (true / clear sight), and 眼 (eye).',
    illustrationKey: 'eye',
    matchChars: ['看', '睡', '真'],
    bonusDrillChars: [
      { char: '眼', pinyin: 'yǎn', meaning: 'eye', wordExample: '眼睛', wordPinyin: 'yǎnjing', wordMeaning: 'eyes' },
      { char: '盯', pinyin: 'dīng', meaning: 'to stare closely at', wordExample: '盯着', wordPinyin: 'dīngzhe', wordMeaning: 'staring at' },
      { char: '盼', pinyin: 'pàn', meaning: 'to look forward to', wordExample: '期盼', wordPinyin: 'qīpàn', wordMeaning: 'to look forward to' },
    ],
  },
  {
    id: 'rad-che',
    radical: '车',
    positionalLabel: 'Left-side or standalone (chē zì páng)',
    positionTag: 'Left',
    pinyin: 'chē',
    nameEn: 'Vehicle / Wheel',
    meaningEn: 'Vehicles, Wheels & Transport',
    shortMeaning: 'Vehicle / Wheel',
    memoryTip:
      'A top-down diagram of an ancient wheeled cart: a central axle crossing the horizontal frame of the carriage.',
    explanation:
      'The vehicle radical 车 stands alone as 车 (vehicle / car) and appears on the left of wheeled or load-related words like 辆 (vehicle classifier), 轮 (wheel), and 轻 (lightweight).',
    illustrationKey: 'vehicle',
    matchChars: ['车'],
    bonusDrillChars: [
      { char: '轻', pinyin: 'qīng', meaning: 'light in weight', wordExample: '轻松', wordPinyin: 'qīngsōng', wordMeaning: 'light / relaxed' },
      { char: '软', pinyin: 'ruǎn', meaning: 'soft / supple', wordExample: '软件', wordPinyin: 'ruǎnjiàn', wordMeaning: 'software' },
      { char: '辆', pinyin: 'liàng', meaning: 'measure word for vehicles', wordExample: '一辆车', wordPinyin: 'yī liàng chē', wordMeaning: 'one car' },
      { char: '轮', pinyin: 'lún', meaning: 'wheel / turn', wordExample: '轮船', wordPinyin: 'lúnchuán', wordMeaning: 'steamship' },
    ],
  },
  {
    id: 'rad-men',
    radical: '门',
    positionalLabel: 'Outer doorway frame or right-side (mén zì kuàng)',
    positionTag: 'Enclosure',
    pinyin: 'mén',
    nameEn: 'Door / Gate',
    meaningEn: 'Doors, Rooms & Openings',
    shortMeaning: 'Door / Gate',
    memoryTip:
      'Two tall swinging door panels forming an archway frame — whatever sits inside the doorway tells the story (a mouth 口 asking a question at the door becomes 问).',
    explanation:
      'The gate radical 门 represents doors, spaces, and sound-borrowing compounds: 问 (ask — mouth at the gate), 间 (room / space — sun shining through a gate), and 们 (plural marker).',
    illustrationKey: 'gate',
    matchChars: ['问', '间', '们'],
    bonusDrillChars: [
      { char: '门', pinyin: 'mén', meaning: 'door / gate', wordExample: '门口', wordPinyin: 'ménkǒu', wordMeaning: 'doorway / entrance' },
      { char: '闻', pinyin: 'wén', meaning: 'to hear / smell', wordExample: '新闻', wordPinyin: 'xīnwén', wordMeaning: 'news' },
      { char: '闭', pinyin: 'bì', meaning: 'to close / shut', wordExample: '关闭', wordPinyin: 'guānbì', wordMeaning: 'to shut down' },
      { char: '闪', pinyin: 'shǎn', meaning: 'flash / lightning', wordExample: '闪电', wordPinyin: 'shǎndiàn', wordMeaning: 'lightning' },
    ],
  },
  {
    id: 'rad-yu',
    radical: '雨',
    positionalLabel: 'Top weather canopy or standalone (yǔ zì tóu)',
    positionTag: 'Top',
    pinyin: 'yǔ',
    nameEn: 'Rain / Weather',
    meaningEn: 'Rain, Snow & Sky Phenomena',
    shortMeaning: 'Rain / Weather',
    memoryTip:
      'A flat cloud line across the top with four visible rain droplets falling inside a sky frame.',
    explanation:
      'The rain radical 雨 sits atop characters describing precipitation and weather phenomena — such as 雨 (rain), 雪 (snow), 雷 (thunder), and 雾 (fog).',
    illustrationKey: 'rain',
    matchChars: ['雨', '雪'],
    bonusDrillChars: [
      { char: '零', pinyin: 'líng', meaning: 'zero / drizzle', wordExample: '零下', wordPinyin: 'língxià', wordMeaning: 'below zero' },
      { char: '雷', pinyin: 'léi', meaning: 'thunder', wordExample: '打雷', wordPinyin: 'dǎléi', wordMeaning: 'to thunder' },
      { char: '雾', pinyin: 'wù', meaning: 'fog / mist', wordExample: '大雾', wordPinyin: 'dàwù', wordMeaning: 'heavy fog' },
      { char: '震', pinyin: 'zhèn', meaning: 'shake / quake', wordExample: '地震', wordPinyin: 'dìzhèn', wordMeaning: 'earthquake' },
    ],
  },
  {
    id: 'rad-bei',
    radical: '贝',
    positionalLabel: 'Left-side, bottom, or standalone (bèi zì páng)',
    positionTag: 'Flexible',
    pinyin: 'bèi',
    nameEn: 'Shell / Value',
    meaningEn: 'Money, Trade & Value',
    shortMeaning: 'Money / Value',
    memoryTip:
      'A stylized cowrie shell resting on two small legs — ancient China used cowrie shells as currency before metal coins.',
    explanation:
      'Because cowrie shells served as early money, the shell radical 贝 signals price, goods, or value — appearing in 贵 (expensive), 货 (goods / merchandise), 员 (staff / member), and 费 (fee).',
    illustrationKey: 'shell',
    matchChars: ['贵', '货', '员'],
    bonusDrillChars: [
      { char: '费', pinyin: 'fèi', meaning: 'fee / cost', wordExample: '学费', wordPinyin: 'xuéfèi', wordMeaning: 'tuition fee' },
      { char: '财', pinyin: 'cái', meaning: 'wealth / finance', wordExample: '财富', wordPinyin: 'cáifù', wordMeaning: 'wealth' },
      { char: '贫', pinyin: 'pín', meaning: 'poor / scarce', wordExample: '贫穷', wordPinyin: 'pínqióng', wordMeaning: 'impoverished' },
      { char: '质', pinyin: 'zhì', meaning: 'quality / nature', wordExample: '质量', wordPinyin: 'zhìliàng', wordMeaning: 'quality' },
    ],
  },
  {
    id: 'rad-zou',
    radical: '走',
    positionalLabel: 'Bottom-left wrapping radical (zǒu zì dǐ)',
    positionTag: 'Enclosure',
    pinyin: 'zǒu',
    nameEn: 'Walk / Stride',
    meaningEn: 'Walking, Rising & Moving Quickly',
    shortMeaning: 'Walk / Stride',
    memoryTip:
      'A striding figure with a long sweeping leg stretched along the bottom to support the rest of the character.',
    explanation:
      'The walking radical 走 wraps along the left and bottom of action characters involving rising, surpassing, or hurrying — such as 起 (get up / rise), 超 (super / exceed, as in 超市), and 赶 (hurry).',
    illustrationKey: 'stride',
    matchChars: ['起', '超'],
    bonusDrillChars: [
      { char: '走', pinyin: 'zǒu', meaning: 'to walk / leave', wordExample: '走路', wordPinyin: 'zǒulù', wordMeaning: 'to walk' },
      { char: '赶', pinyin: 'gǎn', meaning: 'to hurry / catch up', wordExample: '赶快', wordPinyin: 'gǎnkuài', wordMeaning: 'hurry up' },
      { char: '越', pinyin: 'yuè', meaning: 'to cross / more and more', wordExample: '越来越', wordPinyin: 'yuèláiyuè', wordMeaning: 'more and more' },
      { char: '趁', pinyin: 'chèn', meaning: 'while / take advantage of', wordExample: '趁早', wordPinyin: 'chènzǎo', wordMeaning: 'as early as possible' },
    ],
  },
];
