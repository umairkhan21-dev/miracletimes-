export const site = {
  name: "Miracle Times",
  nameHi: "मिरैकल टाइम्स",
  tagline: "जन की आवाज़, जन के लिए",
  description:
    "मिरैकल टाइम्स उत्तर प्रदेश, लखनऊ, राजनीति, कारोबार, शिक्षा और देश-दुनिया की हिंदी खबरों का डिजिटल अखबार है।",
  url: "https://miracletimes.in",
  locale: "hi_IN",
  email: "miracletimes@gmail.com",
  address:
    "S-14/02, Second Floor, Karamat Market, Nishatganj, Lucknow.",
} as const;

/** Masthead and footer wordmark for the active UI language. */
export function siteDisplayName(locale: "hi" | "en") {
  return locale === "hi" ? site.nameHi : site.name;
}
