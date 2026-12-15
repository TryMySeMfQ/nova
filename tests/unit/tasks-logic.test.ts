import { describe, expect, it } from "vitest";
import { messageForDbError } from "@/features/projects/errors";
import { TASK_STATUS_LABEL, TASK_STATUSES, taskFormSchema } from "@/features/tasks/schemas";

describe("taskFormSchema", () => {
  it("requires a non-empty title of at most 200 characters", () => {
    expect(taskFormSchema.safeParse({ title: "", description: "", assignedTo: "", dueDate: "" }).success).toBe(false);
    expect(
      taskFormSchema.safeParse({ title: "a".repeat(201), description: "", assignedTo: "", dueDate: "" }).success,
    ).toBe(false);
    expect(
      taskFormSchema.safeParse({ title: "Configurar ambiente", description: "", assignedTo: "", dueDate: "" }).success,
    ).toBe(true);
  });
  it("treats an empty assignee or due date as unset", () => {
    const parsed = taskFormSchema.parse({ title: "Tarefa", description: "", assignedTo: "", dueDate: "" });
    expect(parsed.assignedTo).toBeNull();
    expect(parsed.dueDate).toBeNull();
  });
  it("rejects an assignee that is not a UUID", () => {
    expect(
      taskFormSchema.safeParse({ title: "Tarefa", description: "", assignedTo: "not-a-uuid", dueDate: "" }).success,
    ).toBe(false);
  });
  it("rejects a due date that is not ISO (yyyy-mm-dd)", () => {
    expect(
      taskFormSchema.safeParse({ title: "Tarefa", description: "", assignedTo: "", dueDate: "10/01/2027" }).success,
    ).toBe(false);
    expect(
      taskFormSchema.safeParse({ title: "Tarefa", description: "", assignedTo: "", dueDate: "2027-01-10" }).success,
    ).toBe(true);
  });
  it("limits the description to 2000 characters and empties out blank text", () => {
    expect(taskFormSchema.parse({ title: "Tarefa", description: "", assignedTo: "", dueDate: "" }).description).toBeNull();
    expect(
      taskFormSchema.safeParse({ title: "Tarefa", description: "a".repeat(2001), assignedTo: "", dueDate: "" }).success,
    ).toBe(false);
  });
});

describe("task status labels", () => {
  it("every status has a Portuguese label", () => {
    for (const status of TASK_STATUSES) expect(TASK_STATUS_LABEL[status]).toBeTruthy();
  });
});

describe("messageForDbError for tasks", () => {
  it.each([
    ["task_not_found", /Não encontramos/],
    ["invalid_assignee", /faça parte desta contratação/],
    ["invalid_state", /estado atual/],
  ])("maps %s to a safe message", (code, pattern) => {
    expect(messageForDbError({ message: code })).toMatch(pattern);
  });
});
