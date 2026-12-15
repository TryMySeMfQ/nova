import { z } from "zod";

export const TASK_STATUSES = ["todo", "doing", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "A fazer",
  doing: "Em andamento",
  done: "Concluída",
};

const uuidOrEmpty = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .refine((value) => value === null || z.uuid().safeParse(value).success, "Escolha um responsável válido.");

const dateOrEmpty = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .refine((value) => value === null || /^\d{4}-\d{2}-\d{2}$/.test(value), "Escolha uma data válida.");

export const taskFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Escreva um título.")
    .max(200, "O título deve ter no máximo 200 caracteres."),
  description: z
    .string()
    .trim()
    .max(2000, "A descrição deve ter no máximo 2000 caracteres.")
    .transform((value) => (value === "" ? null : value)),
  assignedTo: uuidOrEmpty,
  dueDate: dateOrEmpty,
});
