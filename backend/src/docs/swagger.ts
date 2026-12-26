import type { Express } from "express";
import swaggerUi from "swagger-ui-express";
import environment from "../config/environment";
import { buildOpenApiSpec } from "./openapi";

export const mountSwaggerDocs = (
  app: Express,
  configuredServerUrl: string = environment.SWAGGER_SERVER_URL,
): void => {
  const spec = buildOpenApiSpec(configuredServerUrl || undefined);

  app.get("/api-docs.json", (_req, res) => {
    res.status(200).json(spec);
  });

  app.use(
    "/api-docs",
    swaggerUi.serve,
    swaggerUi.setup(spec, {
      explorer: true,
      customSiteTitle: "Facebook Clone API Docs",
      swaggerOptions: {
        persistAuthorization: true,
        displayRequestDuration: true,
        filter: true,
        withCredentials: true,
      },
    }),
  );
};

export default mountSwaggerDocs;
