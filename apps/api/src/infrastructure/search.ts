/** The ILIKE pattern for "has this text in it". "%" and "_" are ordinary letters in the text. */
export const containing = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;
