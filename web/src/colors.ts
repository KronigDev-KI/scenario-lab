/** One hue per person, far enough apart to tell ten of them from each other on the stage and in the text. */
const CLOTH = ['#4d8df0', '#f0803c', '#3fb577', '#e4609c', '#d9b433', '#8b74ee', '#35b3bb', '#e05a4f', '#8cb23f', '#c07ad6', '#c98a55', '#6fa2bd'];
export const clothColor = (i: number) => CLOTH[i % CLOTH.length]!;
/** For text and dots. The shades come from the mood in styles.css, dark ones on light paper and light ones at night. */
export const personColor = (i: number) => `var(--p${i % CLOTH.length})`;
