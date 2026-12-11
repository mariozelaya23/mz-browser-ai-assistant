/**
 * Shared working-indicator activity line for a running tool (story 1.4). Both
 * the normal dispatch path in the agent loop and the post-confirmation path in
 * the background use this one formatter so their wording cannot drift.
 */
export function runningActivity(toolName: string): string {
  return `Running ${toolName}…`;
}
