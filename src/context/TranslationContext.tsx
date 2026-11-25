import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';

export interface LanguageOption {
  code: string;
  shortCode: string;
  name: string;
  nativeName: string;
  rtl?: boolean;
  aliases?: string[];
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  // Primary global languages pinned at top for fast access
  { code: 'en', shortCode: 'EN', name: 'English', nativeName: 'English' },
  { code: 'es', shortCode: 'ES', name: 'Spanish', nativeName: 'Español' },
  { code: 'fr', shortCode: 'FR', name: 'French', nativeName: 'Français' },
  { code: 'de', shortCode: 'DE', name: 'German', nativeName: 'Deutsch' },
  { code: 'pt', shortCode: 'PT', name: 'Portuguese', nativeName: 'Português' },
  { code: 'ar', shortCode: 'AR', name: 'Arabic', nativeName: 'العربية', rtl: true },
  { code: 'zh-CN', shortCode: 'ZH', name: 'Chinese (Simplified)', nativeName: '简体中文', aliases: ['zh', 'mandarin'] },
  { code: 'zh-TW', shortCode: 'ZT', name: 'Chinese (Traditional)', nativeName: '繁體中文', aliases: ['cantonese'] },
  { code: 'ja', shortCode: 'JA', name: 'Japanese', nativeName: '日本語' },
  { code: 'ko', shortCode: 'KO', name: 'Korean', nativeName: '한국어' },
  { code: 'ru', shortCode: 'RU', name: 'Russian', nativeName: 'Русский' },
  { code: 'it', shortCode: 'IT', name: 'Italian', nativeName: 'Italiano' },
  { code: 'tr', shortCode: 'TR', name: 'Turkish', nativeName: 'Türkçe' },
  { code: 'nl', shortCode: 'NL', name: 'Dutch', nativeName: 'Nederlands' },
  { code: 'hi', shortCode: 'HI', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'id', shortCode: 'ID', name: 'Indonesian', nativeName: 'Bahasa Indonesia' },
  { code: 'vi', shortCode: 'VI', name: 'Vietnamese', nativeName: 'Tiếng Việt' },
  { code: 'pl', shortCode: 'PL', name: 'Polish', nativeName: 'Polski' },
  { code: 'uk', shortCode: 'UK', name: 'Ukrainian', nativeName: 'Українська' },

