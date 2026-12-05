/**
 * Semantic design tokens for the mobile app.
 *
 * These tokens mirror the naming conventions used in web artifacts (index.css)
 * so that multi-artifact projects share a cohesive visual identity.
 *
 * Replace the placeholder values below with values that match the project's
 * brand. If a sibling web artifact exists, read its index.css and convert the
 * HSL values to hex so both artifacts use the same palette.
 *
 * To add dark mode, add a `dark` key with the same token names.
 * The useColors() hook will automatically pick it up.
 */

const colors = {
  light: {
    text: '#18251E',
    tint: '#1B6146',

    // Core surfaces
    background: '#F3F6F1',
    foreground: '#18251E',

    // Cards / elevated surfaces
    card: '#FFFFFF',
    cardForeground: '#18251E',

    // Primary action color (buttons, links, active states)
    primary: '#1B6146',
    primaryForeground: '#F5F4EC',

    // Secondary / less-emphasis interactive surfaces
    secondary: '#E7EEE8',
    secondaryForeground: '#244333',

    // Muted / subdued elements (dividers, timestamps, placeholders)
    muted: '#E9EFEA',
    mutedForeground: '#718078',

    // Accent highlights (badges, selected items, focus rings)
    accent: '#D8B24E',
    accentForeground: '#26321F',

    // Destructive actions (delete, error states)
    destructive: '#B44D47',
    destructiveForeground: '#FFFFFF',

    // Borders and input outlines
    border: '#DCE5DD',
    input: '#DCE5DD',
    positive: '#287451',
    warning: '#FFF0BD',
    warningForeground: '#71570A',
    hero: '#174B37',
    heroText: '#F5F4EC',
  },
  dark: {
    text: '#EAF1EB',
    tint: '#8BCBA7',
    background: '#101A16',
    foreground: '#EAF1EB',
    card: '#182620',
    cardForeground: '#EAF1EB',
    primary: '#8BCBA7',
    primaryForeground: '#102219',
    secondary: '#24362D',
    secondaryForeground: '#EAF1EB',
    muted: '#22332B',
    mutedForeground: '#A1B3A8',
    accent: '#D8B24E',
    accentForeground: '#17231B',
    destructive: '#E18379',
    destructiveForeground: '#201514',
    border: '#2B3D33',
    input: '#2B3D33',
    positive: '#8BCBA7',
    warning: '#4C3D18',
    warningForeground: '#F0D882',
    hero: '#214C37',
    heroText: '#F5F4EC',
  },

  // Border radius (in px). Sync from the sibling web artifact's --radius
  // CSS variable. This value applies to cards, buttons, inputs, and modals.
  radius: 18,
};

export const accountColors = [
  '#B6534B',
  '#4C7193',
  '#8063A1',
  '#57866A',
  '#C08D33',
  '#3D8A89',
];

export const categoryColors = [
  '#4F8868',
  '#D08A4D',
  '#5685A5',
  '#8A6BA6',
  '#C3675B',
  '#579A99',
  '#C09A46',
  '#6B7F54',
  '#9B6F5B',
  '#55708F',
  '#739B70',
  '#A88046',
  '#697B9D',
  '#A76D84',
  '#8A8F61',
];

export default colors;
