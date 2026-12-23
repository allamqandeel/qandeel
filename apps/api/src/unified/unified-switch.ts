/** Whether this process hosts the unified path (Stage 5, Steps 2 and 3). Off by default; on, it still serves only the people it is on for (0297). */
export function unifiedWorkerEnabled(environment: NodeJS.ProcessEnv = process.env): boolean {
  return environment.NODE_ENV !== 'test' && environment.ISR_UNIFIED_WORKER === 'on';
}