  // All remaining world languages (A–Z)
  { code: 'af', shortCode: 'AF', name: 'Afrikaans', nativeName: 'Afrikaans' },
  { code: 'sq', shortCode: 'SQ', name: 'Albanian', nativeName: 'Shqip' },
  { code: 'am', shortCode: 'AM', name: 'Amharic', nativeName: 'አማርኛ' },
  { code: 'hy', shortCode: 'HY', name: 'Armenian', nativeName: 'Հայերեն' },
  { code: 'as', shortCode: 'AS', name: 'Assamese', nativeName: 'অসমীয়া' },
  { code: 'ay', shortCode: 'AY', name: 'Aymara', nativeName: 'Aymar aru' },
  { code: 'az', shortCode: 'AZ', name: 'Azerbaijani', nativeName: 'Azərbaycan' },
  { code: 'bm', shortCode: 'BM', name: 'Bambara', nativeName: 'Bamanankan' },
  { code: 'eu', shortCode: 'EU', name: 'Basque', nativeName: 'Euskara' },
  { code: 'be', shortCode: 'BE', name: 'Belarusian', nativeName: 'Беларуская' },
  { code: 'bn', shortCode: 'BN', name: 'Bengali', nativeName: 'বাংলা' },
  { code: 'bho', shortCode: 'BH', name: 'Bhojpuri', nativeName: 'भोजपुरी' },
  { code: 'bs', shortCode: 'BS', name: 'Bosnian', nativeName: 'Bosanski' },
  { code: 'bg', shortCode: 'BG', name: 'Bulgarian', nativeName: 'Български' },
  { code: 'ca', shortCode: 'CA', name: 'Catalan', nativeName: 'Català' },
  { code: 'ceb', shortCode: 'CB', name: 'Cebuano', nativeName: 'Cebuano' },
  { code: 'ny', shortCode: 'NY', name: 'Chichewa', nativeName: 'Chichewa' },
  { code: 'co', shortCode: 'CO', name: 'Corsican', nativeName: 'Corsu' },
  { code: 'hr', shortCode: 'HR', name: 'Croatian', nativeName: 'Hrvatski' },
  { code: 'cs', shortCode: 'CS', name: 'Czech', nativeName: 'Čeština' },
  { code: 'da', shortCode: 'DA', name: 'Danish', nativeName: 'Dansk' },
  { code: 'dv', shortCode: 'DV', name: 'Dhivehi', nativeName: 'ދިވެހި', rtl: true },
  { code: 'doi', shortCode: 'DO', name: 'Dogri', nativeName: 'डोगरी' },
  { code: 'eo', shortCode: 'EO', name: 'Esperanto', nativeName: 'Esperanto' },
  { code: 'et', shortCode: 'ET', name: 'Estonian', nativeName: 'Eesti' },
  { code: 'ee', shortCode: 'EE', name: 'Ewe', nativeName: 'Eʋegbe' },
  { code: 'tl', shortCode: 'TL', name: 'Filipino (Tagalog)', nativeName: 'Filipino', aliases: ['fil', 'tagalog'] },
  { code: 'fi', shortCode: 'FI', name: 'Finnish', nativeName: 'Suomi' },
  { code: 'fy', shortCode: 'FY', name: 'Frisian', nativeName: 'Frysk' },
  { code: 'gl', shortCode: 'GL', name: 'Galician', nativeName: 'Galego' },
  { code: 'ka', shortCode: 'KA', name: 'Georgian', nativeName: 'ქართული' },
  { code: 'el', shortCode: 'EL', name: 'Greek', nativeName: 'Ελληνικά' },
  { code: 'gn', shortCode: 'GN', name: 'Guarani', nativeName: "Avañe'ẽ" },
  { code: 'gu', shortCode: 'GU', name: 'Gujarati', nativeName: 'ગુજરાતી' },
  { code: 'ht', shortCode: 'HT', name: 'Haitian Creole', nativeName: 'Kreyòl ayisyen' },
  { code: 'ha', shortCode: 'HA', name: 'Hausa', nativeName: 'Hausa' },
  { code: 'haw', shortCode: 'HW', name: 'Hawaiian', nativeName: 'ʻŌlelo Hawaiʻi' },
  { code: 'iw', shortCode: 'HE', name: 'Hebrew', nativeName: 'עברית', rtl: true, aliases: ['he'] },
  { code: 'hmn', shortCode: 'HM', name: 'Hmong', nativeName: 'Hmoob' },
  { code: 'hu', shortCode: 'HU', name: 'Hungarian', nativeName: 'Magyar' },
  { code: 'is', shortCode: 'IS', name: 'Icelandic', nativeName: 'Íslenska' },
  { code: 'ig', shortCode: 'IG', name: 'Igbo', nativeName: 'Igbo' },
  { code: 'ilo', shortCode: 'IL', name: 'Ilocano', nativeName: 'Ilokano' },
  { code: 'ga', shortCode: 'GA', name: 'Irish', nativeName: 'Gaeilge' },
  { code: 'jw', shortCode: 'JV', name: 'Javanese', nativeName: 'Basa Jawa', aliases: ['jv'] },
  { code: 'kn', shortCode: 'KN', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'kk', shortCode: 'KK', name: 'Kazakh', nativeName: 'Қазақ тілі' },
  { code: 'km', shortCode: 'KM', name: 'Khmer', nativeName: 'ខ្មែរ' },
  { code: 'rw', shortCode: 'RW', name: 'Kinyarwanda', nativeName: 'Kinyarwanda' },
  { code: 'gom', shortCode: 'GO', name: 'Konkani', nativeName: 'कोंकणी' },
  { code: 'kri', shortCode: 'KR', name: 'Krio', nativeName: 'Krio' },
  { code: 'ku', shortCode: 'KU', name: 'Kurdish (Kurmanji)', nativeName: 'Kurdî' },
  { code: 'ckb', shortCode: 'CK', name: 'Kurdish (Sorani)', nativeName: 'کوردی', rtl: true },
  { code: 'ky', shortCode: 'KY', name: 'Kyrgyz', nativeName: 'Кыргызча' },
  { code: 'lo', shortCode: 'LO', name: 'Lao', nativeName: 'ລາວ' },
  { code: 'la', shortCode: 'LA', name: 'Latin', nativeName: 'Latina' },
  { code: 'lv', shortCode: 'LV', name: 'Latvian', nativeName: 'Latviešu' },
  { code: 'ln', shortCode: 'LN', name: 'Lingala', nativeName: 'Lingála' },
  { code: 'lt', shortCode: 'LT', name: 'Lithuanian', nativeName: 'Lietuvių' },
  { code: 'lg', shortCode: 'LG', name: 'Luganda', nativeName: 'Luganda' },
  { code: 'lb', shortCode: 'LB', name: 'Luxembourgish', nativeName: 'Lëtzebuergesch' },
  { code: 'mk', shortCode: 'MK', name: 'Macedonian', nativeName: 'Македонски' },
  { code: 'mai', shortCode: 'MA', name: 'Maithili', nativeName: 'मैथिली' },
  { code: 'mg', shortCode: 'MG', name: 'Malagasy', nativeName: 'Malagasy' },
  { code: 'ms', shortCode: 'MS', name: 'Malay', nativeName: 'Bahasa Melayu' },
  { code: 'ml', shortCode: 'ML', name: 'Malayalam', nativeName: 'മലയാളം' },
  { code: 'mt', shortCode: 'MT', name: 'Maltese', nativeName: 'Malti' },
  { code: 'mi', shortCode: 'MI', name: 'Maori', nativeName: 'Māori' },
  { code: 'mr', shortCode: 'MR', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'mni-Mtei', shortCode: 'MN', name: 'Meiteilon (Manipuri)', nativeName: 'ꯃꯩꯇꯩꯂꯣꯟ' },
  { code: 'lus', shortCode: 'LU', name: 'Mizo', nativeName: 'Mizo ṭawng' },
  { code: 'mn', shortCode: 'MO', name: 'Mongolian', nativeName: 'Монгол' },
  { code: 'my', shortCode: 'MY', name: 'Myanmar (Burmese)', nativeName: 'မြန်မာ', aliases: ['burmese'] },
  { code: 'ne', shortCode: 'NE', name: 'Nepali', nativeName: 'नेपाली' },
  { code: 'no', shortCode: 'NO', name: 'Norwegian', nativeName: 'Norsk', aliases: ['nb'] },
  { code: 'or', shortCode: 'OR', name: 'Odia (Oriya)', nativeName: 'ଓଡ଼ିଆ' },
  { code: 'om', shortCode: 'OM', name: 'Oromo', nativeName: 'Afaan Oromoo' },
  { code: 'ps', shortCode: 'PS', name: 'Pashto', nativeName: 'پښتو', rtl: true },
  { code: 'fa', shortCode: 'FA', name: 'Persian (Farsi)', nativeName: 'فارسی', rtl: true, aliases: ['farsi'] },
  { code: 'pa', shortCode: 'PA', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'qu', shortCode: 'QU', name: 'Quechua', nativeName: 'Runasimi' },
  { code: 'ro', shortCode: 'RO', name: 'Romanian', nativeName: 'Română' },
  { code: 'sm', shortCode: 'SM', name: 'Samoan', nativeName: 'Gagana Sāmoa' },
  { code: 'sa', shortCode: 'SA', name: 'Sanskrit', nativeName: 'संस्कृतम्' },
  { code: 'gd', shortCode: 'GD', name: 'Scots Gaelic', nativeName: 'Gàidhlig' },
  { code: 'nso', shortCode: 'NS', name: 'Sepedi', nativeName: 'Sepedi' },
  { code: 'sr', shortCode: 'SR', name: 'Serbian', nativeName: 'Српски' },
  { code: 'st', shortCode: 'ST', name: 'Sesotho', nativeName: 'Sesotho' },
  { code: 'sn', shortCode: 'SN', name: 'Shona', nativeName: 'ChiShona' },
  { code: 'sd', shortCode: 'SD', name: 'Sindhi', nativeName: 'سنڌي', rtl: true },
  { code: 'si', shortCode: 'SI', name: 'Sinhala', nativeName: 'සිංහල' },
  { code: 'sk', shortCode: 'SK', name: 'Slovak', nativeName: 'Slovenčina' },
  { code: 'sl', shortCode: 'SL', name: 'Slovenian', nativeName: 'Slovenščina' },
  { code: 'so', shortCode: 'SO', name: 'Somali', nativeName: 'Soomaali' },
  { code: 'su', shortCode: 'SU', name: 'Sundanese', nativeName: 'Basa Sunda' },
  { code: 'sw', shortCode: 'SW', name: 'Swahili', nativeName: 'Kiswahili' },
  { code: 'sv', shortCode: 'SV', name: 'Swedish', nativeName: 'Svenska' },
  { code: 'tg', shortCode: 'TG', name: 'Tajik', nativeName: 'Тоҷикӣ' },
  { code: 'ta', shortCode: 'TA', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'tt', shortCode: 'TT', name: 'Tatar', nativeName: 'Татарча' },
  { code: 'te', shortCode: 'TE', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'th', shortCode: 'TH', name: 'Thai', nativeName: 'ไทย' },
  { code: 'ti', shortCode: 'TI', name: 'Tigrinya', nativeName: 'ትግርኛ' },
  { code: 'ts', shortCode: 'TS', name: 'Tsonga', nativeName: 'Xitsonga' },
  { code: 'tk', shortCode: 'TK', name: 'Turkmen', nativeName: 'Türkmençe' },
  { code: 'ak', shortCode: 'AK', name: 'Twi (Akan)', nativeName: 'Twi' },
  { code: 'ur', shortCode: 'UR', name: 'Urdu', nativeName: 'اردو', rtl: true },
  { code: 'ug', shortCode: 'UG', name: 'Uyghur', nativeName: 'ئۇيغۇرچە', rtl: true },
  { code: 'uz', shortCode: 'UZ', name: 'Uzbek', nativeName: 'Oʻzbekcha' },
  { code: 'cy', shortCode: 'CY', name: 'Welsh', nativeName: 'Cymraeg' },
  { code: 'xh', shortCode: 'XH', name: 'Xhosa', nativeName: 'isiXhosa' },
  { code: 'yi', shortCode: 'YI', name: 'Yiddish', nativeName: 'ייִדיש', rtl: true },
  { code: 'yo', shortCode: 'YO', name: 'Yoruba', nativeName: 'Yorùbá' },
  { code: 'zu', shortCode: 'ZU', name: 'Zulu', nativeName: 'isiZulu' },

