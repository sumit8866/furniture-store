/* What each kind of staff member may do. The same list hides menu links and guards every page and action. */

export const PERMISSIONS = ["orders", "orders.work", "orders.cancel", "returns", "refunds", "customers", "products", "stock", "offers", "delivery", "reports", "settings", "staff", "activity", "enquiries", "reviews", "content"] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_KEYS = ["owner", "catalogue", "operations", "care", "marketing", "accounts"] as const;
export type Role = (typeof ROLE_KEYS)[number];

export const ROLES: Record<Role, { label: string; text: string; can: readonly Permission[] }> = {
  owner: { label: "Owner", text: "Everything, including staff and settings", can: PERMISSIONS },
  catalogue: { label: "Products", text: "Products, categories, pictures and stock", can: ["products", "stock"] },
  operations: { label: "Warehouse", text: "Pack, send and cancel orders, returns, stock and delivery areas", can: ["orders", "orders.work", "orders.cancel", "returns", "stock", "delivery"] },
  care: { label: "Customer care", text: "See and cancel orders, start returns, see customers, answer enquiries and reviews", can: ["orders", "orders.cancel", "customers", "enquiries", "reviews"] },
  marketing: { label: "Marketing", text: "Coupons, home page, menus, blog, pages, stores and reviews", can: ["offers", "content", "reviews"] },
  accounts: { label: "Accounts", text: "Sales figures, invoices and refunds", can: ["orders", "refunds", "reports"] },
};

export type Staff = { id: number; name: string; email: string; role: Role };

export const can = (staff: Pick<Staff, "role">, permission: Permission) => ROLES[staff.role].can.includes(permission);
