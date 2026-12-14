/**
 * Countries the store ships to. Each row carries only what the storefront needs:
 * a dial code and the national-number length range, which is the one genuinely
 * country-specific rule. Everything else (formatting, trunk prefixes) is cosmetic.
 */
export interface Country {
  code: string;
  name: string;
  dial: string;
  nsnMin: number;
  nsnMax: number;
  example: string;
}

export const COUNTRIES: Country[] = [
  { code: "AE", name: "United Arab Emirates", dial: "971", nsnMin: 9, nsnMax: 9, example: "50 123 4567" },
  { code: "AR", name: "Argentina", dial: "54", nsnMin: 10, nsnMax: 11, example: "11 2345 6789" },
  { code: "AT", name: "Austria", dial: "43", nsnMin: 9, nsnMax: 11, example: "664 123 4567" },
  { code: "AU", name: "Australia", dial: "61", nsnMin: 9, nsnMax: 9, example: "412 345 678" },
  { code: "BD", name: "Bangladesh", dial: "880", nsnMin: 10, nsnMax: 10, example: "1712 345678" },
  { code: "BE", name: "Belgium", dial: "32", nsnMin: 9, nsnMax: 9, example: "470 12 34 56" },
  { code: "BH", name: "Bahrain", dial: "973", nsnMin: 8, nsnMax: 8, example: "3612 3456" },
  { code: "BR", name: "Brazil", dial: "55", nsnMin: 10, nsnMax: 11, example: "11 91234 5678" },
  { code: "CA", name: "Canada", dial: "1", nsnMin: 10, nsnMax: 10, example: "416 555 0132" },
  { code: "CH", name: "Switzerland", dial: "41", nsnMin: 9, nsnMax: 9, example: "78 123 45 67" },
  { code: "CL", name: "Chile", dial: "56", nsnMin: 9, nsnMax: 9, example: "9 6123 4567" },
  { code: "CN", name: "China", dial: "86", nsnMin: 11, nsnMax: 11, example: "138 0013 8000" },
  { code: "CO", name: "Colombia", dial: "57", nsnMin: 10, nsnMax: 10, example: "300 123 4567" },
  { code: "CZ", name: "Czechia", dial: "420", nsnMin: 9, nsnMax: 9, example: "601 123 456" },
  { code: "DE", name: "Germany", dial: "49", nsnMin: 10, nsnMax: 11, example: "1512 3456789" },
  { code: "DK", name: "Denmark", dial: "45", nsnMin: 8, nsnMax: 8, example: "20 12 34 56" },
  { code: "EG", name: "Egypt", dial: "20", nsnMin: 10, nsnMax: 10, example: "100 123 4567" },
  { code: "ES", name: "Spain", dial: "34", nsnMin: 9, nsnMax: 9, example: "612 34 56 78" },
  { code: "FI", name: "Finland", dial: "358", nsnMin: 9, nsnMax: 10, example: "40 123 4567" },
  { code: "FR", name: "France", dial: "33", nsnMin: 9, nsnMax: 9, example: "6 12 34 56 78" },
  { code: "GB", name: "United Kingdom", dial: "44", nsnMin: 10, nsnMax: 10, example: "7400 123456" },
  { code: "GH", name: "Ghana", dial: "233", nsnMin: 9, nsnMax: 9, example: "24 123 4567" },
  { code: "GR", name: "Greece", dial: "30", nsnMin: 10, nsnMax: 10, example: "691 234 5678" },
  { code: "HK", name: "Hong Kong", dial: "852", nsnMin: 8, nsnMax: 8, example: "9123 4567" },
  { code: "HU", name: "Hungary", dial: "36", nsnMin: 9, nsnMax: 9, example: "20 123 4567" },
  { code: "ID", name: "Indonesia", dial: "62", nsnMin: 9, nsnMax: 12, example: "812 3456 7890" },
  { code: "IE", name: "Ireland", dial: "353", nsnMin: 9, nsnMax: 9, example: "85 123 4567" },
  { code: "IL", name: "Israel", dial: "972", nsnMin: 9, nsnMax: 9, example: "50 123 4567" },
  { code: "IN", name: "India", dial: "91", nsnMin: 10, nsnMax: 10, example: "98765 43210" },
  { code: "IT", name: "Italy", dial: "39", nsnMin: 9, nsnMax: 11, example: "312 345 6789" },
  { code: "JP", name: "Japan", dial: "81", nsnMin: 10, nsnMax: 10, example: "90 1234 5678" },
  { code: "KE", name: "Kenya", dial: "254", nsnMin: 9, nsnMax: 9, example: "712 345678" },
  { code: "KR", name: "South Korea", dial: "82", nsnMin: 10, nsnMax: 10, example: "10 1234 5678" },
  { code: "KW", name: "Kuwait", dial: "965", nsnMin: 8, nsnMax: 8, example: "500 12345" },
  { code: "LK", name: "Sri Lanka", dial: "94", nsnMin: 9, nsnMax: 9, example: "71 234 5678" },
  { code: "MA", name: "Morocco", dial: "212", nsnMin: 9, nsnMax: 9, example: "612 345678" },
  { code: "MX", name: "Mexico", dial: "52", nsnMin: 10, nsnMax: 10, example: "55 1234 5678" },
  { code: "MY", name: "Malaysia", dial: "60", nsnMin: 9, nsnMax: 10, example: "12 345 6789" },
  { code: "NG", name: "Nigeria", dial: "234", nsnMin: 10, nsnMax: 10, example: "802 123 4567" },
  { code: "NL", name: "Netherlands", dial: "31", nsnMin: 9, nsnMax: 9, example: "6 12345678" },
  { code: "NO", name: "Norway", dial: "47", nsnMin: 8, nsnMax: 8, example: "4012 3456" },
  { code: "NP", name: "Nepal", dial: "977", nsnMin: 10, nsnMax: 10, example: "984 1234567" },
  { code: "NZ", name: "New Zealand", dial: "64", nsnMin: 8, nsnMax: 10, example: "21 123 4567" },
  { code: "OM", name: "Oman", dial: "968", nsnMin: 8, nsnMax: 8, example: "9212 3456" },
  { code: "PE", name: "Peru", dial: "51", nsnMin: 9, nsnMax: 9, example: "912 345 678" },
  { code: "PH", name: "Philippines", dial: "63", nsnMin: 10, nsnMax: 10, example: "917 555 0143" },
  { code: "PK", name: "Pakistan", dial: "92", nsnMin: 10, nsnMax: 10, example: "300 1234567" },
  { code: "PL", name: "Poland", dial: "48", nsnMin: 9, nsnMax: 9, example: "512 345 678" },
  { code: "PT", name: "Portugal", dial: "351", nsnMin: 9, nsnMax: 9, example: "912 345 678" },
  { code: "QA", name: "Qatar", dial: "974", nsnMin: 8, nsnMax: 8, example: "3312 3456" },
  { code: "RO", name: "Romania", dial: "40", nsnMin: 9, nsnMax: 9, example: "712 345 678" },
  { code: "RU", name: "Russia", dial: "7", nsnMin: 10, nsnMax: 10, example: "912 345 67 89" },
  { code: "SA", name: "Saudi Arabia", dial: "966", nsnMin: 9, nsnMax: 9, example: "50 123 4567" },
  { code: "SE", name: "Sweden", dial: "46", nsnMin: 9, nsnMax: 10, example: "70 123 45 67" },
  { code: "SG", name: "Singapore", dial: "65", nsnMin: 8, nsnMax: 8, example: "9123 4567" },
  { code: "SK", name: "Slovakia", dial: "421", nsnMin: 9, nsnMax: 9, example: "902 123 456" },
  { code: "TH", name: "Thailand", dial: "66", nsnMin: 9, nsnMax: 9, example: "81 234 5678" },
  { code: "TR", name: "Türkiye", dial: "90", nsnMin: 10, nsnMax: 10, example: "532 123 4567" },
  { code: "TW", name: "Taiwan", dial: "886", nsnMin: 9, nsnMax: 9, example: "912 345 678" },
  { code: "UA", name: "Ukraine", dial: "380", nsnMin: 9, nsnMax: 9, example: "50 123 4567" },
  { code: "US", name: "United States", dial: "1", nsnMin: 10, nsnMax: 10, example: "415 555 0132" },
  { code: "VN", name: "Vietnam", dial: "84", nsnMin: 9, nsnMax: 10, example: "91 234 5678" },
  { code: "ZA", name: "South Africa", dial: "27", nsnMin: 9, nsnMax: 9, example: "82 123 4567" },
];

export const DEFAULT_COUNTRY = "PH";

export function byCode(code: string | null | undefined): Country {
  const upper = (code ?? "").toUpperCase();
  return COUNTRIES.find((country) => country.code === upper) ?? COUNTRIES.find((c) => c.code === DEFAULT_COUNTRY)!;
}

export function countryName(code: string | null | undefined): string {
  return byCode(code).name;
}