  // Expanded global, regional & indigenous languages (A–Z)
  { code: 'ab', shortCode: 'AB', name: 'Abkhaz', nativeName: 'Аҧсшәа' },
  { code: 'ace', shortCode: 'AC', name: 'Acehnese', nativeName: 'Bahsa Acèh' },
  { code: 'ach', shortCode: 'AH', name: 'Acholi', nativeName: 'Lwo' },
  { code: 'aa', shortCode: 'AA', name: 'Afar', nativeName: 'Qafaraf' },
  { code: 'alz', shortCode: 'AL', name: 'Alur', nativeName: 'Dho Alur' },
  { code: 'av', shortCode: 'AV', name: 'Avar', nativeName: 'Авар' },
  { code: 'awa', shortCode: 'AW', name: 'Awadhi', nativeName: 'अवधी' },
  { code: 'ban', shortCode: 'BA', name: 'Balinese', nativeName: 'Basa Bali' },
  { code: 'bal', shortCode: 'BL', name: 'Baluchi', nativeName: 'بلوچی', rtl: true },
  { code: 'bci', shortCode: 'BC', name: 'Baoulé', nativeName: 'Baoulé' },
  { code: 'ba', shortCode: 'BK', name: 'Bashkir', nativeName: 'Башҡортса' },
  { code: 'btx', shortCode: 'BX', name: 'Batak Karo', nativeName: 'Hata Karo' },
  { code: 'bts', shortCode: 'BT', name: 'Batak Simalungun', nativeName: 'Hata Simalungun' },
  { code: 'bbc', shortCode: 'BB', name: 'Batak Toba', nativeName: 'Hata Batak Toba' },
  { code: 'bem', shortCode: 'BM', name: 'Bemba', nativeName: 'Chibemba' },
  { code: 'ber', shortCode: 'TZ', name: 'Berber / Tamazight (Tifinagh)', nativeName: 'ⵜⴰⵎⴰⵣⵉⵖⵜ', aliases: ['tamazight'] },
  { code: 'ber-Latn', shortCode: 'TL', name: 'Berber / Tamazight (Latin)', nativeName: 'Tamazight' },
  { code: 'bew', shortCode: 'BW', name: 'Betawi', nativeName: 'Basa Betawi' },
  { code: 'bik', shortCode: 'BI', name: 'Bikol', nativeName: 'Bikolano' },
  { code: 'brh', shortCode: 'BH', name: 'Brahui', nativeName: 'براہوئی', rtl: true },
  { code: 'br', shortCode: 'BR', name: 'Breton', nativeName: 'Brezhoneg' },
  { code: 'bug', shortCode: 'BU', name: 'Bugis', nativeName: 'Basa Ugi' },
  { code: 'bua', shortCode: 'BY', name: 'Buryat', nativeName: 'Буряад' },
  { code: 'yue', shortCode: 'YU', name: 'Cantonese', nativeName: '粵語', aliases: ['cantonese'] },
  { code: 'ccp', shortCode: 'CP', name: 'Chakma', nativeName: '𑄌𑄋𑄴𑄟𑄳𑄦' },
  { code: 'ch', shortCode: 'CH', name: 'Chamorro', nativeName: "Finu' Chamoru" },
  { code: 'ce', shortCode: 'CE', name: 'Chechen', nativeName: 'Нохчийн' },
  { code: 'hne', shortCode: 'CG', name: 'Chhattisgarhi', nativeName: 'छत्तीसगढ़ी' },
  { code: 'chk', shortCode: 'CK', name: 'Chuukese', nativeName: 'Fosun Chuuk' },
  { code: 'cv', shortCode: 'CV', name: 'Chuvash', nativeName: 'Чӑвашла' },
  { code: 'crh', shortCode: 'CR', name: 'Crimean Tatar (Cyrillic)', nativeName: 'Къырымтатарджа' },
  { code: 'crh-Latn', shortCode: 'CT', name: 'Crimean Tatar (Latin)', nativeName: 'Qırımtatarca' },
  { code: 'din', shortCode: 'DI', name: 'Dinka', nativeName: 'Thuɔŋjäŋ' },
  { code: 'dov', shortCode: 'DV', name: 'Dombe', nativeName: 'Dombe' },
  { code: 'dyu', shortCode: 'DY', name: 'Dyula', nativeName: 'Julakan' },
  { code: 'dz', shortCode: 'DZ', name: 'Dzongkha', nativeName: 'རྫོང་ཁ' },
  { code: 'fo', shortCode: 'FO', name: 'Faroese', nativeName: 'Føroyskt' },
  { code: 'fj', shortCode: 'FJ', name: 'Fijian', nativeName: 'Vosa Vakaviti' },
  { code: 'fon', shortCode: 'FN', name: 'Fon', nativeName: 'Fɔngbè' },
  { code: 'fur', shortCode: 'FU', name: 'Friulian', nativeName: 'Furlan' },
  { code: 'ff', shortCode: 'FF', name: 'Fulani', nativeName: 'Fulfulde' },
  { code: 'gaa', shortCode: 'GA', name: 'Ga', nativeName: 'Gã' },
  { code: 'cnh', shortCode: 'CN', name: 'Hakha Chin', nativeName: 'Hakha Chin' },
  { code: 'bgc', shortCode: 'BG', name: 'Haryanvi', nativeName: 'हरियाणवी' },
  { code: 'hil', shortCode: 'HL', name: 'Hiligaynon', nativeName: 'Ilonggo', aliases: ['ilonggo'] },
  { code: 'iba', shortCode: 'IB', name: 'Iban', nativeName: 'Jaku Iban' },
  { code: 'jam', shortCode: 'JM', name: 'Jamaican Patois', nativeName: 'Patwa', aliases: ['patois'] },
  { code: 'kac', shortCode: 'KC', name: 'Jingpo (Kachin)', nativeName: 'Jinghpaw' },
  { code: 'kl', shortCode: 'KL', name: 'Kalaallisut (Greenlandic)', nativeName: 'Kalaallisut', aliases: ['greenlandic'] },
  { code: 'pam', shortCode: 'PM', name: 'Kapampangan', nativeName: 'Kapampangan' },
  { code: 'ks', shortCode: 'KS', name: 'Kashmiri', nativeName: 'کٲشُر / कॉशुर' },
  { code: 'quc', shortCode: 'QC', name: "K'iche'", nativeName: "K'iche'" },
  { code: 'ktu', shortCode: 'KT', name: 'Kituba', nativeName: 'Kituba' },
  { code: 'trp', shortCode: 'TP', name: 'Kokborok', nativeName: 'Kokborok' },
  { code: 'kv', shortCode: 'KV', name: 'Komi', nativeName: 'Коми' },
  { code: 'kg', shortCode: 'KG', name: 'Kongo', nativeName: 'Kikongo' },
  { code: 'kfy', shortCode: 'KF', name: 'Kumaoni', nativeName: 'कुमाऊँनी' },
  { code: 'ltg', shortCode: 'LG', name: 'Latgalian', nativeName: 'Latgalīšu' },
  { code: 'lij', shortCode: 'LJ', name: 'Ligurian', nativeName: 'Ligure' },
  { code: 'li', shortCode: 'LI', name: 'Limburgish', nativeName: 'Limburgs' },
  { code: 'lmo', shortCode: 'LM', name: 'Lombard', nativeName: 'Lombard' },
  { code: 'luo', shortCode: 'LU', name: 'Luo', nativeName: 'Dholuo' },
  { code: 'mad', shortCode: 'MD', name: 'Madurese', nativeName: 'Bhâsa Madhurâ' },
  { code: 'mag', shortCode: 'MG', name: 'Magahi', nativeName: 'मगही' },
  { code: 'mak', shortCode: 'MK', name: 'Makassar', nativeName: 'Basa Mangkasaraʼ' },
  { code: 'ms-Arab', shortCode: 'MJ', name: 'Malay (Jawi)', nativeName: 'بهاس ملايو', rtl: true },
  { code: 'mam', shortCode: 'MM', name: 'Mam', nativeName: 'Qyol Mam' },
  { code: 'gv', shortCode: 'GV', name: 'Manx', nativeName: 'Gaelg' },
  { code: 'mh', shortCode: 'MH', name: 'Marshallese', nativeName: 'Kajin M̧ajeļ' },
  { code: 'mwr', shortCode: 'MW', name: 'Marwari', nativeName: 'मारवाड़ी' },
  { code: 'mfe', shortCode: 'MF', name: 'Mauritian Creole', nativeName: 'Kreol Morisien' },
  { code: 'chm', shortCode: 'CM', name: 'Meadow Mari', nativeName: 'Олык марий' },
  { code: 'min', shortCode: 'MI', name: 'Minang', nativeName: 'Baso Minangkabau' },
  { code: 'nhe', shortCode: 'NH', name: 'Nahuatl', nativeName: 'Nāhuatl' },
  { code: 'nap', shortCode: 'NP', name: 'Neapolitan', nativeName: 'Napulitano' },
  { code: 'ndc-ZW', shortCode: 'ND', name: 'Ndau', nativeName: 'ChiNdau' },
  { code: 'nr', shortCode: 'NR', name: 'Ndebele (South)', nativeName: 'isiNdebele' },
  { code: 'new', shortCode: 'NW', name: 'Nepal Bhasa (Newari)', nativeName: 'नेपाल भाषा' },
  { code: 'pcm', shortCode: 'PC', name: 'Nigerian Pidgin', nativeName: 'Naijá', aliases: ['pidgin', 'naija'] },
  { code: 'se', shortCode: 'SE', name: 'Northern Sami', nativeName: 'Davvisámegiella', aliases: ['sami'] },
  { code: 'nus', shortCode: 'NU', name: 'Nuer', nativeName: 'Thok Naath' },
  { code: 'oc', shortCode: 'OC', name: 'Occitan', nativeName: 'Occitan' },
  { code: 'os', shortCode: 'OS', name: 'Ossetian', nativeName: 'Ирон' },
  { code: 'pau', shortCode: 'PU', name: 'Palauan', nativeName: 'Tekoi er a Belau' },
  { code: 'pag', shortCode: 'PG', name: 'Pangasinan', nativeName: 'Pangasinan' },
  { code: 'pap', shortCode: 'PP', name: 'Papiamento', nativeName: 'Papiamentu' },
  { code: 'pa-Arab', shortCode: 'PB', name: 'Punjabi (Shahmukhi)', nativeName: 'پنجابی', rtl: true },
  { code: 'kek', shortCode: 'KE', name: "Q'eqchi'", nativeName: "Q'eqchi'" },
  { code: 'rom', shortCode: 'RM', name: 'Romani', nativeName: 'Romani čhib' },
  { code: 'rn', shortCode: 'RN', name: 'Rundi', nativeName: 'Kirundi' },
  { code: 'sg', shortCode: 'SG', name: 'Sango', nativeName: 'Sängö' },
  { code: 'sat', shortCode: 'ST', name: 'Santali (Ol Chiki)', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ' },
  { code: 'sat-Latn', shortCode: 'SL', name: 'Santali (Latin)', nativeName: 'Santali' },
  { code: 'crs', shortCode: 'CS', name: 'Seychellois Creole', nativeName: 'Kreol Seselwa' },
  { code: 'shn', shortCode: 'SH', name: 'Shan', nativeName: 'လိၵ်ႈတႆး' },
  { code: 'scn', shortCode: 'SC', name: 'Sicilian', nativeName: 'Sicilianu' },
  { code: 'szl', shortCode: 'SZ', name: 'Silesian', nativeName: 'Ślōnski' },
  { code: 'sd-Deva', shortCode: 'SD', name: 'Sindhi (Devanagari)', nativeName: 'सिन्धी' },
  { code: 'sus', shortCode: 'SS', name: 'Susu', nativeName: 'Sosoxui' },
  { code: 'ss', shortCode: 'SW', name: 'Swati', nativeName: 'SiSwati' },
  { code: 'ty', shortCode: 'TY', name: 'Tahitian', nativeName: 'Reo Tahiti' },
  { code: 'tet', shortCode: 'TT', name: 'Tetum', nativeName: 'Tetun' },
  { code: 'bo', shortCode: 'BO', name: 'Tibetan', nativeName: 'བོད་སྐད་' },
  { code: 'tpi', shortCode: 'PI', name: 'Tok Pisin', nativeName: 'Tok Pisin' },
  { code: 'to', shortCode: 'TO', name: 'Tongan', nativeName: 'Lea fakatonga' },
  { code: 'tn', shortCode: 'TN', name: 'Tswana', nativeName: 'Setswana' },
  { code: 'tcy', shortCode: 'TC', name: 'Tulu', nativeName: 'ತುಳು' },
  { code: 'tum', shortCode: 'TU', name: 'Tumbuka', nativeName: 'Chitumbuka' },
  { code: 'tyv', shortCode: 'TV', name: 'Tuvan', nativeName: 'Тыва дыл' },
  { code: 'udm', shortCode: 'UD', name: 'Udmurt', nativeName: 'Удмурт' },
  { code: 've', shortCode: 'VE', name: 'Venda', nativeName: 'Tshivenḓa' },
  { code: 'vec', shortCode: 'VC', name: 'Venetian', nativeName: 'Vèneto' },
  { code: 'war', shortCode: 'WR', name: 'Waray', nativeName: 'Winaray' },
  { code: 'wo', shortCode: 'WO', name: 'Wolof', nativeName: 'Wolof' },
  { code: 'sah', shortCode: 'SA', name: 'Yakut (Sakha)', nativeName: 'Саха тыла' },
  { code: 'yua', shortCode: 'YA', name: 'Yucatec Maya', nativeName: "Maaya t'aan" },
  { code: 'zap', shortCode: 'ZP', name: 'Zapotec', nativeName: 'Diidxazá' },
];

const STORAGE_KEY = 'indexa_site_lang';
const WIDGET_ELEMENT_ID = 'google_translate_element';

function findSupportedLanguage(rawCode: string): LanguageOption | undefined {
  const clean = rawCode.trim();
  const lower = clean.toLowerCase();
  return SUPPORTED_LANGUAGES.find(
    (l) =>
      l.code.toLowerCase() === lower ||
      (l.aliases && l.aliases.some((a) => a.toLowerCase() === lower))
  );
}

interface TranslationContextValue {
  language: string;
  currentLanguage: LanguageOption;
  languages: LanguageOption[];
  isTranslating: boolean;
  translateError: string | null;
  setLanguage: (code: string) => void;
}

const TranslationContext = createContext<TranslationContextValue | undefined>(undefined);

declare global {
  interface Window {
    __indexaGoogleTranslateInit?: () => void;
    __indexaDomGuardInstalled?: boolean;
    google?: {
      translate?: {
        TranslateElement?: {
          new (
            options: {
              pageLanguage: string;
              includedLanguages?: string;
              autoDisplay?: boolean;
            },
            elementId: string
          ): unknown;
          InlineLayout?: {
            SIMPLE: unknown;
          };
        };
      };
    };
  }
}

/**
 * Prevents React reconciliation NotFoundError when Google Translate wraps text nodes in <font> tags.
 */
function installReactTranslateDomGuard() {
  if (typeof window === 'undefined' || typeof Node === 'undefined' || window.__indexaDomGuardInstalled) {
    return;
  }
  window.__indexaDomGuardInstalled = true;

  const originalRemoveChild = Node.prototype.removeChild;
  const originalInsertBefore = Node.prototype.insertBefore;

  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child && child.parentNode !== this) {
      let ancestor: Node | null = child.parentNode;
      while (ancestor && ancestor.parentNode !== this) {
        ancestor = ancestor.parentNode;
      }
      if (ancestor && ancestor.parentNode === this && ancestor.nodeName === 'FONT') {
        return originalRemoveChild.call(this, ancestor) as T;
      }
      return child;
    }
    return originalRemoveChild.call(this, child) as T;
  };

  Node.prototype.insertBefore = function <T extends Node>(
    this: Node,
    newNode: T,
    referenceNode: Node | null
  ): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      let ancestor: Node | null = referenceNode.parentNode;
      while (ancestor && ancestor.parentNode !== this) {
        ancestor = ancestor.parentNode;
      }
      if (ancestor && ancestor.parentNode === this) {
        return originalInsertBefore.call(this, newNode, ancestor) as T;
      }
      return originalInsertBefore.call(this, newNode, null) as T;
    }
    return originalInsertBefore.call(this, newNode, referenceNode) as T;
  };
}

