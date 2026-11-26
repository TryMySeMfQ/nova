export type ActionState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string[]>;
  /** Non-sensitive values to repopulate the form. Never contains passwords. */
  values?: Record<string, string>;
};

export const idleState: ActionState = { status: "idle" };
