import { CodeColumnMap } from './codeLibrary';

export type FlavorKey = 'chocolate' | 'cranberry' | 'mixed';

export type LocationKey = '女宿門口' | '女宿二樓冰箱' | '林美寮交誼廳' | '其他地點';

export type PickupStatusFilter = 'all' | 'pending' | 'completed';

export interface SheetColumnMap {
  idxTimestamp: number;
  idxName: number;
  idxContact: number;
  idxChoc: number;
  idxCran: number;
  idxNoonGate: number;
  idxBulkNote: number;
  idxEveningFridge: number;
  idxEveningLinmei: number;
  idxGeneralSlot: number;
  idxMixed: number;
  idxRemark: number;
  idxStatus: number; // -1 if no status column exists yet in sheet
  headerCount: number;
}

export interface CookieOrder {
  id: string;
  rowNumber: number;       // 1-indexed row number in spreadsheet (header = 1)
  timestamp: string;
  name: string;
  contact: string;
  chocolate: number;
  cranberry: number;
  mixed: number;
  totalPacks: number;
  dateKey: string;         // e.g. "12/14（一）"
  dateShort: string;       // e.g. "12/14"
  dateSortValue: number;   // e.g. 1214
  timePeriod: string;      // e.g. "中午 12:10–13:00" | "晚上 20:00–20:30"
  location: LocationKey;
  slotLabel: string;       // e.g. "中午 12:10–13:00 · 女宿門口"
  note: string;
  needsConfirmation: boolean;
  isPickedUp: boolean;
}

export interface OrderOverrides {
  pickedUpIds: Record<string, boolean>;
  customQuantities: Record<string, { chocolate: number; cranberry: number; mixed: number }>;
  customNotes: Record<string, string>;
}

export interface DashboardFilters {
  date: string;            // 'all' or dateKey
  location: string;        // 'all' or LocationKey
  flavor: 'all' | FlavorKey;
  status: PickupStatusFilter;
  search: string;
}

export interface SheetConnectionInfo {
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetTitle: string;            // Orders worksheet tab name
  codeTabTitle: string | null;   // Code library worksheet tab name (if present)
  availableTabs: Array<{ sheetId: number; title: string }>;
  columnMap: SheetColumnMap;
  codeColumnMap: CodeColumnMap | null;
  lastSyncedAt: string;
}

export interface SheetCellChange {
  rowNumber: number;
  orderName: string;
  summary: string;
  updates: Array<{
    colIndex: number;
    value: string;
  }>;
  ensureStatusHeader?: boolean;
}

export interface PendingSheetSync {
  targetType: 'orders' | 'codes';
  targetSheetTitle: string;
  changes: SheetCellChange[];
}

export const FLAVOR_META: Record<
  FlavorKey,
  {
    label: string;
    shortLabel: string;
    color: string;
    bgLight: string;
    textDark: string;
    description: string;
  }
> = {
  chocolate: {
    label: '濃郁巧克力',
    shortLabel: '巧克力',
    color: '#5C3A21',
    bgLight: '#F5EFEA',
    textDark: '#432814',
    description: '8 片／包',
  },
  cranberry: {
    label: '紅酒蔓越莓',
    shortLabel: '蔓越莓',
    color: '#9F1239',
    bgLight: '#FDF2F4',
    textDark: '#881337',
    description: '8 片／包',
  },
  mixed: {
    label: '綜合混合',
    shortLabel: '混合',
    color: '#D97706',
    bgLight: '#FFFBEB',
    textDark: '#92400E',
    description: '巧克力 4 片 + 蔓越莓 4 片',
  },
};

export const SLOT_ORDER: string[] = [
  '中午 12:10–13:00 · 女宿門口',
  '晚上 20:00–20:30 · 女宿二樓冰箱',
  '晚上 20:00–20:30 · 林美寮交誼廳',
];
