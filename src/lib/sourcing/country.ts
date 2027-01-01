// Turns the country someone typed into an ISO code. Safe in client components.
// Only the code ever leaves the site, never what they typed.

// Written out rather than read from Intl, so the server and the browser show the same names.
const NAMES =
  "AD:Andorra|AE:United Arab Emirates|AF:Afghanistan|AG:Antigua and Barbuda|AI:Anguilla|AL:Albania|" +
  "AM:Armenia|AO:Angola|AR:Argentina|AS:American Samoa|AT:Austria|AU:Australia|AW:Aruba|" +
  "AX:Åland Islands|AZ:Azerbaijan|BA:Bosnia and Herzegovina|BB:Barbados|BD:Bangladesh|BE:Belgium|" +
  "BF:Burkina Faso|BG:Bulgaria|BH:Bahrain|BI:Burundi|BJ:Benin|BL:Saint Barthélemy|BM:Bermuda|BN:Brunei|" +
  "BO:Bolivia|BQ:Caribbean Netherlands|BR:Brazil|BS:Bahamas|BT:Bhutan|BW:Botswana|BY:Belarus|BZ:Belize|" +
  "CA:Canada|CC:Cocos (Keeling) Islands|CD:DR Congo|CF:Central African Republic|" +
  "CG:Republic of the Congo|CH:Switzerland|CI:Côte d'Ivoire|CK:Cook Islands|CL:Chile|CM:Cameroon|" +
  "CN:China|CO:Colombia|CR:Costa Rica|CU:Cuba|CV:Cape Verde|CW:Curaçao|CX:Christmas Island|CY:Cyprus|" +
  "CZ:Czechia|DE:Germany|DJ:Djibouti|DK:Denmark|DM:Dominica|DO:Dominican Republic|DZ:Algeria|" +
  "EC:Ecuador|EE:Estonia|EG:Egypt|EH:Western Sahara|ER:Eritrea|ES:Spain|ET:Ethiopia|FI:Finland|FJ:Fiji|" +
  "FK:Falkland Islands|FM:Micronesia|FO:Faroe Islands|FR:France|GA:Gabon|GB:United Kingdom|GD:Grenada|" +
  "GE:Georgia|GF:French Guiana|GG:Guernsey|GH:Ghana|GI:Gibraltar|GL:Greenland|GM:Gambia|GN:Guinea|" +
  "GP:Guadeloupe|GQ:Equatorial Guinea|GR:Greece|GT:Guatemala|GU:Guam|GW:Guinea-Bissau|GY:Guyana|" +
  "HK:Hong Kong|HN:Honduras|HR:Croatia|HT:Haiti|HU:Hungary|ID:Indonesia|IE:Ireland|IL:Israel|" +
  "IM:Isle of Man|IN:India|IQ:Iraq|IR:Iran|IS:Iceland|IT:Italy|JE:Jersey|JM:Jamaica|JO:Jordan|JP:Japan|" +
  "KE:Kenya|KG:Kyrgyzstan|KH:Cambodia|KI:Kiribati|KM:Comoros|KN:Saint Kitts and Nevis|KP:North Korea|" +
  "KR:South Korea|KW:Kuwait|KY:Cayman Islands|KZ:Kazakhstan|LA:Laos|LB:Lebanon|LC:Saint Lucia|" +
  "LI:Liechtenstein|LK:Sri Lanka|LR:Liberia|LS:Lesotho|LT:Lithuania|LU:Luxembourg|LV:Latvia|LY:Libya|" +
  "MA:Morocco|MC:Monaco|MD:Moldova|ME:Montenegro|MF:Saint Martin|MG:Madagascar|MH:Marshall Islands|" +
  "MK:North Macedonia|ML:Mali|MM:Myanmar|MN:Mongolia|MO:Macao|MP:Northern Mariana Islands|" +
  "MQ:Martinique|MR:Mauritania|MS:Montserrat|MT:Malta|MU:Mauritius|MV:Maldives|MW:Malawi|MX:Mexico|" +
  "MY:Malaysia|MZ:Mozambique|NA:Namibia|NC:New Caledonia|NE:Niger|NF:Norfolk Island|NG:Nigeria|" +
  "NI:Nicaragua|NL:Netherlands|NO:Norway|NP:Nepal|NR:Nauru|NU:Niue|NZ:New Zealand|OM:Oman|PA:Panama|" +
  "PE:Peru|PF:French Polynesia|PG:Papua New Guinea|PH:Philippines|PK:Pakistan|PL:Poland|" +
  "PM:Saint Pierre and Miquelon|PR:Puerto Rico|PS:Palestine|PT:Portugal|PW:Palau|PY:Paraguay|QA:Qatar|" +
  "RE:Réunion|RO:Romania|RS:Serbia|RU:Russia|RW:Rwanda|SA:Saudi Arabia|SB:Solomon Islands|" +
  "SC:Seychelles|SD:Sudan|SE:Sweden|SG:Singapore|SH:Saint Helena|SI:Slovenia|SK:Slovakia|" +
  "SL:Sierra Leone|SM:San Marino|SN:Senegal|SO:Somalia|SR:Suriname|SS:South Sudan|" +
  "ST:São Tomé and Príncipe|SV:El Salvador|SX:Sint Maarten|SY:Syria|SZ:Eswatini|" +
  "TC:Turks and Caicos Islands|TD:Chad|TG:Togo|TH:Thailand|TJ:Tajikistan|TK:Tokelau|TL:Timor-Leste|" +
  "TM:Turkmenistan|TN:Tunisia|TO:Tonga|TR:Turkey|TT:Trinidad and Tobago|TV:Tuvalu|TW:Taiwan|" +
  "TZ:Tanzania|UA:Ukraine|UG:Uganda|US:United States|UY:Uruguay|UZ:Uzbekistan|VA:Vatican City|" +
  "VC:Saint Vincent and Grenadines|VE:Venezuela|VG:British Virgin Islands|VI:U.S. Virgin Islands|" +
  "VN:Vietnam|VU:Vanuatu|WF:Wallis and Futuna|WS:Samoa|XK:Kosovo|YE:Yemen|YT:Mayotte|ZA:South Africa|" +
  "ZM:Zambia|ZW:Zimbabwe";

