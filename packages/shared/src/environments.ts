export const ENVIRONMENT_IDS = ['bar', 'kitchen', 'cottage', 'hall', 'cafe'] as const;
export type EnvironmentId = (typeof ENVIRONMENT_IDS)[number];
