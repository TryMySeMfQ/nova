"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateProfileAction } from "../actions";
import type { AccountRole } from "../constants";
import { idleState } from "../types";

type ProfileFormProps = {
  role: AccountRole;
  initial: { displayName: string; bio: string; isPublic: boolean };
};

export function ProfileForm({ role, initial }: ProfileFormProps) {
  const [state, formAction, pending] = useActionState(updateProfileAction, idleState);
  const errors = state.fieldErrors ?? {};
  const canBePublic = role === "developer";

  return (
    <form action={formAction} className="grid gap-6" noValidate>
      <FormMessage state={state} />

      <TextField
        id="displayName"
        name="displayName"
        label="Nome de exibição"
        required
        maxLength={80}
        defaultValue={state.values?.displayName ?? initial.displayName}
        error={errors.displayName?.[0]}
      />

      <div className="grid gap-2">
        <Label htmlFor="bio">Bio</Label>
        <Textarea
          id="bio"
          name="bio"
          rows={5}
          maxLength={500}
          defaultValue={state.values?.bio ?? initial.bio}
          aria-describedby={["bio-hint", errors.bio ? "bio-error" : null]
            .filter(Boolean)
            .join(" ")}
          aria-invalid={errors.bio ? true : undefined}
        />
        <p id="bio-hint" className="text-sm text-muted-foreground">
          Até 500 caracteres. Conte, em poucas palavras, quem você é.
        </p>
        {errors.bio ? (
          <p id="bio-error" className="text-sm text-destructive">
            {errors.bio[0]}
          </p>
        ) : null}
      </div>

      {canBePublic ? (
        <div className="flex items-start gap-3">
          <Checkbox
            id="isPublic"
            name="isPublic"
            defaultChecked={initial.isPublic}
            className="mt-0.5"
            aria-describedby="isPublic-hint"
          />
          <div className="grid gap-1">
            <Label htmlFor="isPublic">Perfil público</Label>
            <p id="isPublic-hint" className="text-sm text-muted-foreground">
              Quando ativado, qualquer pessoa com o link vê seu nome e sua bio. Desative
              para que só você veja o perfil.
            </p>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Perfis de contratante não são públicos nesta versão.
        </p>
      )}

      <Button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="justify-self-start"
      >
        {pending ? "Salvando…" : "Salvar perfil"}
      </Button>
    </form>
  );
}
