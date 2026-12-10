/**
 * Feature 067a — sensitive column headings (FR-012, SC-002). Pure.
 *
 * A heading that names identity documents, dates of birth, diet/allergies, gender,
 * emergency contacts or health is 'sensitive': that column is never shared with the AI
 * and the organiser can't tick it. Email/phone/address headings are 'contact': shared
 * only as masked samples. English, common abbreviations and Swahili.
 */

export type HeadingClass = 'sensitive' | 'contact' | 'normal';

/** Lower-case words separated by single spaces ("Passport_No." → "passport no"). */
export function normaliseHeading(h: string): string {
  return h
    .normalize('NFKC')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const SENSITIVE: RegExp[] = [
  // identity documents and numbers
  /\bpassports?\b/, /\bnational id\b/, /\bid (no|nr|num|number|card|doc|document|type)\b/, /^id$/, /^ids$/, /\bidentity\b/, /\bidentification\b/,
  /\bnid\b/, /\bssn\b/, /\bsocial security\b/, /\b(tax|kra) (id|pin|number)\b/, /\bkra\b/, /\bvisa (no|number)\b/, /\bdriv(er|ing) (licen[cs]e|permit)\b/,
  /\bdob\b/, /\bdate of birth\b/, /\bbirth ?date\b/, /\bbirthday\b/, /\bd o b\b/,
  // diet and allergies
  /\bdiet(ary|s)?\b/, /\ballerg(y|ies|ens?|ic)\b/, /\bhalal\b/, /\bkosher\b/, /\bvegetarian\b/, /\bvegan\b/, /\bfood (restriction|requirement|preference)s?\b/,
  /\bmeal (preference|requirement|restriction)s?\b/,
  // gender
  /\bgender\b/, /^sex$/, /\bsex\b/, /\bpronouns?\b/,
  // emergency contacts
  /\bemergency\b/, /\bnext of kin\b/, /\bnok\b/, /^ice$/, /\bice (contact|name|phone|number)\b/, /\bin case of emergency\b/,
  // health
  /\bmedical\b/, /\bhealth\b/, /\bdisabilit(y|ies)\b/, /\bmedications?\b/, /\bmedicine\b/, /\bblood (type|group)\b/, /\bconditions?\b/,
  /\baccessibility (needs|requirements)\b/, /\binsurance\b/,
  // Swahili
  /\bpasipoti\b/, /\bkitambulisho\b/, /\bvitambulisho\b/, /\bjinsia\b/, /\bchakula maalum\b/, /\bmzio\b/, /\bdharura\b/, /\bmatibabu\b/,
  /\bafya\b/, /\bulemavu\b/, /\btarehe ya kuzaliwa\b/, /\bdawa\b/,
];

const CONTACT: RegExp[] = [
  /\be ?mail\b/, /\bemails\b/, /\bphone\b/, /\bmobile\b/, /\btel\b/, /\btelephone\b/, /\bwhats ?app\b/, /\bcell\b/, /\bcontact\b/,
  /\baddress\b/, /\bsimu\b/, /\bbarua pepe\b/, /\banwani\b/, /\bmsisdn\b/,
];

export function classifyHeading(heading: string): HeadingClass {
  const h = normaliseHeading(heading);
  if (!h) return 'normal';
  if (SENSITIVE.some((p) => p.test(h))) return 'sensitive';
  if (CONTACT.some((p) => p.test(h))) return 'contact';
  return 'normal';
}
