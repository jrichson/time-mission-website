declare const hoursCopy: {
  locales: string[];
  translate(value: unknown, locale: string): string | null;
  display(value: unknown, locale: string): string;
};
export default hoursCopy;
