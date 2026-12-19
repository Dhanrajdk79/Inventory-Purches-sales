export type PurchaseStatus =
  | 'PENDING'
  | 'PARTIALLY_RECEIVED'
  | 'RECEIVED'
  | 'CANCELLED';

export interface UserRef {
  id: number;
  name: string;
}

export interface PurchaseItem {
  id: number;
  quantity: number;
  receivedQuantity: number;
  purchasePrice: string;
  subtotal: string;
  product: {
    id: number;
    name: string;
    sku: string;
    unit?: string;
  };
}

export interface Purchase {
  id: number;
  purchaseNumber: string;
  purchaseDate: string;
  expectedDate: string | null;
  receivedAt: string | null;
  totalAmount: string;
  status: PurchaseStatus;
  notes: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdBy: UserRef | null;
  cancelledBy: UserRef | null;
  supplier: {
    id: number;
    name: string;
    contactPerson?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
  };
  items: PurchaseItem[];
}

export const isOpen = (purchase: Pick<Purchase, 'status'>) =>
  purchase.status === 'PENDING' || purchase.status === 'PARTIALLY_RECEIVED';

// Still open and the expected date is before today.
export const isOverdue = (purchase: Pick<Purchase, 'status' | 'expectedDate'>) => {
  if (!isOpen(purchase) || !purchase.expectedDate) return false;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  return new Date(purchase.expectedDate) < startOfToday;
};

export const receivedTotals = (purchase: Pick<Purchase, 'items'>) => ({
  ordered: purchase.items.reduce((sum, item) => sum + item.quantity, 0),
  received: purchase.items.reduce((sum, item) => sum + item.receivedQuantity, 0),
});

export const PURCHASE_STATUS_STYLE: Record<PurchaseStatus, string> = {
  PENDING: 'bg-yellow-100 text-yellow-700',
  PARTIALLY_RECEIVED: 'bg-blue-100 text-blue-700',
  RECEIVED: 'bg-green-100 text-green-700',
  CANCELLED: 'bg-red-100 text-red-700',
};
