import {decodeHTMLStrict} from "entities/decode";

export function excerptText(value) {
  const decoded = decodeHTMLStrict(decodeHTMLStrict(value ?? ""));
  return decoded.replace(/<\/?[a-z][\w:-]*(?=[\s/>])[^>]*(?:>|$)/gi, " ").replace(/\s+/g, " ").trim();
}