function setGoogTransCookie(targetCode: string) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const hostname = window.location.hostname;
  const parts = hostname.split('.');
  const domainVariants = [hostname];
  if (parts.length >= 2) {
    domainVariants.push(`.${parts.slice(-2).join('.')}`);
  }

  if (targetCode === 'en') {
    const expired = 'Thu, 01 Jan 1970 00:00:00 GMT';
    document.cookie = `googtrans=; expires=${expired}; path=/`;
    for (const d of domainVariants) {
      document.cookie = `googtrans=; expires=${expired}; path=/; domain=${d}`;
    }
    return;
  }

  const cookieVal = `/en/${targetCode}`;
  document.cookie = `googtrans=${cookieVal}; path=/; SameSite=Lax`;
  for (const d of domainVariants) {
    document.cookie = `googtrans=${cookieVal}; path=/; domain=${d}; SameSite=Lax`;
  }
}

function getInitialLanguage(): string {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const matched = findSupportedLanguage(saved);
      if (matched) return matched.code;
    }
    const match = document.cookie.match(/(?:^|;\s*)googtrans=\/en\/([^;]+)/);
    if (match?.[1]) {
      const cookieLang = decodeURIComponent(match[1]);
      const matched = findSupportedLanguage(cookieLang);
      if (matched) return matched.code;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'en';
}

