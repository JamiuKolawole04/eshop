import { type Request, type Response, type NextFunction } from "express";

import { prisma } from "@packages/prisma";
import { UserAction } from "../utils/data";
import { recommendProducts } from "../services/recommendation.service";

export const getRecommendedProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.id;

    const products = await prisma.products.findMany({
      include: { images: true, shop: true },
    });

    const userAnalytics = await prisma.userAnalytics.findUnique({
      where: { userId },
      select: { actions: true, recommendations: true, lastTrained: true },
    });

    const now = new Date();
    let recommendedProducts = [];

    if (!userAnalytics) {
      recommendedProducts = products.slice(-10);
    } else {
      const actions = Array.isArray(userAnalytics.actions)
        ? (userAnalytics.actions as unknown as UserAction[])
        : [];

      const recommendations = Array.isArray(userAnalytics.recommendations)
        ? (userAnalytics.recommendations as string[])
        : [];

      const lastTrainedTime = userAnalytics.lastTrained
        ? new Date(userAnalytics.lastTrained)
        : null;

      const hoursDiff = lastTrainedTime
        ? (now.getTime() - lastTrainedTime.getTime()) / (1000 * 60 * 60)
        : Infinity;

      if (actions.length < 50) {
        recommendedProducts = products.slice(-10);
      } else if (hoursDiff < 3 && recommendations.length > 0) {
        recommendedProducts = products.filter((product) =>
          recommendations.includes(product.id),
        );
      } else {
        const recommendedProductIds = await recommendProducts(
          userId as string,
          products,
        );

        recommendedProducts = products.filter((product) =>
          recommendedProductIds.includes(product.id),
        );

        await prisma.userAnalytics.update({
          where: { userId },
          data: { recommendations: recommendedProductIds, lastTrained: now },
        });
      }
    }

    res.status(200).json({
      success: true,
      recommendations: recommendedProducts,
    });
  } catch (err) {
    next(err);
  }
};
