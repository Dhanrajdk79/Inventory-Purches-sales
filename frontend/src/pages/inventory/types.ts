// Shapes returned by the /inventory endpoints.

export interface InventoryItem {
  id: number;
  name: string;
  sku: string;
  variant: string | null;
  unit: string;
  location: string | null;
  description?: string | null;
  quantity: number;
  onHand: number;
  reserved: number;
  available: number;
  incoming: number;
  minStock: number;
  price: number | string;
  costPrice: number | string;
  categoryId?: number;
  category: { id: number; name: string };
}

export type MovementType =
  | 'OPENING'
  | 'PURCHASE'
  | 'SALE'
  | 'RETURN'
  | 'ADJUSTMENT'
  | 'DAMAGE';

export const MOVEMENT_TYPES: MovementType[] = [
  'OPENING',
  'PURCHASE',
  'SALE',
  'RETURN',
  'ADJUSTMENT',
  'DAMAGE',
];

export const MOVEMENT_STYLE: Record<string, string> = {
  OPENING: 'bg-slate-100 text-slate-700',
  PURCHASE: 'bg-green-100 text-green-700',
  SALE: 'bg-red-100 text-red-700',
  RETURN: 'bg-purple-100 text-purple-700',
  ADJUSTMENT: 'bg-blue-100 text-blue-700',
  DAMAGE: 'bg-orange-100 text-orange-700',
};

export interface StockMovement {
  id: number;
  type: MovementType;
  quantity: number;
  balanceBefore: number;
  balanceAfter: number;
  reference: string | null;
  notes: string | null;
  productId: number;
  createdAt: string;
  createdBy?: { id: number; name: string } | null;
  product?: { id: number; name: string; sku: string; unit?: string };
}

export type StockStatus = 'OUT' | 'LOW' | 'OK';

export const stockStatus = (item: { quantity: number; minStock: number }): StockStatus =>
  item.quantity <= 0 ? 'OUT' : item.quantity <= item.minStock ? 'LOW' : 'OK';

// Suggestions for the unit field (any 1-20 letter unit is accepted).
export const COMMON_UNITS = ['pcs', 'box', 'pack', 'kg', 'g', 'litre', 'ml', 'metre', 'ream', 'dozen', 'pair', 'set'];
