import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { loadEnv, corsOriginOption } from "@skyarc/config";
import { API_PREFIX } from "@skyarc/shared";
import authPlugin from "./plugins/auth.js";
import errorHandler from "./plugins/error-handler.js";
import openapiPlugin from "./plugins/openapi.js";
import { createStorageProvider } from "./lib/storage/index.js";
import { createAIProvider } from "./lib/ai/index.js";
import { authRoutes } from "./modules/auth/routes.js";
import { userRoutes } from "./modules/users/routes.js";
import { locationRoutes } from "./modules/locations/routes.js";
import { surveyRoutes } from "./modules/surveys/routes.js";
import { assetRoutes } from "./modules/assets/routes.js";
import { screenRoutes } from "./modules/screens/routes.js";
import { intelligenceRoutes } from "./modules/intelligence/routes.js";
import { organizationRoutes } from "./modules/organizations/routes.js";
import { platformRoutes } from "./modules/platform/routes.js";
import { mapLogoRoutes } from "./modules/locations/map-logos.js";
import { presenceBatchRoutes } from "./modules/locations/presence-batch.js";
import { mapAdRoutes } from "./modules/locations/map-ads.js";
import { inventoryRoutes } from "./modules/inventory/routes.js";
import { vendorSheetRoutes } from "./modules/inventory/vendor-sheet-routes.js";
import { campaignRoutes, mediaPlanRoutes } from "./modules/media-plans/routes.js";
import { bookingRoutes } from "./modules/booking/routes.js";
import { deviceRoutes } from "./modules/devices/routes.js";
import { orbitEventRoutes } from "./modules/orbit-events/routes.js";
import { startAnalysisRunner } from "./workers/analysis-runner.js";
import { success } from "./lib/response.js";

export async function buildApp() {
  const env = loadEnv();
  const fastify = Fastify({
    logger: true,
    bodyLimit: 50 * 1024 * 1024, // 50MB for batch Excel imports and media payloads
  });
  const storage = createStorageProvider(env);
  const ai = createAIProvider(env);

  await fastify.register(helmet);
  await fastify.register(cors, { origin: corsOriginOption(env.CORS_ORIGINS) });
  await fastify.register(rateLimit, { max: 100, timeWindow: "1 minute" });
  await fastify.register(errorHandler);
  await fastify.register(openapiPlugin);
  await fastify.register(authPlugin, { env });

  fastify.get("/health", async () =>
    success({ status: "ok", timestamp: new Date().toISOString() })
  );

  await fastify.register(
    async (api) => {
      await authRoutes(api, env);
      await userRoutes(api, env);
      await locationRoutes(api, env);
      await surveyRoutes(api);
      await assetRoutes(api, storage, env);
      await screenRoutes(api);
      await intelligenceRoutes(api, ai);
      await organizationRoutes(api);
      await platformRoutes(api);
      await mapLogoRoutes(api);
      await presenceBatchRoutes(api);
      // Registered as a plugin so its file parsers stay inside it.
      await api.register(mapAdRoutes, { storage });
      await inventoryRoutes(api);
      await vendorSheetRoutes(api);
      await campaignRoutes(api, ai);
      await mediaPlanRoutes(api, env);
      await bookingRoutes(api);
      await deviceRoutes(api, env);
    },
    { prefix: API_PREFIX }
  );

  await fastify.register(
    async (internal) => {
      internal.addContentTypeParser(
        "application/json",
        { parseAs: "string" },
        (_req, body, done) => {
          done(null, body);
        }
      );
      await orbitEventRoutes(internal, env);
    },
    { prefix: API_PREFIX }
  );

  if (env.NODE_ENV !== "test") {
    startAnalysisRunner(env);
  }

  return fastify;
}
