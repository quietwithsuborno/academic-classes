/** ই-বুক reader-এর zoom-এর ধাপ (%); শুরু ১০০%। Server (লেখা তৈরি) আর client (reader) দুই জায়গায় লাগে, তাই আলাদা file */
export const EBOOK_ZOOM_STEPS = [50, 75, 100, 125, 150, 200] as const;
export const EBOOK_START_ZOOM_INDEX = 2;