export const COUNTRIES: { code: string; name: string }[] = NAMES.split("|")
  .map((entry) => {
    const [code, name] = entry.split(":");
    return { code, name };
  })
  .sort((a, b) => a.name.localeCompare(b.name, "en"));

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c.name]));

/** Other ways people write them. */
const ALIASES: Record<string, string> = {
  US: "usa|u.s.|u.s.a.|united states of america|the united states|america|the states",
  GB: "uk|u.k.|great britain|britain|england|scotland|wales|northern ireland|gbr",
  AE: "uae|u.a.e.|emirates",
  KR: "korea|republic of korea|korea, south|rok",
  KP: "korea, north|dprk",
  CZ: "czech republic",
  TR: "turkiye|republic of turkiye|republic of turkey",
  VN: "viet nam",
  NL: "the netherlands|holland|nederland",
  DE: "deutschland",
  ES: "espana",
  BR: "brasil",
  IT: "italia",
  AT: "osterreich",
  CH: "schweiz|suisse|svizzera",
  PL: "polska",
  SE: "sverige",
  NO: "norge",
  DK: "danmark",
  FI: "suomi",
  BE: "belgie|belgique",
  IN: "bharat|republic of india|ind",
  PK: "islamic republic of pakistan|pak",
  CN: "prc|people's republic of china|mainland china",
  HK: "hong kong sar",
  RU: "russian federation",
  IR: "islamic republic of iran",
  SY: "syrian arab republic",
  LA: "lao pdr",
  MD: "republic of moldova",
  TZ: "united republic of tanzania",
  CI: "ivory coast",
  CV: "cabo verde",
  SZ: "swaziland",
  MM: "burma",
  MK: "macedonia",
  PS: "palestinian territories|state of palestine",
  VA: "holy see",
  TL: "east timor",
  CD: "democratic republic of the congo|drc",
  PH: "the philippines",
  BA: "bosnia",
  TT: "trinidad",
  BS: "the bahamas",
  GM: "the gambia",
  CA: "can",
  AU: "aus",
  NZ: "nzl|aotearoa",
  SG: "republic of singapore",
  IE: "republic of ireland|eire",
  ZA: "rsa",
  SA: "ksa|kingdom of saudi arabia",
};

/** Case, accents, spaces and punctuation don't matter. "&" and "St." count as the words. */
function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/\bst\b\.?/g, "saint")
    .replace(/[^a-z0-9]/g, "");
}

let lookup: Map<string, string> | null = null;

function table(): Map<string, string> {
  if (lookup) return lookup;
  const map = new Map<string, string>();
  const intl = new Intl.DisplayNames("en", { type: "region" });
  for (const { code, name } of COUNTRIES) {
    map.set(plain(code), code);
    map.set(plain(name), code);
    const other = intl.of(code);
    if (other && other !== code) map.set(plain(other), code);
  }
  for (const [code, names] of Object.entries(ALIASES)) {
    for (const name of names.split("|")) map.set(plain(name), code);
  }
  return (lookup = map);
}

/** The ISO code for a country name or code, or null if we can't be sure. */
export function countryCode(text: string | null | undefined): string | null {
  const key = plain(text ?? "");
  return (key && table().get(key)) || null;
}

/** "PK" as "Pakistan". Gives the code back if we don't know it. */
export function countryName(code: string): string {
  return BY_CODE.get(code) ?? code;
}
