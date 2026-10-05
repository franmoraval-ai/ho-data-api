export interface SinpeParsedEvent {
  bank: string | null;
  amount: number | null;
  payerName: string | null;
  payerPhone: string | null;
  requestReference: string | null;
  transactionId: string | null;
  transactionAt: Date | null;
  confidence: number;
}

export interface SinpeEmailContent {
  subject: string;
  text: string;
}

export type SinpeParser = (email: SinpeEmailContent) => SinpeParsedEvent;
