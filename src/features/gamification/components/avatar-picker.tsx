"use client";

import { Lock } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Avatar } from "@/components/layout/avatar";
import { Button } from "@/components/ui/button";
import { idleState } from "@/features/identity/types";
import { updateAvatarAction } from "../actions";
import { AVATAR_COLORS, AVATAR_FRAMES, type AvatarUnlocks } from "../avatar-options";

type AvatarPickerProps = {
  name: string;
  current: { color: string | null; frame: string | null };
  unlocks: AvatarUnlocks;
};

const optionClass =
  "relative grid cursor-pointer content-start justify-items-center gap-1.5 rounded-2xl border border-border p-3 text-center text-sm transition-colors has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60";

/** Color and frame for the developer's avatar. What is locked says how to unlock it. */
export function AvatarPicker({ name, current, unlocks }: AvatarPickerProps) {
  const [state, formAction, pending] = useActionState(updateAvatarAction, idleState);
  const [color, setColor] = useState(current.color ?? "");
  const [frame, setFrame] = useState(current.frame ?? "");

  return (
    <form
      // Submitted by hand: a form `action` makes React reset the radios to their defaults after saving,
      // which would show the old choice as selected even though the new one was saved.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="grid gap-6 panel p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center gap-5">
        <div className="p-3">
          <Avatar name={name} color={color || null} frame={frame || null} className="size-24 text-4xl" />
        </div>
        <div className="grid flex-1 gap-1">
          <h2 className="font-heading text-2xl font-semibold">Seu avatar</h2>
          <p className="text-sm text-muted-foreground">
            Aparece no seu perfil público e no menu. Cores e molduras novas se desbloqueiam com medalhas e níveis.
          </p>
        </div>
      </div>

      <FormMessage state={state} />

      <fieldset className="grid gap-3">
        <legend className="mb-1 font-medium">Cor</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <label className={optionClass}>
            <input type="radio" name="color" value="" checked={color === ""} onChange={() => setColor("")} className="sr-only" />
            <Avatar name={name} className="size-10 text-sm" />
            Padrão
          </label>
          {AVATAR_COLORS.map((option) => {
            const open = unlocks.colors.includes(option.code);
            return (
              <label key={option.code} className={optionClass}>
                <input
                  type="radio"
                  name="color"
                  value={option.code}
                  checked={color === option.code}
                  disabled={!open}
                  onChange={() => setColor(option.code)}
                  className="sr-only"
                />
                <span aria-hidden="true" className="size-10 rounded-full" style={{ background: option.gradient }} />
                <span className="flex items-center gap-1">
                  {open ? null : <Lock aria-hidden="true" className="size-3.5" />}
                  {option.label}
                </span>
                {open ? null : <span className="text-xs text-muted-foreground">{option.unlock}</span>}
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-1 font-medium">Moldura</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <label className={optionClass}>
            <input type="radio" name="frame" value="" checked={frame === ""} onChange={() => setFrame("")} className="sr-only" />
            <Avatar name={name} color={color || null} className="size-10 text-sm" />
            Sem moldura
          </label>
          {AVATAR_FRAMES.map((option) => {
            const open = unlocks.frames.includes(option.code);
            return (
              <label key={option.code} className={optionClass}>
                <input
                  type="radio"
                  name="frame"
                  value={option.code}
                  checked={frame === option.code}
                  disabled={!open}
                  onChange={() => setFrame(option.code)}
                  className="sr-only"
                />
                <span className="p-2">
                  <Avatar name={name} color={color || null} frame={option.code} className="size-10 text-sm" />
                </span>
                <span className="flex items-center gap-1">
                  {open ? null : <Lock aria-hidden="true" className="size-3.5" />}
                  {option.label}
                </span>
                {open ? null : <span className="text-xs text-muted-foreground">Chegue ao nível {option.level}</span>}
              </label>
            );
          })}
        </div>
      </fieldset>

      <Button type="submit" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Salvando…" : "Salvar avatar"}
      </Button>
    </form>
  );
}
