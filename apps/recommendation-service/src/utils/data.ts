import { Products } from "@packages/prisma";

interface UserAction {
  userId: string;
  productId: string;
  actionType: string;
}

export const preProcessData = (
  userActions: UserAction[],
  products: Products[],
) => {
  const interactions: UserAction[] = userActions.map((action) => ({
    userId: action.userId,
    productId: action.productId,
    actionType: action.actionType,
  }));

  return { interactions, products };
};
