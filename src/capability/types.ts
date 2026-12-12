export type Status = 'pass' | 'fail' | 'warn' | 'info';

export interface TestOutcome {
  status: Status;
  detail: Record<string, unknown>;
}

export interface TestRecord extends TestOutcome {
  durationMs: number;
  at: string;
}

export interface RunContext {
  /** Element a test may append a live preview (e.g. camera) to. */
  preview: HTMLElement;
  /** Shows big buttons under the card and resolves with the label tapped. */
  ask(question: string, options: string[]): Promise<string>;
}

export interface CapabilityTest {
  id: string;
  title: string;
  hint: string;
  run(ctx: RunContext): Promise<TestOutcome>;
}

export interface Report {
  app: string;
  version: string;
  generatedAt: string;
  env: Record<string, unknown>;
  results: Record<string, TestRecord>;
}
