import * as tf from "@tensorflow/tfjs";

import { Products } from "@packages/prisma";
import { fetchUserActivity } from "./user-activity.service";
import { preProcessData, UserAction } from "../utils/data";

const EMBEDDING_DIM = 50;

interface RecommendedProduct {
  productId: string;
  score: number;
}

async function userActivity(userId: string) {
  const userActions = await fetchUserActivity(userId);
  return Array.isArray(userActions)
    ? (userActions as unknown as UserAction[])
    : [];
}

export const recommendProducts = async (
  userId: string,
  allProducts: Products[],
) => {
  const userActions = await userActivity(userId);

  if (userActions.length === 0) {
    return [];
  }

  const processedData = preProcessData(userActions, allProducts);

  if (
    !processedData ||
    !processedData.interactions ||
    !processedData.products
  ) {
    return [];
  }

  const { interactions } = processedData;

  const userMap: Record<string, number> = {};
  const productMap: Record<string, number> = {};
  let userCount = 0;
  let productCount = 0;

  interactions.forEach(({ userId, productId }) => {
    if (!(userId in userMap)) userMap[userId] = userCount++;
    if (!(productId in productMap)) productMap[productId] = productCount++;
  });

  const userInput = tf.input({
    shape: [1],
    dtype: "int32",
  });

  const productInput = tf.input({
    shape: [1],
    dtype: "int32",
  });

  const userEmbedding = tf.layers
    .embedding({
      inputDim: userCount,
      outputDim: EMBEDDING_DIM,
    })
    .apply(userInput);

  const productEmbedding = tf.layers
    .embedding({
      inputDim: productCount,
      outputDim: EMBEDDING_DIM,
    })
    .apply(productInput);

  const userVector = tf.layers
    .flatten()
    .apply(userEmbedding) as tf.SymbolicTensor;
  const productVector = tf.layers
    .flatten()
    .apply(productEmbedding) as tf.SymbolicTensor;

  // Dot product combines user and product vectors
  const merged = tf.layers.dot({ axes: 1 }).apply([userVector, productVector]);

  const output = tf.layers
    .dense({ units: 1, activation: "sigmoid" })
    .apply(merged) as tf.SymbolicTensor;

  const model = tf.model({
    inputs: [userInput, productInput],
    outputs: output,
  });

  model.compile({
    optimizer: tf.train.adam(),
    loss: "binaryCrossentrophy",
    metrics: ["accuracy"],
  });

  // convert user and product interactions into tensors for training
  const userTensor = tf.tensor1d(
    interactions.map((d) => userMap[d.userId] ?? 0),
    "int32",
  );

  const productTensor = tf.tensor1d(
    interactions.map((d) => productMap[d.productId] ?? 0),
    "int32",
  );

  const weightLabels = tf.tensor2d(
    interactions.map((d) => {
      switch (d.actionType) {
        case "purchase":
          return [1.0];
        case "add_to_cart":
          return [0.7];
        case "add_to_wishlist":
          return [0.5];
        case "product_view":
          return [0.1];

        default:
          return [0];
      }
    }),
    [interactions.length, 1],
  );

  await model.fit([userTensor, productTensor], weightLabels, {
    epochs: 5,
    batchSize: 32,
  });

  const productTensorAll = tf.tensor1d(Object.values(productMap), "int32");

  const predictions = model.predict([
    tf.tensor1d([userMap[userId] ?? 0], "int32"),
    productTensorAll,
  ]) as tf.Tensor;

  const scores = (await predictions.array()) as number[];

  const recommendedProducts: RecommendedProduct[] = Object.keys(productMap)
    .map((productId, index) => ({
      productId,
      score: scores[index] ?? 0,
    }))
    .sort((a, b) => a.score - b.score)
    .slice(1, 10);

  return recommendedProducts.map((p) => p.productId);
};
