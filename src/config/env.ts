export type AppEnvironment = 'development' | 'staging' | 'production';
export type AiProviderMode = 'gemini' | 'mock';

export interface RuntimeConfig {
  appEnv: AppEnvironment;
  aiProvider: AiProviderMode;
  port: number;
  appUrl: string;
  hasGeminiApiKey: boolean;
}

const VALID_APP_ENVS: AppEnvironment[] = ['development', 'staging', 'production'];
const VALID_AI_PROVIDERS: AiProviderMode[] = ['gemini', 'mock'];

// User data lives in each user's own Google Drive (drive.file scope) or in the
// browser's local vault. The server is stateless: there is no database provider.
export function resolveRuntimeConfig(env: NodeJS.ProcessEnv = process.env): RuntimeConfig {
  const rawAppEnv = (env.APP_ENV || (env.NODE_ENV === 'production' ? 'production' : 'development'))
    .trim()
    .toLowerCase() as AppEnvironment;
  const appEnv: AppEnvironment = VALID_APP_ENVS.includes(rawAppEnv) ? rawAppEnv : 'development';

  const rawAiProvider = (env.AI_PROVIDER || 'gemini').trim().toLowerCase() as AiProviderMode;
  if (!VALID_AI_PROVIDERS.includes(rawAiProvider)) {
    throw new Error(
      `Invalid AI_PROVIDER "${env.AI_PROVIDER}". Allowed values are "gemini" or "mock".`
    );
  }

  if (appEnv === 'production' && rawAiProvider === 'mock') {
    throw new Error(
      'AI_PROVIDER="mock" is strictly forbidden in production. Configure GEMINI_API_KEY and AI_PROVIDER="gemini".'
    );
  }

  const parsedPort = Number(env.PORT);
  const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 3000;

  return {
    appEnv,
    aiProvider: rawAiProvider,
    port,
    appUrl: (env.APP_URL || `http://localhost:${port}`).trim(),
    hasGeminiApiKey: Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length > 0),
  };
}