export const TranslationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [availableLanguages, setAvailableLanguages] = useState<LanguageOption[]>(SUPPORTED_LANGUAGES);
  const [language, setLanguageState] = useState<string>(getInitialLanguage);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const widgetInitPromiseRef = useRef<Promise<boolean> | null>(null);
  const activeTargetRef = useRef<string>(language);

  useEffect(() => {
    installReactTranslateDomGuard();
  }, []);

  const syncComboLanguages = useCallback((combo: HTMLSelectElement) => {
    const extras: LanguageOption[] = [];
    for (const opt of Array.from(combo.options)) {
      const code = (opt.value || '').trim();
      const label = (opt.text || '').trim();
      if (!code || !label || label.toLowerCase().includes('select language')) continue;
      const exists =
        SUPPORTED_LANGUAGES.some(
          (l) =>
            l.code.toLowerCase() === code.toLowerCase() ||
            (l.aliases && l.aliases.some((a) => a.toLowerCase() === code.toLowerCase()))
        ) || extras.some((e) => e.code.toLowerCase() === code.toLowerCase());
      if (!exists) {
        extras.push({
          code,
          shortCode: code.replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase() || 'GL',
          name: label,
          nativeName: label,
        });
      }
    }
    if (extras.length > 0) {
      extras.sort((a, b) => a.name.localeCompare(b.name));
      setAvailableLanguages([...SUPPORTED_LANGUAGES, ...extras]);
    }
  }, []);

  const ensureGoogleTranslateReady = useCallback((): Promise<boolean> => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return Promise.resolve(false);
    }

    const existingCombo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
    if (existingCombo && existingCombo.options.length > 0) {
      syncComboLanguages(existingCombo);
      return Promise.resolve(true);
    }

    if (widgetInitPromiseRef.current) {
      return widgetInitPromiseRef.current;
    }

    widgetInitPromiseRef.current = new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (!ok) {
          widgetInitPromiseRef.current = null;
        }
        resolve(ok);
      };

      const ensureContainer = () => {
        let el = document.getElementById(WIDGET_ELEMENT_ID);
        if (!el) {
          el = document.createElement('div');
          el.id = WIDGET_ELEMENT_ID;
          el.className = 'notranslate';
          el.setAttribute('aria-hidden', 'true');
          el.style.cssText =
            'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;';
          document.body.appendChild(el);
        }
        return el;
      };

      const waitForCombo = () => {
        const start = Date.now();
        const timer = window.setInterval(() => {
          const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
          if (combo && combo.options.length > 0) {
            window.clearInterval(timer);
            syncComboLanguages(combo);
            finish(true);
          } else if (Date.now() - start > 7000) {
            window.clearInterval(timer);
            finish(false);
          }
        }, 120);
      };

      const initWidget = () => {
        try {
          const TranslateElementCtor = window.google?.translate?.TranslateElement;
          if (!TranslateElementCtor) {
            finish(false);
            return;
          }
          const container = ensureContainer();
          if (!container.hasChildNodes()) {
            new TranslateElementCtor(
              {
                pageLanguage: 'en',
                autoDisplay: false,
              },
              WIDGET_ELEMENT_ID
            );
          }
          waitForCombo();
        } catch {
          finish(false);
        }
      };

      ensureContainer();
      window.__indexaGoogleTranslateInit = initWidget;

      if (window.google?.translate?.TranslateElement) {
        initWidget();
        return;
      }

      const existingScript = document.getElementById('indexa-google-translate-script') as HTMLScriptElement | null;
      if (existingScript) {
        waitForCombo();
        return;
      }

      const script = document.createElement('script');
      script.id = 'indexa-google-translate-script';
      script.src = 'https://translate.google.com/translate_a/element.js?cb=__indexaGoogleTranslateInit';
      script.async = true;
      script.onerror = () => {
        finish(false);
      };
      document.head.appendChild(script);

      window.setTimeout(() => {
        const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
        if (!combo || combo.options.length === 0) {
          finish(false);
        }
      }, 9000);
    });

    return widgetInitPromiseRef.current;
  }, []);

  const applyLanguage = useCallback(
    async (targetCode: string, isInitialBoot = false) => {
      activeTargetRef.current = targetCode;
      const option =
        availableLanguages.find((l) => l.code === targetCode) ||
        findSupportedLanguage(targetCode) ||
        availableLanguages[0];

      if (typeof document !== 'undefined') {
        document.documentElement.dir = option.rtl ? 'rtl' : 'ltr';
        document.documentElement.lang = option.code;
      }

      try {
        localStorage.setItem(STORAGE_KEY, targetCode);
      } catch {
        // Ignore storage errors
      }

      if (targetCode === 'en') {
        setGoogTransCookie('en');
        setTranslateError(null);
        setIsTranslating(false);

        if (!isInitialBoot) {
          const isDomTranslated =
            document.documentElement.classList.contains('translated-ltr') ||
            document.documentElement.classList.contains('translated-rtl') ||
            Boolean(document.querySelector('font[style], .goog-te-combo'));
          if (isDomTranslated) {
            window.location.reload();
          }
        }
        return;
      }

      setGoogTransCookie(targetCode);
      setIsTranslating(true);
      setTranslateError(null);

      const ready = await ensureGoogleTranslateReady();
      if (activeTargetRef.current !== targetCode) {
        return;
      }

      if (!ready) {
        setIsTranslating(false);
        setTranslateError('Translator service is blocked or offline on this network.');
        return;
      }

      const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
      if (combo) {
        const optionList = Array.from(combo.options).map((o) => o.value);
        const candidates = [targetCode, ...(option.aliases || [])];
        const matchedValue =
          candidates.find((c) => optionList.includes(c)) ||
          optionList.find((v) => candidates.some((c) => v.toLowerCase() === c.toLowerCase()));
        const valueToApply = matchedValue || targetCode;
        if (combo.value !== valueToApply) {
          combo.value = valueToApply;
          combo.dispatchEvent(new Event('change', { bubbles: true }));
        }
        window.setTimeout(() => {
          if (activeTargetRef.current === targetCode) {
            setIsTranslating(false);
          }
        }, 450);
      } else {
        setIsTranslating(false);
      }
    },
    [availableLanguages, ensureGoogleTranslateReady]
  );

  // Sync saved non-English language automatically on first load
  useEffect(() => {
    if (language !== 'en') {
      void applyLanguage(language, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setLanguage = useCallback(
    (code: string) => {
      const normalized =
        availableLanguages.find((l) => l.code === code)?.code ||
        findSupportedLanguage(code)?.code ||
        'en';
      setLanguageState(normalized);
      void applyLanguage(normalized, false);
    },
    [applyLanguage, availableLanguages]
  );

  const currentLanguage =
    availableLanguages.find((l) => l.code === language) || availableLanguages[0];

  return (
    <TranslationContext.Provider
      value={{
        language,
        currentLanguage,
        languages: availableLanguages,
        isTranslating,
        translateError,
        setLanguage,
      }}
    >
      {children}
    </TranslationContext.Provider>
  );
};

export function useTranslation() {
  const ctx = useContext(TranslationContext);
  if (!ctx) {
    throw new Error('useTranslation must be used within a TranslationProvider');
  }
  return ctx;
}
