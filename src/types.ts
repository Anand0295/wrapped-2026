export type Stage = 'landing' | 'chat' | 'printing' | 'studio' | 'view';

export interface ReceiptAnswers {
  name: string;
  handle: string;
  topSong: string;
  topFood: string;
  topDrink: string;
  favMemory: string;
  biggestWin: string;
  biggestL: string;
  yearDesc: string;
  nextYear: string;
  rating: string;
}

export interface PlacedSticker {
  id: string;
  stickerId: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  size: number; // px
  rotation: number; // degrees
}

export interface AppState {
  stage: Stage;
  answers: ReceiptAnswers;
  ink: string;
  photoDataUrl: string | null;
  stickers: PlacedSticker[];
}

export interface PromptDef {
  key: keyof ReceiptAnswers;
  question: string;
  placeholder: string;
  badge: string;
  receiptLabel?: string;
  chips?: string[];
  required?: boolean;
}

export interface InkPreset {
  name: string;
  color: string;
}
