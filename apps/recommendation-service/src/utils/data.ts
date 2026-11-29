import { Products } from "@packages/prisma";

export interface UserAction {
  userId: string;
  productId: string;
  actionType: "product_view" | "add_to_cart" | "add_to_wishlist" | "purchase";
}

interface Interaction {
  userId: string;
  productId: string;
  actionType: UserAction["actionType"];
}

export const preProcessData = (
  userActions: UserAction[],
  products: Products[],
) => {
  const interactions: Interaction[] = userActions.map((action) => ({
    userId: action.userId,
    productId: action.productId,
    actionType: action.actionType,
  }));

  return { interactions, products };
};
