export type CodeStatus = '未發放' | '已發放' | '測試用（勿發放）' | string;

export interface PromoCodeEntry {
  id: string;
  rowNumber: number; // 1-indexed spreadsheet row (header = 1)
  number: string;    // 編號 (1..60)
  code: string;      // e.g. SNOW-4918
  status: CodeStatus;
  recipient: string; // 領取人
  issuedDate: string;// 發放日期
  note: string;      // 備註
}

export interface CodeColumnMap {
  idxNumber: number;
  idxCode: number;
  idxStatus: number;
  idxRecipient: number;
  idxIssuedDate: number;
  idxNote: number;
}
