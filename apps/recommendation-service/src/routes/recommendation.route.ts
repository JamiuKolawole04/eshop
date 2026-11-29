import express, { Router } from "express";

import { isAuthenticated, isUser } from "@packages/middleware";
import { getRecommendedProducts } from "../controllers/recommendation.controller";

const router: Router = express.Router();

router.get(
  "/products",
  isAuthenticated("user"),
  isUser,
  getRecommendedProducts,
);

export default router;
