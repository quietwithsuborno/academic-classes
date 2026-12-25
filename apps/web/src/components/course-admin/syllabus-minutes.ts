/** মিনিটে, গোল করে; এক মিনিটের কম হলেও ১ */
export const toMinutes = (seconds: number) => Math.max(1, Math.round(seconds / 60));
