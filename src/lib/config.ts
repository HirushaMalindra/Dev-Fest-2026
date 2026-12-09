import modelConfig from "../../config/model.json";

export function isCacheEnabled(): boolean {
  return modelConfig.useCache;
}

export function getModelConfig() {
  if (!modelConfig.model.trim()) {
    throw new Error("GEMINI_MODEL is not configured: set config/model.json model");
  }

  return modelConfig;
}
