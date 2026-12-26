import { writeFileSync } from "node:fs";
import path from "node:path";
import { openApiSpec } from "./openapi";

const outputPath = path.resolve(__dirname, "../../openapi.json");
writeFileSync(outputPath, `${JSON.stringify(openApiSpec, null, 2)}\n`, "utf8");
console.log(`Generated OpenAPI specification at ${outputPath}`);
